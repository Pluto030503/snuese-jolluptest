const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../web/program-rules.js');
const E=require('../web/graduation-engine.js');
globalThis.EarthGraduation=E;
require('../web/graduation-ui.js');
const UI=globalThis.GraduationUI;
const profile={year:2024,newTeps:526};
function program(major,type='double',id='p',extra={}){const item=P.data.items.find(p=>p.major===major);assert.ok(item,major);return{id,name:item.name,college:item.college,department:item.department,major:item.major,catalogId:item.id,type,approved:true,approvalTerm:'2025-1',...extra};}
function input(programs,courses=[],year=2024){return{profile:{...profile,year},programs,courses,overlapPolicy:'new2026'};}
function course(id,name,credits,provider,extra={}){return{id,name,credits,grade:'A+',category:'전공',provider,term:'2025-1',assignments:[provider],...extra};}
function rowsFor(p,year=2024){const r=P.resolve(p,{year}),rows=[];let seq=0;for(const g of r.groups){for(const s of g.courses.slice(0,g.minimumCount||g.courses.length))rows.push(course(p.id+'-'+seq++,s.name,s.credits||3,p.id));}return rows;}
const check=(r,id)=>r.checks.find(c=>c.id===id);

test('all 148 catalog items and supported cohorts resolve without inventing complete rules',()=>{
 assert.equal(P.data.items.length,148);
 for(const item of P.data.items)for(let year=2020;year<=2026;year++)for(const type of ['double','minor','combined','linked']){
  const r=P.resolve({...item,catalogId:item.id,type,approvalTerm:'2026-1',curriculumYear:2026},{year});
  assert.equal(r.coverageComplete,false);
  assert.ok(!Number.isFinite(r.minimumCredits)||r.minimumCredits>=0);
 }
});
test('CSE uses explicit chosen standard, rejects stale standards after entry-year changes',()=>{
 let p=program('컴퓨터공학부','double','c',{curriculumYear:2024});
 assert.equal(P.resolve(p,profile).minimumRequiredCredits,24);
 assert.equal(P.resolve({...p,curriculumYear:2025},profile).minimumRequiredCredits,21);
 assert.equal(P.resolve({...p,curriculumYear:2023},profile).status,'needsStandardYear');
 assert.equal(P.resolve(p,{year:2025}).status,'needsStandardYear');
 assert.equal(P.resolve({...p,curriculumYear:null},profile).status,'needsStandardYear');
});
test('aerospace uses both admission and exact inclusive selection boundaries',()=>{
 for(const [year,before,after] of [[2020,'2025-2','2026-1'],[2021,'2024-2','2025-1']]){
  const p=program('항공우주공학과','minor');
  const a=P.resolve({...p,approvalTerm:before},{year}),b=P.resolve({...p,approvalTerm:after},{year});
  assert.notEqual(a.variantId,b.variantId);
  assert.equal(a.minimumElectiveCredits,3);assert.equal(b.minimumElectiveCredits,2);
  assert.ok(a.groups.some(g=>g.id==='engineering-intro'));
  assert.ok(!b.groups.some(g=>g.id==='engineering-intro'));
 }
});
test('ME has same total but different required/thesis/elective composition',()=>{
 const p=program('기계공학부');
 assert.equal(P.resolve(p,{year:2020}).minimumCredits,39);
 assert.equal(P.resolve(p,{year:2020}).minimumRequiredCredits,36);
 assert.equal(P.resolve(p,{year:2024}).minimumRequiredCredits,21);
 assert.equal(P.resolve(p,{year:2024}).minimumElectiveCredits,18);
});
test('two simultaneous programs independently count requirements, electives and GPAs',()=>{
 const c=program('컴퓨터공학부','double','c',{curriculumYear:2025}),m=program('기계공학부','minor','m');
 const rows=[...rowsFor(c),...rowsFor(m).map(c=>({...c,grade:'B0'})),...Array.from({length:6},(_,i)=>course('ce'+i,'컴공 선택 '+i,3,'c')),...Array.from({length:3},(_,i)=>course('me'+i,'기계 선택 '+i,3,'m',{grade:'B0'}))];
 const r=E.evaluate(input([c,m],rows));
 const cs=r.summary.programProgress.find(p=>p.id==='c'),me=r.summary.programProgress.find(p=>p.id==='m');
 assert.deepEqual(cs.required,{current:21,target:21});assert.deepEqual(cs.elective,{current:18,target:18});
 assert.deepEqual(me.required,{current:12,target:12});assert.deepEqual(me.elective,{current:9,target:9});
 assert.equal(r.summary.earnedCredits,60);
 assert.ok(Math.abs(r.summary.programGpas.find(p=>p.id==='c').gpa-4.3)<1e-9);
 assert.equal(r.summary.programGpas.find(p=>p.id==='m').gpa,3);
 assert.ok(check(r,'program:c:rules').status==='unknown');assert.equal(r.eligible,null);
});
test('shared course counts once globally, twice only after the precise pair approval',()=>{
 const a=program('컴퓨터공학부','double','a',{curriculumYear:2025}),b=program('기계공학부','double','b');
 const row=course('shared','자료구조',3,'a',{assignments:['b','a'],recognizedProgramIds:['b'],overlapApprovals:{'a|b':true}});
 let r=E.evaluate(input([a,b],[row]));
 assert.equal(r.summary.earnedCredits,3);assert.ok(r.summary.programProgress.every(p=>p.total.current===3));
 delete row.overlapApprovals;r=E.evaluate(input([a,b],[row]));
 assert.equal(r.summary.programProgress.find(p=>p.id==='a').total.current,3);
 assert.equal(r.summary.programProgress.find(p=>p.id==='b').total.current,0);
 assert.equal(r.summary.programGpas.find(p=>p.id==='b').gpa,null);
 assert.equal(check(r,'overlapApproval:shared').status,'unknown');
});
test('three programs require every pair approval; unrelated approval cannot unlock a third',()=>{
 const ps=[program('컴퓨터공학부','double','a',{curriculumYear:2025}),program('기계공학부','double','b'),program('항공우주공학과','double','c')];
 const row=course('shared','자료구조',3,'a',{assignments:['a','b','c'],recognizedProgramIds:['b','c'],overlapApprovals:{'a|b':true,'a|c':true}});
 let r=E.evaluate(input(ps,[row]));assert.equal(check(r,'overlapApproval:shared').status,'unknown');
 row.overlapApprovals['b|c']=true;r=E.evaluate(input(ps,[row]));assert.ok(r.summary.programProgress.every(p=>p.total.current===3));assert.equal(r.summary.earnedCredits,3);
});
test('four distinct shared courses exceed the global new-rule limit even with two programs',()=>{
 const ps=[program('컴퓨터공학부','double','a',{curriculumYear:2025}),program('기계공학부','double','b')];
 const rows=Array.from({length:4},(_,i)=>course('s'+i,'선택 '+i,3,'a',{assignments:['a','b'],recognizedProgramIds:['b'],overlapApprovals:{'a|b':true}}));
 assert.equal(check(E.evaluate(input(ps,rows)),'overlapCount').status,'deficit');
});
test('minor/linked overlap is not legalized by checking an approval box',()=>{
 const ps=[program('컴퓨터공학부','double','a',{curriculumYear:2025}),program('기계공학부','minor','b')];
 const row=course('shared','자료구조',3,'a',{assignments:['a','b'],recognizedProgramIds:['b'],overlapApprovals:{'a|b':true}});
 assert.equal(check(E.evaluate(input(ps,[row])),'overlapType:shared').status,'deficit');
});
test('same-name subjects at different providers remain distinct; repeats at one provider require selection',()=>{
 const ps=[program('기계공학부','double','a'),program('항공우주공학과','double','b')];
 const rows=[course('x','열역학',3,'a'),course('y','열역학',3,'b')];
 assert.equal(E.evaluate(input(ps,rows)).summary.earnedCredits,6);
 rows[1].provider='a';rows[1].assignments=['a'];
 assert.equal(E.evaluate(input(ps,rows)).summary.earnedCredits,0);
});
test('business area alternatives consume one course and put excess area credits into electives',()=>{
 const p=program('경영학과'),rows=rowsFor(p);rows.push(course('extra','관리회계',3,'p'));
 const resolved=P.hydrate(p,profile),r=P.progress(resolved,rows);
 assert.equal(r.required.current,23);assert.equal(r.elective.current,3);
 assert.equal(new Set(r.groups.flatMap(g=>g.chosen.map(c=>c.id))).size,r.requiredRows.length);
});
test('statistics minor allows combined mathematical statistics, double rejects it',()=>{
 const p=program('통계학과','minor'),rows=['확률의 개념 및 응용','전산통계 및 실험','회귀분석 및 실습','수리통계'].map((n,i)=>course('s'+i,n,3,'p',n==='수리통계'?{code:'M1399.000900'}:{}));
 const r=P.progress(P.hydrate(p,profile),rows);
 assert.ok(r.groups.every(g=>!g.missing.length));
 const d={...p,type:'double'};assert.ok(P.checks(P.hydrate(d,profile),rows,rows).some(c=>c.id.includes('forbidden')&&c.status==='deficit'));
});
test('unavailable, own major, duplicate and missing-approval programs do not silently reduce home credits',()=>{
 const n=program('간호학과');let r=E.evaluate(input([n]));assert.equal(r.summary.majorTarget,60);assert.equal(check(r,'program:p:availability').status,'unknown');
 assert.equal(P.resolve({name:'지구과학교육과',type:'double'},profile).eligibleForApproval,false);
 const c=program('컴퓨터공학부','double','a',{curriculumYear:2025});r=E.evaluate(input([c,{...c,id:'b',type:'minor'}]));assert.equal(check(r,'duplicatePrograms').status,'deficit');
 r=E.evaluate(input([{...c,approvalTerm:''}]));assert.equal(r.summary.majorTarget,60);
});
test('degree target uses a conservative distinct-credit lower bound instead of naively adding all programs',()=>{
 const a=program('건축학전공','double','a',{approvalTerm:'2025-1'}),b=program('컴퓨터공학부','double','b',{curriculumYear:2025});
 let r=E.evaluate(input([a]));assert.equal(r.summary.totalTarget,144);assert.equal(r.summary.totalTargetComplete,false);
 r=E.evaluate(input([a,b]));assert.equal(r.summary.totalTarget,165);
});
test('milestone completion is scoped to its variant and does not transfer to another curriculum',()=>{
 const p=program('컴퓨터공학부','double','p',{curriculumYear:2024,completedMilestones:{thesis:true},milestoneRuleKey:'cse-double-2024'});
 let r=E.evaluate(input([p]));assert.equal(check(r,'program:p:milestone:thesis').status,'met');
 r=E.evaluate(input([{...p,curriculumYear:2025}]));assert.equal(check(r,'program:p:milestone:thesis').status,'unknown');
});
test('malformed acknowledgement arrays cannot crash evaluation',()=>{
 const p=program('기계공학부');const row=course('a','열역학',3,'p',{suApprovedProgramIds:8});
 assert.doesNotThrow(()=>E.evaluate(input([p],[row])));assert.equal(E.evaluate(input([p],[row])).summary.earnedCredits,0);
});

