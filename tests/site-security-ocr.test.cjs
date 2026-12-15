const {test}=require('node:test'),assert=require('node:assert/strict');
const O=require('../web/screenshot-import.js');
const catalog=[{id:'a',name:'가상 지구물리학 및 실험 2',code:'999.222',section:'001'},{id:'b',name:'가상 천체과학 및 실험 2',code:'999.267',section:'001'}];
test('separate OCR layouts recover missed rows and repair numeric titles using the term catalog',()=>{
 const a={text:'건수: 2\n전필 (3학점) 잘못 읽힌 이름 999.222.001 A-'},b={text:'건수: 2\n전필 (3학점) 가상 지구물리학 및 실험 2 999.222.001 A-\n전필 (3학점) 가상 천체과학 및 실험 2 999.267.001 A0'};
 const r=O.reconcile([a,b],'2024-2',catalog);assert.equal(r.courses.length,2);assert.deepEqual(r.courses.map(c=>c.name),catalog.map(c=>c.name));assert.deepEqual(r.courses.map(c=>c.grade),['A-','A0']);
});
test('OCR disagreements never silently choose a grade or accept a missing course',()=>{
 const a={text:'건수: 1\n전필 (3학점) 과목 999.222.001 A-'},b={text:'건수: 1\n전필 (3학점) 과목 999.222.001 A0'};
 const r=O.reconcile([a,b],'2024-2',catalog);assert.equal(r.courses[0].grade,'');assert.equal(r.courses[0].pending,true);
 assert.throws(()=>O.reconcile([{text:a.text.replace('건수: 1','건수: 2')}],'2024-2',catalog),/2과목 중 1과목/);
});
test('wrong OCR section does not duplicate one catalog subject',()=>{
 const a={text:'건수: 1\n전필 (3학점) 과목 999.222.001 A-'},b={text:'건수: 1\n전필 (3학점) 과목 999.222.000 A-'};
 const r=O.reconcile([a,b],'2024-2',catalog);assert.equal(r.courses.length,1);assert.equal(r.courses[0].subtitle,'001');
});
const {Client}=require('../web/account-store.js'),{MockSupabase,MemoryCache}=require('./helpers/mock-supabase.cjs');
test('late token refresh cannot overwrite a replacement account session',async()=>{
 let finish;const c=new Client({url:'https://test.supabase.co',publishableKey:'sb_publishable_test'},{cache:new MemoryCache(),fetch:()=>new Promise(resolve=>finish=resolve)});
 c.session={expiresAt:0,refresh_token:'old'};const task=c.refreshToken();const next={access_token:'new-account'};c.session=next;finish(new Response(JSON.stringify({access_token:'old-account',expires_in:3600})));await assert.rejects(task,/로그인 상태/);assert.equal(c.session,next);assert.equal(c.session.access_token,'new-account');
});
test('notices, faculty, profile and grade names are escaped when rendered',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),context={Intl,Date,module:{exports:{}}};vm.runInNewContext(fs.readFileSync('web/notices.js','utf8'),context);const evil='<img src=x onerror=alert(1)>';
 const notice=context.SiteNotices.pageHTML({items:[{id:'x',content:evil,createdAt:'2026-12-14T00:00:00Z'}]},1,Date.parse('2026-12-15T00:00:00Z'));assert.ok(!notice.list.includes('<img'));assert.ok(notice.list.includes('&lt;img'));
 const D=require('../web/department.js');const html=D.view({}, {heading:s=>s},{faculty:{professors:[{name:evil,email:'x@example.test'}]},data:{},term:{year:2026,semester:'2',label:evil}});assert.ok(!html.includes('<img'));assert.ok(html.includes('&lt;img'));
});
