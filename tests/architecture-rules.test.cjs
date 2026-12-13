const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../web/program-rules.js');
const E=require('../web/graduation-engine.js');
function program(major,type='double',year=2022,approvalTerm='2026-1'){
 const item=P.data.items.find(p=>p.major===major);
 return P.hydrate({id:major==='건축학전공'?'arch':'eng',catalogId:item.id,major,name:item.name,college:item.college,department:item.department,type,approved:true,approvalTerm},{year});
}
function course(code,name,extra={}){
 const department='건축학과',id='section:'+code;
 return {id:code,code,name,credits:3,grade:'A0',term:'2024-1',category:'전공',courseType:'전공필수',provider:'other',assignments:[],assignmentMode:'automatic',offeringDepartment:department,offeringId:id,catalogIdentity:{code,name,department,category:'전공필수'},offerings:[{id,code,name,department,college:'공과대학',category:'전필'}],...extra};
}

test('Incoming architecture students use 110/102 and 66/60 rather than in-department reductions',()=>{
 for(const [type,total,required] of [['double',110,102],['minor',66,60]]){
  const p=program('건축학전공',type),r=p.autoRule;
  assert.equal(r.minimumCredits,total);assert.equal(r.minimumRequiredCredits,required);assert.equal(r.minimumElectiveCredits,total-required);
  const rows=r.groups[0].courses.map(s=>course(s.code,s.name,{credits:s.credits,assignments:['arch']}));
  assert.equal(P.progress(p,rows).required.current,required);
  assert.equal(P.progress(p,rows).groups[0].missing.length,0);
 }
 const minor=program('건축학전공','minor');
 assert.ok(!minor.autoRule.groups[0].courses.some(c=>c.code==='4012.401'));
 assert.ok(program('건축학전공').autoRule.groups[0].courses.some(c=>c.code==='4012.401'));
});

test('The verified 2021-2 selection boundary does not replace an earlier selection rule',()=>{
 const earlier=program('건축학전공','double',2020,'2021-1'),current=program('건축학전공','double',2020,'2021-2');
 assert.equal(earlier.autoRule.variantId,undefined);assert.equal(earlier.autoRule.status,'partial');
 assert.equal(current.autoRule.minimumRequiredCredits,102);
});

test('Architectural engineering does not invent an obligation to take every starred source-table course',()=>{
 for(const year of [2020,2021,2022,2023,2024,2025,2026]){
  const double=program('건축공학전공','double',year).autoRule,minor=program('건축공학전공','minor',year).autoRule;
  assert.equal(double.minimumCredits,39);assert.equal(double.minimumRequiredCredits,24);
  assert.equal(minor.minimumCredits,21);assert.equal(minor.minimumRequiredCredits,21);
  assert.equal(double.requiredClassificationComplete,false);assert.deepEqual(double.groups,[]);
 }
});

test('A verified short studio title can resolve architecture in a shared department before selection',()=>{
 const p=program('건축학전공'),c=course('M1498.000700','기초스튜디오 1',{category:'일반선택'});
 const linked=P.linkCourse(c,[p]);assert.deepEqual(linked.assignments,['arch']);assert.equal(linked.preMajorProgramId,'arch');
 assert.equal(P.ownsCourse(p,linked),true);
 assert.deepEqual(P.linkCourse({...c,name:'전혀 다른 스튜디오'},[p]).assignments,[]);
 const result=E.evaluate({profile:{year:2022},programs:[p],courses:[c]});
 assert.equal(result.summary.programGpas.find(p=>p.id==='arch').earnedCredits,3);
});

test('Shared architecture courses follow explicit allocation and approved overlaps without adding total credits twice',()=>{
 const arch=program('건축학전공'),eng=program('건축공학전공'),proof={status:'confirmed',evidence:'학과 중복 인정 승인'};
 const common=[course('4012.203','건축과 컴퓨터'),course('4013.204','건축구조시스템'),course('4012.312A','건축환경계획')];
 for(const c of common){
  assert.deepEqual(P.linkCourse(c,[arch,eng]).assignments,[]);
  assert.equal(P.linkCourse({...c,assignmentMode:'manual',assignments:['arch']},[arch,eng]).provider,'arch');
 }
 const courses=common.map(c=>({...c,assignmentMode:'manual',assignments:['home','arch','eng'],majorApproval:proof,overlapApproval:proof}));
 const result=E.evaluate({profile:{year:2022},programs:[arch,eng],courses,overlapPolicy:'new2026'});
 assert.equal(result.summary.totalCredits,9);
 assert.equal(result.summary.programGpas.find(p=>p.id==='arch').earnedCredits,9);
 assert.equal(result.summary.programGpas.find(p=>p.id==='eng').earnedCredits,9);
 assert.equal(result.checks.find(c=>c.id==='departmentOverlap:arch:own').current,9);
 assert.equal(result.checks.find(c=>c.id==='departmentOverlap:arch:third').current,0);
 assert.equal(result.checks.find(c=>c.id==='overlapCount').status,'met');
});