test('major S grades earn assigned multi-major credits without a separate S/U approval; U never earns credits',()=>{
 const p=program('기계공학부');
 const row=course('s','열역학',3,'p',{grade:'S',courseType:'전공필수'});
 let result=E.evaluate(input([p],[row]));
 assert.equal(result.summary.programProgress[0].required.current,3);
 assert.ok(!result.checks.some(c=>c.id.startsWith('su:')));
 assert.equal(result.summary.overallGpa,null);
 result=E.evaluate(input([p],[{...row,grade:'U'}]));
 assert.equal(result.summary.earnedCredits,0);
 assert.equal(result.summary.programProgress[0].required.current,0);
});

test('changing a program standard keeps grades but invalidates only affected pair approvals',()=>{
 const p=program('기계공학부','minor','b');
 const row=course('x','열역학',3,'b',{assignments:['a','b','c'],overlapApproval:true,overlapApprovals:{'a|b':true,'a|c':true,'b|c':true}});
 const [next]=UI.reconcileProgramCourses([row],p,{...p,type:'double'});
 assert.deepEqual(next.assignments,row.assignments);
 assert.deepEqual(next.overlapApprovals,{'a|c':true});
 assert.equal(next.overlapApproval,undefined);
 assert.equal(row.overlapApproval,true);
});

test('removing or replacing a program preserves grades and clears its assignments and acknowledgements',()=>{
 const p=program('기계공학부','double','b');
 const row=course('x','열역학',3,'b',{assignments:['a','b'],recognizedProgramIds:['a','b'],overlapApprovals:{'a|b':true}});
 const [next]=UI.reconcileProgramCourses([row],p,null);
 assert.equal(next.credits,3);assert.equal(next.provider,'other');
 assert.deepEqual(next.assignments,['a']);assert.deepEqual(next.recognizedProgramIds,['a']);
 assert.deepEqual(next.overlapApprovals,{});
});

test('adding a third assignment does not inherit an old blanket overlap approval',()=>{
 const row=course('x','열역학',3,'a',{assignments:['a','b'],overlapApproval:true,overlapApprovals:{'a|b':true}});
 const next=UI.updateCourse(row,{assignments:['a','b','c']});
 assert.equal(next.overlapApproval,undefined);
 assert.deepEqual(next.overlapApprovals,{'a|b':true});
});
