const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../web/program-rules.js');
const E=require('../web/graduation-engine.js');
function program(track='greek'){const i=P.data.items.find(p=>p.major==='고전문헌학');return P.hydrate({id:'cnp',catalogId:i.id,major:i.major,department:i.department,type:'linked',approved:true,approvalTerm:'2026-1',regulationChoice:track?'classics-'+track:''},{year:2022});}
function c(code,extra={}){const spec=['hanmun','greek','latin'].flatMap(t=>program(t).autoRule.recognitionCourses).find(s=>s.code===code);return {id:code,...spec,grade:'A0',term:'2024-1',category:'전공',courseType:'전공선택',provider:'cnp',assignments:['cnp'],assignmentMode:'manual',...extra};}
function evaluate(rows,p=program()){return E.evaluate({profile:{year:2022},programs:[p],courses:rows});}
const credits=r=>r.summary.programGpas.find(p=>p.id==='cnp').earnedCredits;
test('Classics offers three explicit tracks with three core courses, nine required and twelve elective credits',()=>{
 assert.equal(program('').autoRule.regulationOptions.length,3);assert.equal(program('').autoRule.variantId,undefined);
 for(const track of ['hanmun','greek','latin']){
  const p=program(track);assert.equal(p.autoRule.minimumCredits,21);assert.equal(p.autoRule.minimumRequiredCredits,9);assert.equal(p.autoRule.minimumElectiveCredits,12);
  const rows=p.autoRule.groups[0].courses.map(s=>c(s.code));assert.equal(P.progress(p,rows).groups[0].missing.length,0);
 }
 const han=program('hanmun').autoRule.groups[0].courses.map(s=>c(s.code));assert.ok(P.progress(program(),han).groups[0].missing.length);
});
test('Classics recognizes only one other-track course and three credits, leaving overall credits intact while selection is unresolved',()=>{
 const rows=['101.223','101.315'].map(code=>c(code));let r=evaluate(rows);assert.equal(r.summary.earnedCredits,6);assert.equal(credits(r),0);assert.ok(r.checks.some(c=>c.id==='programCourseCap:cnp:other-track'));
 assert.equal(credits(evaluate([rows[0]])),3);assert.equal(credits(evaluate([{...rows[0],credits:6}])),0);
 assert.equal(credits(evaluate([c('M2910.000900')])),0); // Latin-only is not automatically a Greek-track elective.
});
test('A coded designated Classics course taken before selection is assigned only through verified catalog identity',()=>{
 const p=program(),base=c('M2910.000700'),department='연계전공 고전문헌학';
 const row={...base,category:'일반선택',courseType:'일반선택',provider:'other',assignmentMode:'automatic',assignments:[],offeringDepartment:department,offeringId:'section',catalogIdentity:{code:base.code,name:base.name,department,category:'전공선택'},offerings:[{id:'section',code:base.code,name:base.name,department,category:'전선'}]};
 assert.equal(P.linkCourse(row,[p]).preMajorCourseType,'전공필수');assert.equal(credits(evaluate([row])),3);
 assert.deepEqual(P.linkCourse({...row,name:'같은 코드의 다른 수업'},[p]).assignments,[]);
});
