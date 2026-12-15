const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const C=require('../web/account-crypto.js'),{Client}=require('../web/account-store.js'),{MockSupabase,MemoryCache}=require('./helpers/mock-supabase.cjs');
global.GraduationUI={defaultAudit:()=>({})};const UI=require('../web/account-ui.js');
const payloads=["' OR 1=1--",'admin\" onfocus=alert(1) x=\"','<img src=x onerror=alert(1)>','${7*7}','../../admin','alpha&role=admin','alpha\r\nAuthorization: Bearer bad',{$ne:null},['admin']];
test('malicious ids are rejected before any login request and HTML attributes escape reflected input',async()=>{
 for(const id of payloads){const api=new MockSupabase(),client=new Client({url:'https://test-project.supabase.co',publishableKey:'sb_publishable_test'},{fetch:api.fetch.bind(api),cache:new MemoryCache()});await assert.rejects(client.authenticate(null,id,'1234',false,UI.emptyState));assert.equal(api.calls.length,0);}
 const html=UI.login('signup',{id:'"><img src=x onerror=alert(1)>'});assert.ok(!html.includes('<img src=x'));assert.ok(html.includes('&quot;&gt;&lt;img'));
});
test('reserved IDs are normalized and rejected; notice is initially empty and hidden',()=>{
 for(const id of ['admin',' ADMIN ','administrator','root','superuser','ＡＤＭＩＮ'])assert.throws(()=>C.assertSignupId(id));
 const html=UI.login('signup');assert.ok(html.includes('role="alert" hidden></p>'));assert.ok(!html.includes('admin, administrator'));
});
test('production account handler rejects injection and malformed identity before calling Auth or SQL RPC',async()=>{
 let handler,calls=0;const source=fs.readFileSync('supabase/functions/accounts/index.ts','utf8').replace(/^import .*;\r?\n/,'').replace("Deno.env.get('SUPABASE_URL')!","Deno.env.get('SUPABASE_URL')").replace('(status:number,message:string)','(status,message)').replace('data.user.email!','data.user.email');
 vm.runInNewContext(source,{Deno:{env:{get:k=>k==='SUPABASE_URL'?'https://test.supabase.co':k==='SUPABASE_SERVICE_ROLE_KEY'?'test-only':undefined},serve:f=>handler=f},createClient:()=>({rpc:()=>{calls++;throw Error('unexpected')},auth:{admin:{createUser:()=>{calls++;throw Error('unexpected')}}}}),crypto,TextEncoder,TextDecoder,Uint8Array,Response,Intl,Date});
 const bodies=[...payloads.map(username=>({action:'register',username,lookup:'a'.repeat(64),authSecret:'a'.repeat(43)})),{action:'register',username:'valid-user',lookup:"' OR 1=1--",authSecret:'a'.repeat(43)}, {action:'delete',user_id:"' OR 1=1--"}];
 for(const body of bodies){const response=await handler(new Request('https://test.invalid',{method:'POST',headers:{origin:'https://pluto030503.github.io'},body:JSON.stringify(body)}));assert.ok([400,401].includes(response.status));}
 assert.equal(calls,0);
 const badOrigin=await handler(new Request('https://test.invalid',{method:'POST',headers:{origin:'https://evil.invalid'},body:'{}'}));assert.equal(badOrigin.status,403);
});
test('new registrations cannot claim IDs owned by legacy accounts',async()=>{
 let handler,created=0;const C=require('../web/account-crypto.js'),identity=await C.credentials(null,'legacy-reserved','1234'),legacy=await C.credentials(2022,'legacy-reserved','1234');
 const source=fs.readFileSync('supabase/functions/accounts/index.ts','utf8').replace(/^import .*;\r?\n/,'').replace("Deno.env.get('SUPABASE_URL')!","Deno.env.get('SUPABASE_URL')").replace('(status:number,message:string)','(status,message)').replace('data.user.email!','data.user.email');
 vm.runInNewContext(source,{Deno:{env:{get:k=>k==='SUPABASE_URL'?'https://test.supabase.co':k==='SUPABASE_SERVICE_ROLE_KEY'?'test-only':undefined},serve:f=>handler=f},createClient:()=>({rpc:async()=>({data:true}),auth:{admin:{listUsers:async()=>({data:{users:[{email:legacy.lookup+'@accounts.invalid'}]}}),createUser:async()=>{created++;return {}}}}}),crypto,TextEncoder,TextDecoder,Uint8Array,Response,Intl,Date});
 const r=await handler(new Request('https://test.invalid',{method:'POST',headers:{origin:'https://pluto030503.github.io'},body:JSON.stringify({action:'register',username:identity.username,lookup:identity.lookup,authSecret:identity.authSecret})}));assert.equal(r.status,409);assert.equal(created,0);
});
