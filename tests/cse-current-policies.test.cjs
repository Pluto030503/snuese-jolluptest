const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../web/program-rules.js');
const E=require('../web/graduation-engine.js');
function program(type='double',curriculumYear=2026){const i=P.data.items.find(x=>x.major==='컴퓨터공학부');return P.hydrate({id:'cse',catalogId:i.id,major:i.major,department:i.department,type,approved:true,approvalTerm:'2026-1',curriculumYear},{year:2022});}
function law(term='2025-2',extra={}){return {id:'law',code:'M3244.000400',name:'AI와 법',credits:3,grade:'A0',term,category:'전공',courseType:'전공선택',provider:'other',assignmentMode:'automatic',assignments:[],offeringDepartment:'컴퓨터공학부',offeringId:'law',catalogIdentity:{code:'M3244.000400',name:'AI와 법',department:'컴퓨터공학부',category:'전공선택'},offerings:[{id:'law',code:'M3244.000400',name:'AI와 법',department:'컴퓨터공학부',college:'공과대학',category:'전선',academicCareer:'학사'}],...extra};}
function evaluate(rows,p=program()){return E.evaluate({profile:{year:2022},programs:[p],courses:rows});}
const credits=r=>r.summary.programGpas.find(p=>p.id==='cse').earnedCredits;
test('CSE AI and Law exclusion follows the course term, with summer preceding fall 2025',()=>{
 const assigned=term=>law(term,{assignmentMode:'manual',assignments:['cse']});
 assert.equal(credits(evaluate([assigned('2025-summer')])),3);
 for(const term of ['2025-2','2025-winter','2026-1']){
  const r=evaluate([assigned(term)]);assert.equal(credits(r),0);assert.equal(r.summary.earnedCredits,3);assert.ok(r.checks.some(c=>c.id==='datedProgramExclusion:law:cse'&&c.status==='deficit'));
 }
 assert.equal(evaluate([{...assigned('2026-1'),grade:'F'}]).summary.programGpas.find(p=>p.id==='cse').gpa,null);
 const unknown=evaluate([law('',{assignmentMode:'manual',assignments:['cse']})]);assert.equal(credits(unknown),0);assert.ok(unknown.checks.some(c=>c.id==='datedProgramExclusion:law:cse'&&c.status==='unknown'));
});
test('AI and Law is an external AI subject despite its catalog offering department and is not auto-assigned to the CSE minor',()=>{
 const c=law('2024-1'),p=program();assert.equal(P.linkCourse(c,[p]).provider,'other');assert.equal(P.isExternalCourse(p,c),true);
 assert.deepEqual(P.linkCourse(c,[p]).assignments,[]);
 const r=evaluate([{...c,assignmentMode:'manual',assignments:['cse']}]);assert.equal(r.checks.find(c=>c.id==='program:cse:externalLimit').current,3);
 assert.equal(credits(evaluate([c],program('minor'))),0);
});
test('CSE limits known 2026-standard external credits to six without inventing older standard applicability',()=>{
 const rows=Array.from({length:3},(_,i)=>({id:'outside'+i,code:'outside'+i,name:'승인된 타과 '+i,credits:3,grade:'A0',term:'2024-1',category:'전공',provider:'other',assignmentMode:'manual',assignments:['cse'],recognizedProgramIds:['cse']}));
 assert.equal(evaluate(rows).checks.find(c=>c.id==='program:cse:externalLimit').status,'deficit');
 assert.ok(!evaluate(rows,program('double',2024)).checks.some(c=>c.id==='program:cse:externalLimit'));
});
