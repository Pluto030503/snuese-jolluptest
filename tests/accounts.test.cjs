const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../web/account-crypto.js');
const {Client}=require('../web/account-store.js');
const {MockSupabase,MemoryCache}=require('./helpers/mock-supabase.cjs');
global.GraduationUI={defaultAudit:()=>({programs:[],semesters:[],confirmations:{},events:{}})};
const UI=require('../web/account-ui.js');
const Pdf=require('../web/program-pdf.js');
const config={url:'https://test-project.supabase.co',publishableKey:'sb_publishable_test'};
const password='alpha-test-only-123';
test('login and signup no longer ask for admission year; login offers device session persistence',()=>{
 const login=UI.login('login'),signup=UI.login('signup');
 assert.doesNotMatch(login,/입학년도|accountYear/);assert.match(login,/name="rememberLogin"/);
 assert.doesNotMatch(signup,/입학년도|accountYear|rememberLogin/);
});
function setup(api=new MockSupabase(),cache=new MemoryCache()){return {api,cache,client:new Client(config,{fetch:api.fetch.bind(api),cache})};}

test('password-derived encryption authenticates data and binds it to the account',async()=>{
 const a=await C.credentials(2022,'alpha',password),b=await C.credentials(2023,'alpha',password);
 const value={grades:[{name:'private subject',grade:'A+'}]},cipher=await C.encrypt(value,a),another=await C.encrypt(value,a);
 assert.deepEqual(await C.decrypt(cipher,a),value);assert.notEqual(cipher.iv,another.iv);
 assert.ok(!JSON.stringify(cipher).includes('private subject'));await assert.rejects(C.decrypt(cipher,b));
 assert.equal(a.key.extractable,false);assert.notEqual(a.authSecret,b.authSecret);
 const tampered={...cipher,data:cipher.data.slice(0,-4)+'AAAA'};await assert.rejects(C.decrypt(tampered,a));
});

test('year-free signup starts empty and duplicate ids are rejected',async()=>{
 const {api,client}=setup();const value=await client.authenticate(null,'alpha',password,true,UI.emptyState);
 assert.deepEqual(value.grades,[]);assert.deepEqual(value.audit.programs,[]);assert.equal(value.profile.name,'');assert.equal(value.profile.graduation,'');
 assert.equal(value.profile.year,null);
 await assert.rejects(setup(api).client.authenticate(null,'ALPHA',password,true,UI.emptyState),/이미 있는 계정입니다/);
 assert.ok(!JSON.stringify(api.calls).includes(password));
});

test('remember login restores a session from device storage and logout clears it',async()=>{
 const {api,client,cache}=setup();await client.authenticate(null,'remember-user',password,true,UI.emptyState,true);
 assert.ok(cache.savedSession?.key);assert.ok(cache.savedSession?.refresh_token);
 const next=setup(api,cache).client;const state=await next.restoreRemembered();assert.equal(state.profile.year,null);assert.ok(next.session);
 await next.logout();assert.equal(cache.savedSession,null);
});

test('two independent clients synchronize encrypted records and wrong passwords fail',async()=>{
 const {api,cache,client}=setup();const value=await client.authenticate(2022,'sync-user',password,true,UI.emptyState);
 value.grades=[{id:'a',name:'private course',credits:3,grade:'A0'}];assert.equal(await client.save(value),true);
 const second=setup(api).client;assert.deepEqual((await second.authenticate(2022,'sync-user',password,false,UI.emptyState)).grades,value.grades);
 assert.ok(!JSON.stringify([...api.records.values()]).includes('private course'));assert.ok(!JSON.stringify([...cache.values.values()]).includes('private course'));
 await assert.rejects(setup(api).client.authenticate(2022,'sync-user','wrong-password',false,UI.emptyState),/비밀번호/);
});

test('offline saves keep ciphertext and retry after connection recovery',async()=>{
 const {api,client,cache}=setup();const value=await client.authenticate(2022,'offline-user',password,true,UI.emptyState);
 api.offline=true;value.profile.name='private student';assert.equal(await client.save(value),false);assert.equal(client.dirty,true);
 assert.ok(!JSON.stringify([...cache.values.values()]).includes('private student'));
 api.offline=false;await client.poll();assert.equal(client.dirty,false);
 const second=setup(api).client;assert.equal((await second.authenticate(2022,'offline-user',password,false,UI.emptyState)).profile.name,'private student');
});

test('simultaneous edits create a conflict rather than silently replacing a newer revision',async()=>{
 const {api,client}=setup();const a=await client.authenticate(2022,'conflict-user',password,true,UI.emptyState);
 const other=setup(api).client,b=await other.authenticate(2022,'conflict-user',password,false,UI.emptyState);
 a.profile.name='first';await client.save(a);b.profile.name='second';assert.equal(await other.save(b),false);assert.ok(other.conflict);
 const remote=await other.resolveConflict(false);assert.equal(remote.profile.name,'first');assert.equal(other.dirty,false);
});

test('derived PDF analysis synchronizes without raw files and account deletion removes all saved data',async()=>{
 const {api,client}=setup();const value=await client.authenticate(2022,'delete-user',password,true,UI.emptyState);await client.save(value);
 const doc=await Pdf.put({name:'test.pdf',size:9,arrayBuffer(){throw Error('must never retain PDF bytes');}},{status:'extracted',pageCount:1,requirementCandidates:[],sha256:'test',pages:[{text:'private analysis'}]});
 value.audit.programs=[{id:'p',requirementsPdf:doc}];await client.save(value);
 const other=setup(api).client,restored=await other.authenticate(2022,'delete-user',password,false,UI.emptyState);
 assert.equal(restored.audit.programs[0].requirementsPdf.analysis.pages[0].text,'private analysis');
 assert.ok(!('file' in restored.audit.programs[0].requirementsPdf));assert.equal(api.documents.size,0);
 assert.ok(!api.calls.some(call=>call.path.startsWith('/storage/')));
 assert.ok(!JSON.stringify([...api.records.values()]).includes('private analysis'));
 await client.logout();assert.equal(client.session,null);
 await client.authenticate(2022,'delete-user',password,false,UI.emptyState);await assert.rejects(client.deleteAccount('wrong-password'),/비밀번호/);
 await client.deleteAccount(password);assert.equal(api.users.size,0);assert.equal(api.records.size,0);assert.equal(api.documents.size,0);
 await assert.rejects(client.authenticate(2022,'delete-user',password,false,UI.emptyState));
});

test('unconfigured or secret-key configuration never falls back to a fake local account',async()=>{
 const client=new Client({url:'',publishableKey:''});assert.equal(client.configured,false);
 await assert.rejects(client.authenticate(2022,'alpha',password,true,UI.emptyState),/연결/);
 assert.equal(new Client({...config,publishableKey:'sb_secret_dont_use'}).configured,false);
});
