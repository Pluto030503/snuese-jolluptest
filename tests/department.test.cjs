const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs');
const D=require('../web/department.js'),C=require('../web/account-crypto.js');
const {Client}=require('../web/account-store.js');
const {MockSupabase,MemoryCache}=require('./helpers/mock-supabase.cjs');
const data=JSON.parse(fs.readFileSync('web/data/department/timetable.json','utf8'));
const faculty=JSON.parse(fs.readFileSync('web/data/department/faculty.json','utf8'));
const term={year:2026,semester:'2',label:'2026학년도 2학기'};

test('이번 학기에는 공식 학부 전필 7과목과 강의·실험 14개 시간을 모두 표시한다',()=>{
 const items=data.semesters['2026-2'].items;
 assert.equal(items.length,7);assert.equal(D.layout(items).length,14);
 const html=D.timetable(term,data);
 assert.match(html,/09:00/);assert.match(html,/19:00/);
 for(const course of items){assert.ok(html.includes(course.name));assert.ok(html.includes(course.professor));}
 assert.ok(!html.includes('에어로졸 화학과 기후 변화'));assert.ok(!html.includes('지구과학실험'));
});
test('미래 학기 자료가 없거나 계절학기 전필이 없을 때 이전 학기를 대신 보여주지 않는다',()=>{
 assert.match(D.timetable({year:2099,semester:'1'},data),/준비하고/);
 assert.match(D.timetable({year:2026,semester:'summer'},{semesters:{'2026-summer':{items:[]}}}),/없어요/);
});
test('겹치는 수업은 나란히 배치하고 경계에서 맞닿은 수업은 겹침으로 세지 않는다',()=>{
 const items=[{name:'a',meetings:[{day:0,start:540,end:600}]},{name:'b',meetings:[{day:0,start:570,end:630}]},{name:'c',meetings:[{day:0,start:630,end:690}]}];
 const arranged=D.layout(items);assert.equal(arranged[0].lanes,2);assert.equal(arranged[1].lanes,2);
 assert.notEqual(arranged[0].lane,arranged[1].lane);assert.equal(arranged[2].lanes,1);
 const html=D.timetable(term,{semesters:{'2026-2':{items:[{name:'주말',schedule:'토(08:00~09:30)',meetings:[{day:5,start:480,end:570}]}]}}});
 assert.match(html,/토요일/);assert.match(html,/08:00~09:30/);
});
test('교수 수가 바뀌어도 모두 표시하고 사진 없이 필드를 안전하게 렌더링한다',()=>{
 const H={heading:title=>`<h1>${title}</h1>`};
 for(const professors of [faculty.professors.slice(0,1),faculty.professors,[...faculty.professors,{name:'<script>x</script>',specialty:'추가',email:'a@example.test'}]]){
  const html=D.view({},H,{faculty:{professors},data,term});
  assert.equal((html.match(/class="professor-card"/g)||[]).length,professors.length);
  assert.ok(!html.includes('<img'));assert.ok(!html.includes('<script>'));assert.match(html,/연락처/);
 }
});
test('예약 아이디는 대소문자·공백·전각 문자를 바꿔도 가입 요청 전에 차단한다',async()=>{
 for(const name of ['admin',' Administrator ','ROOT','superuser','ＡＤＭＩＮ']){
  assert.throws(()=>C.assertSignupId(name),/사용할 수 없는/);
  const api=new MockSupabase(),client=new Client({url:'https://test.supabase.co',publishableKey:'sb_publishable_test'},{fetch:api.fetch.bind(api),cache:new MemoryCache()});
  await assert.rejects(client.authenticate(2022,name,'1234',true,()=>({})),/사용할 수 없는/);
  assert.equal(api.calls.length,0);
 }
 assert.doesNotThrow(()=>C.assertSignupId('my-admin-study'));
});
