const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../web/program-rules.js');
const E=require('../web/graduation-engine.js');
function program(choice='mot-2026-after',approvalTerm='2026-1'){
 const i=P.data.items.find(p=>p.major==='기술경영');return P.hydrate({id:'mot',catalogId:i.id,major:i.major,department:i.department,name:i.name,type:'combined',approved:true,approvalTerm,regulationChoice:choice},{year:2022});
}
function c(code,extra={}){const spec=program().autoRule.recognitionCourses.find(s=>s.code===code);return {id:code,code,name:spec?.name||code,credits:3,grade:'A0',term:'2024-1',category:'전공',courseType:'전공선택',provider:'mot',assignments:['mot'],assignmentMode:'manual',...extra};}
function evaluate(rows,programs=[program()]){return E.evaluate({profile:{year:2022},programs,courses:rows,overlapPolicy:'new2026'});}
const earned=(r,id='mot')=>r.summary.programGpas.find(p=>p.id===id).earnedCredits;
test('MOT requires an explicit choice between the two complete 2026 area schemes and allows the older selection cohort to choose',()=>{
 assert.equal(program('').autoRule.variantId,undefined);assert.equal(program('').autoRule.regulationOptions.length,2);
 assert.equal(program('mot-2026-after','2025-1').autoRule.variantId,'mot-2026-after');
 const rows=['400.015','251.205','251.321','251.303','406.315','406.319','4251.002A'].map(code=>c(code));
 assert.ok(P.progress(program('mot-2026-before'),rows).groups.every(g=>!g.missing.length));
 assert.ok(P.progress(program(),rows).groups[0].missing.length);
 assert.equal(program().autoRule.minimumCredits,39);assert.equal(program().autoRule.groups[5].minimumCount,2);
});
test('MOT economic-course cap waits for a choice, preserves all earned credits and then recognizes only the selected two',()=>{
 const rows=['200.105','200.106','M2171.001900'].map(code=>c(code));let r=evaluate(rows);
 assert.equal(r.summary.earnedCredits,9);assert.equal(earned(r),0);assert.ok(r.checks.some(c=>c.id==='programCourseCap:mot:economics'&&c.status==='unknown'));
 r=evaluate(rows.map((c,i)=>i===2?{...c,assignments:[]}:c));assert.equal(earned(r),6);assert.equal(r.summary.earnedCredits,9);
 assert.ok(!r.checks.some(c=>c.id.startsWith('programCourseCap:')));
});
test('MOT pair caps do not delete valid allocations to a second program or create stale overlap warnings',()=>{
 const other={id:'other',name:'별도 전공',type:'double',approved:true,approvalTerm:'2026-1',manualEntry:true};
 for(const pair of [['M1338.003000','406.310'],['251.207A','406.315']]){
  const r=evaluate(pair.map(code=>c(code,{assignments:['mot','other']})),[program(),other]);
  assert.equal(earned(r),0);assert.equal(earned(r,'other'),6);assert.equal(r.summary.earnedCredits,6);
  assert.ok(!r.checks.some(c=>c.id.startsWith('overlapApproval:')));
 }
});
test('A new-scheme-only or unlisted course needs recognition for the old scheme, including F grades in its GPA',()=>{
 const before=program('mot-2026-before'),newOnly=c('M1540.000500');
 assert.equal(earned(evaluate([newOnly],[before])),0);assert.equal(earned(evaluate([newOnly])),3);
 const unlisted=c('unlisted',{name:'목록 밖 과목'});let r=evaluate([unlisted]);assert.equal(earned(r),0);assert.ok(r.checks.some(c=>c.id==='programListed:unlisted:mot'));
 r=evaluate([{...unlisted,grade:'F'}]);assert.equal(r.summary.programGpas.find(p=>p.id==='mot').gpa,null);
 assert.equal(earned(evaluate([{...unlisted,recognizedProgramIds:['mot']}])),3);
});
