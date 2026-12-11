const {test}=require('node:test'),assert=require('node:assert/strict');
const {Client}=require('../web/account-store.js');
const {MockSupabase,MemoryCache}=require('./helpers/mock-supabase.cjs');
const empty=year=>({profile:{year},grades:[],audit:{programs:[]}});
test('변경이 없는 동기화 점검은 성적 본문을 다시 다운로드하지 않는다',async()=>{
 const api=new MockSupabase(),options={fetch:api.fetch.bind(api),cache:new MemoryCache()},config={url:'https://test.supabase.co',publishableKey:'sb_publishable_test'};
 const a=new Client(config,options);await a.authenticate(2022,'poll-test','test-only',true,empty);api.calls=[];
 await a.poll();assert.equal(api.calls.length,1);assert.equal(api.calls[0].search,'?select=revision');
 let remote;const b=new Client(config,{...options,cache:new MemoryCache(),onRemote:s=>{remote=s;}});await b.authenticate(2022,'poll-test','test-only',false,empty);
 const state=empty(2022);state.grades=[{name:'수정된 과목'}];await a.save(state);api.calls=[];await b.poll();
 assert.deepEqual(remote,state);assert.equal(api.calls.length,2);
});
test('서버는 삭제 요청에도 비밀번호에서 유도한 재인증 값을 요구한다',async()=>{
 const api=new MockSupabase(),a=new Client({url:'https://test.supabase.co',publishableKey:'sb_publishable_test'},{fetch:api.fetch.bind(api),cache:new MemoryCache()});
 await a.authenticate(2022,'delete-test','test-only',true,empty);
 await assert.rejects(a.request('/functions/v1/accounts',{method:'POST',body:{action:'delete'}}));
 await assert.rejects(a.deleteAccount('wrong-password'));
 assert.equal(api.users.size,1);await a.deleteAccount('test-only');assert.equal(api.users.size,0);
});
