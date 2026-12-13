const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../web/program-rules.js');
const E=require('../web/graduation-engine.js');
function program(major,type='double',id='p'){const item=P.data.items.find(p=>p.major===major);return P.hydrate({id,catalogId:item.id,major:item.major,department:item.department,type,approved:true,approvalTerm:'2026-1'},{year:2022});}
function course(code,name,extra={}){return {id:code,code,name,credits:3,grade:'A0',term:'2024-1',category:'일반선택',courseType:'일반선택',provider:'other',assignments:[],assignmentMode:'automatic',offeringDepartment:'소비자아동학부',offeringId:code,catalogIdentity:{code,name,department:'소비자아동학부',category:'전공선택'},offerings:[{id:code,code,name,department:'소비자아동학부',category:'전선'}],...extra};}
test('Consumer double/minor use 39/24 credits; old and new information names are one of the six foundation choices',()=>{
 const double=program('소비자학전공'),minor=program('소비자학전공','minor');
 assert.equal(double.autoRule.minimumCredits,39);assert.equal(minor.autoRule.minimumCredits,24);
 const rows=[course('M1471.001300','소비자학의 이해'),course('357.201B','가계경제론'),course('M1471.001700','소비자와 정보'),course('357.402','소비자정보론')];
 assert.ok(P.progress(double,rows).groups[0].missing.length);
 rows.push(course('357.204','소비자행태론'));assert.equal(P.progress(double,rows).groups[0].missing.length,0);
 assert.equal(minor.autoRule.milestones.length,0);assert.ok(!minor.autoRule.groups.some(g=>g.id==='thesis-course'));
});
test('A verified consumer foundation identifies the sub-major within the shared department and counts before selection',()=>{
 const consumer=program('소비자학전공'),family=program('아동가족학전공','double','family');
 const c=course('M1471.001300','소비자학의 이해');assert.deepEqual(P.linkCourse(c,[consumer,family]).assignments,['p']);
 const r=E.evaluate({profile:{year:2022},programs:[consumer,family],courses:[c]});
 assert.equal(r.summary.programGpas.find(p=>p.id==='p').earnedCredits,3);assert.equal(r.summary.programGpas.find(p=>p.id==='family').earnedCredits,0);
 assert.deepEqual(P.linkCourse({...c,code:'wrong'},[consumer,family]).assignments,[]);
});
test('The life-sciences freshman seminar is excluded from Consumer degree credits even when manually assigned',()=>{
 const p=program('소비자학전공'),c=course('M2174.001600','생활과학신입생세미나',{credits:1,category:'전공',provider:'p',assignmentMode:'manual',assignments:['p']});
 const r=E.evaluate({profile:{year:2022},programs:[p],courses:[c]});
 assert.equal(r.summary.programGpas.find(p=>p.id==='p').earnedCredits,0);assert.ok(r.checks.some(c=>c.id.startsWith('programForbidden:')));
});
test('Child/Family requires the one-credit thesis subject only for the double degree and can resolve it within the shared department',()=>{
 const family=program('아동가족학전공'),minor=program('아동가족학전공','minor'),consumer=program('소비자학전공','double','consumer');
 assert.equal(family.autoRule.minimumCredits,39);assert.equal(minor.autoRule.minimumCredits,24);assert.equal(minor.autoRule.groups.length,0);assert.equal(minor.autoRule.milestones.length,0);
 const c=course('M2808.003100','아동가족학논문작성',{credits:1});
 assert.deepEqual(P.linkCourse(c,[family,consumer]).assignments,['p']);assert.equal(P.progress(family,[c]).groups[0].missing.length,0);
 assert.ok(P.progress(family,[course('M2808.002200','아동가족학연구',{credits:1})]).groups[0].missing.length);
 assert.ok(family.autoRule.forbiddenCourses.some(c=>c.name==='생활과학신입생세미나'));
});
