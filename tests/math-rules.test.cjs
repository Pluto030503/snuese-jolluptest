const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../web/program-rules.js');
const E=require('../web/graduation-engine.js');
function program(type='double',year=2022){const item=P.data.items.find(p=>p.major==='수리과학부');return P.hydrate({id:'math',catalogId:item.id,major:item.major,department:item.department,type,approved:true,approvalTerm:'2026-1'},{year});}
function course(id,extra={}){return {id,code:id,name:id,credits:3,grade:'A0',term:'2024-1',category:'전공',courseType:'전공선택',assignmentMode:'manual',provider:'math',assignments:['math'],...extra};}
test('Math double and minor require seven credits in the two correctly coded core subjects for 2020–26 cohorts',()=>{
 for(let year=2020;year<=2026;year++)for(const type of ['double','minor']){
  const p=program(type,year);assert.equal(p.autoRule.minimumRequiredCredits,7);
  const core=[course('M1407.000600',{code:'M1407.000600',name:'해석개론 및 연습 1',credits:4}),course('881.301',{code:'881.301',name:'현대대수학 1'})];
  assert.equal(P.progress(p,core).groups[0].missing.length,0);
  assert.equal(P.progress(p,[{...core[0],code:'3341.201',name:'해석개론 1'},core[1]]).groups[0].missing.length,1);
 }
 assert.equal(program().autoRule.minimumCredits,39);assert.equal(program('minor').autoRule.minimumCredits,21);
 assert.equal(program('minor').autoRule.maximumExternalCredits,0);
});
test('A matching requirement code cannot substitute an unrelated title; only verified aliases remain equivalent',()=>{
 const spec={code:'M1407.000600',name:'해석개론 및 연습 1',aliases:['해석개론및연습1']};
 assert.equal(P.matches({code:spec.code,name:'전혀 다른 수업'},spec),false);
 assert.equal(P.matches({code:'3341.201',name:spec.name},spec),false);
 assert.equal(P.matches({code:spec.code,name:'해석개론및연습1'},spec),true);
});
test('Math combined external/shared limit counts an externally offered overlapping course only once',()=>{
 const p=program(),rows=[course('own'),course('shared'),course('external',{provider:'other'}),course('both',{provider:'other'})];
 const allocations=new Map([['own',new Set(['math'])],['shared',new Set(['math','home'])],['external',new Set(['math'])],['both',new Set(['math','home'])]]);
 const check=P.checks(p,rows,rows,{allocations}).find(c=>c.id==='program:math:externalAndSharedLimit');
 assert.equal(check.current,9);assert.equal(check.status,'met');
 assert.equal(P.checks(p,rows,rows).find(c=>c.id===check.id).status,'unknown');
});
test('Engine evaluates the Math composite cap using actual approved allocations',()=>{
 const p=program(),proof={status:'confirmed',evidence:'학과 인정'};
 const rows=[...Array.from({length:4},(_,i)=>course('ext'+i,{provider:'other',recognizedProgramIds:['math']})),course('ownShared',{assignments:['home','math'],majorApproval:proof,overlapApproval:proof})];
 const result=E.evaluate({profile:{year:2022},programs:[p],courses:rows,overlapPolicy:'new2026'});
 const cap=result.checks.find(c=>c.id==='program:math:externalAndSharedLimit');
 assert.equal(cap.current,15);assert.equal(cap.status,'deficit');
 const unapproved=E.evaluate({profile:{year:2022},programs:[p],courses:rows.map(c=>({...c,overlapApproval:undefined})),overlapPolicy:'new2026'});
 assert.equal(unapproved.checks.find(c=>c.id===cap.id).current,12);
});
