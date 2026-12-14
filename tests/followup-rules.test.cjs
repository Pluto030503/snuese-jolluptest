const {test}=require('node:test'),assert=require('node:assert/strict');
const P=require('../web/program-rules.js'),E=require('../web/graduation-engine.js');
function bmb(term='2025-1'){
 const item=P.data.items.find(p=>p.major==='뇌-마음-행동');
 return P.hydrate({id:'bmb',catalogId:item.id,major:item.major,department:item.department,college:item.college,name:item.name,type:'linked',approved:true,approvalTerm:term},{year:2022});
}
function row(spec,i,extra={}){return {id:'c'+i,name:spec.name,code:spec.code,credits:spec.credits||3,grade:'A0',category:'전공',courseType:'전공선택',provider:'bmb',term:'2023-1',assignments:['bmb'],...extra};}
const distribution=(p,rows)=>P.checks(p,rows,rows).find(c=>c.id==='program:bmb:distribution:elective-fields');
test('BMB changes from eight elective fields to three at the 2024-2 selection boundary',()=>{
 const old=bmb('2024-1'),recent=bmb('2024-2');
 assert.equal(old.autoRule.distributionRequirements[0].groups.length,8);
 assert.equal(recent.autoRule.distributionRequirements[0].groups.length,3);
 assert.equal(recent.autoRule.minimumRequiredCredits,6);assert.equal(recent.autoRule.minimumElectiveCredits,15);
 const required=recent.autoRule.groups[0].courses.map((s,i)=>row(s,i));
 assert.equal(P.progress(recent,required).required.current,6);
 assert.equal(distribution(recent,required).current,0);
});
test('BMB counts separate elective fields, rather than accepting three courses in one field',()=>{
 const p=bmb(),groups=p.autoRule.distributionRequirements[0].groups;
 const one=groups[0].courses.slice(0,3).map((s,i)=>row(s,i));
 assert.equal(distribution(p,one).current,1);assert.equal(distribution(p,one).status,'deficit');
 const three=groups.map((g,i)=>row(g.courses[0],i));
 assert.equal(distribution(p,three).current,3);assert.equal(distribution(p,three).status,'met');
});
test('A shared course cannot independently fulfill two distribution fields',()=>{
 const p=bmb(),shared=p.autoRule.distributionRequirements[0].groups[0].courses[0];
 const copy=structuredClone(p);
 copy.autoRule.distributionRequirements[0].groups=[{courses:[shared]},{courses:[shared]}];
 assert.equal(distribution(copy,[row(shared,0)]).current,1);
});
test('BMB recognizes an exactly identified prior course and does not mutate the input',()=>{
 const p=bmb(),spec=p.autoRule.recognitionCourses.find(c=>c.code==='207.223');
 const c=row(spec,0,{category:'일반선택',provider:'other',assignments:[],offeringDepartment:'심리학과',catalogIdentity:{code:spec.code,name:spec.name,department:'심리학과',category:'전공선택'}}),original=structuredClone(c);
 const result=E.evaluate({profile:{year:2022},programs:[p],courses:[c]});
 assert.equal(result.summary.programProgress.find(x=>x.id==='bmb').elective.current,3);
 assert.equal(result.summary.programGpas.find(x=>x.id==='bmb').gpa,4);
 assert.deepEqual(c,original);
 const wrong={...c,code:'999.999'};
 assert.equal(P.linkCourse(wrong,[p]).preMajorProgramId,null);
});
test('Workforce current requirements require an explicit choice when the historical boundary is unknown',()=>{
 const item=P.data.items.find(p=>p.major==='산업인력개발학전공');
 const p={id:'p',catalogId:item.id,college:item.college,department:item.department,major:item.major,name:item.name,type:'double',approved:true,approvalTerm:'2024-1'};
 assert.equal(P.resolve(p,{year:2022}).variantId,undefined);
 const resolved=P.hydrate({...p,regulationChoice:'published-current'},{year:2022});
 assert.equal(resolved.autoRule.minimumCredits,41);assert.equal(resolved.autoRule.minimumRequiredCredits,20);
 const courses=resolved.autoRule.groups[0].courses.map((s,i)=>({...row(s,i),credits:s.credits}));
 assert.equal(P.progress(resolved,courses).required.current,20);
 const minor=P.hydrate({...p,type:'minor',regulationChoice:'published-current'},{year:2022});
 const core=minor.autoRule.groups[0].courses.map((s,i)=>row(s,i));
 const progress=P.progress(minor,core);
 assert.equal(progress.required.current,12);assert.equal(progress.elective.current,6);
 assert.equal(minor.autoRule.minimumElectiveCredits,9);assert.equal(minor.autoRule.milestones.length,0);
});
function biology(year=2024,type='double'){
 const item=P.data.items.find(p=>p.major==='생명과학부');
 return P.hydrate({id:'bio',catalogId:item.id,major:item.major,department:item.department,college:item.college,name:item.name,type,approved:true,approvalTerm:(year+1)+'-1'},{year});
}
test('Biology applies entry-year changes independently from the selection term',()=>{
 for(const [year,required] of [[2020,19],[2022,19],[2023,19],[2024,13],[2025,13],[2026,13]]){
  const p=biology(year);assert.equal(p.autoRule.minimumRequiredCredits,required);
  assert.equal(p.autoRule.minimumElectiveCredits,39-required);
 }
 assert.ok(biology(2022).autoRule.groups.some(g=>g.courses.some(c=>c.code==='3346.204')));
 assert.ok(!biology(2023).autoRule.groups.some(g=>g.courses.some(c=>c.code==='3346.204')));
 assert.ok(biology(2023).autoRule.groups.some(g=>g.courses.some(c=>c.code==='3346.415')));
 assert.equal(biology(2024).autoRule.groups.find(g=>g.id==='required-electives').courses.length,2);
 assert.equal(biology(2025).autoRule.groups.find(g=>g.id==='required-electives').courses.length,3);
});
test('Biology minimizes no real requirement by classifying its obligatory labs as electives',()=>{
 const p=biology(2022),courses=p.autoRule.groups.flatMap(g=>g.courses.filter(c=>!c.code.startsWith('M2173.')).map((s,i)=>row(s,g.id+i)));
 const progress=P.progress(p,courses);
 assert.equal(progress.required.current,19);assert.equal(progress.elective.current,4);
 const minor=biology(2025,'minor');
 assert.equal(minor.autoRule.minimumRequiredCredits,12);assert.equal(minor.autoRule.minimumElectiveCredits,9);
 assert.equal(minor.autoRule.maximumExternalCredits,0);assert.deepEqual(minor.autoRule.milestones,[]);
 assert.equal(minor.autoRule.groups.length,1);
});
test('Biology selects four core subjects without falsely failing a valid elective distribution',()=>{
 const p=biology(2024),core=p.autoRule.groups.find(g=>g.id==='core').courses.filter(c=>!c.code.startsWith('M2173.'));
 const extra=p.autoRule.distributionRequirements[0].groups[0].courses.filter(c=>['300.317','3346.408'].includes(c.code));
 const courses=[...core,...extra].map((s,i)=>row(s,i));
 for(const rows of [courses,[...courses].reverse()]){
  const progress=P.progress(p,rows),checks=P.checks(p,rows,rows);
  assert.equal(progress.required.current,12);assert.equal(progress.elective.current,12);
  assert.equal(checks.find(c=>c.id==='program:bio:requirement:advanced-electives').status,'met');
  assert.equal(checks.find(c=>c.id==='program:bio:distribution:advanced-fields').status,'met');
 }
 const onlyCore=courses.slice(0,6),checks=P.checks(p,onlyCore,onlyCore);
 assert.equal(checks.find(c=>c.id==='program:bio:requirement:advanced-electives').status,'deficit');
});
test('Biology renamed biochemistry credits fulfill an older core requirement exactly once',()=>{
 const p={...biology(2022),approvalTerm:'2026-1'},spec=p.autoRule.recognitionCourses.find(c=>c.code==='M2173.004600');
 const c=row(spec,0,{term:'2025-1',category:'일반선택',provider:'other',assignments:[],offeringDepartment:'생명과학부',catalogIdentity:{code:spec.code,name:spec.name,department:'생명과학부',category:'전공선택'}});
 const result=E.evaluate({profile:{year:2022},programs:[p],courses:[c]});
 assert.equal(result.summary.programProgress.find(x=>x.id==='bio').required.current,3);
 assert.equal(result.summary.programGpas.find(x=>x.id==='bio').gpa,4);
});
function finance(term='2026-1',choice=''){
 const item=P.data.items.find(p=>p.major==='금융수학');
 return P.hydrate({id:'finance',catalogId:item.id,major:item.major,department:item.department,college:item.college,name:item.name,type:'linked',approved:true,approvalTerm:term,regulationChoice:choice},{year:2022});
}
test('Financial mathematics requires a historical choice before 2026 and applies the new rule from 2026',()=>{
 assert.equal(finance('2025-2').autoRule.variantId,undefined);
 assert.equal(finance('2025-2').autoRule.regulationOptions.length,2);
 assert.equal(finance().autoRule.variantId,'finance-mathematics-2026');
 assert.equal(finance('2026-1','legacy').autoRule.variantId,'finance-mathematics-2026');
 const old=finance('2025-2','legacy'),current=finance('2025-2','adopt2026');
 const code='881.425';assert.ok(old.autoRule.groups[0].courses.some(c=>c.code===code));
 assert.ok(!current.autoRule.groups[0].courses.some(c=>c.code===code));
});
test('Financial mathematics does not count old and new stochastic codes as two core subjects',()=>{
 const p=finance('2025-2','legacy'),core=p.autoRule.groups[0].courses;
 const rows=['M1407.002500','M1407.001000','3341.451'].map((code,i)=>row(core.find(c=>c.code===code),i));
 const progress=P.progress(p,rows);
 assert.equal(progress.required.current,6);assert.ok(progress.groups[0].missing.length);
 const check=P.checks(p,rows,rows).find(c=>c.id==='program:finance:group:required');
 assert.ok(!check.courseChoices.courses.includes('확률미분방정식 1'));
 const attempts=rows.slice(0,2).map((c,i)=>({...c,term:i?'2024-1':'2022-1',assignments:['finance'],provider:'finance'}));
 const ambiguous=E.evaluate({profile:{year:2022},programs:[p],courses:attempts});
 assert.equal(ambiguous.summary.programProgress[0].total.current,0);
 assert.ok(ambiguous.checks.some(c=>c.id.startsWith('repeat:')&&c.status==='unknown'));
 const result=E.evaluate({profile:{year:2022},programs:[p],courses:[attempts[0],{...attempts[1],counted:true}]});
 assert.equal(result.summary.programProgress[0].total.current,3);
});
test('Financial mathematics separates removed electives and newly added electives by the chosen rule',()=>{
 const old=finance('2025-2','legacy'),current=finance();
 for(const code of ['M1505.000300','326.637']){
  assert.ok(old.autoRule.recognitionCourses.some(c=>c.code===code));
  assert.ok(!current.autoRule.recognitionCourses.some(c=>c.code===code));
 }
 assert.ok(current.autoRule.recognitionCourses.some(c=>c.code==='M1505.002000'));
 assert.ok(!old.autoRule.recognitionCourses.some(c=>c.code==='M1505.002000'));
});
function partial(major,id){const item=P.data.items.find(p=>p.major===major);return P.hydrate({...item,id,catalogId:item.id,name:item.name,type:'double',approved:true,approvalTerm:'2025-1'},{year:2022});}
function before(spec,p){return {...row(spec,0),term:'2023-1',category:'일반선택',provider:'other',assignments:[],offeringDepartment:p.department,catalogIdentity:{code:spec.code,name:spec.name,department:p.department,category:'전공선택'}};}
test('Asian submajors use exact own-submajor codes within their shared school',()=>{
 const japan=partial('일본언어문명전공','japan'),india=partial('인도언어문명전공','india');
 assert.equal(japan.department,india.department);
 const spec=japan.autoRule.ownCourseIdentities.find(c=>c.code==='1003.271'),c=before(spec,japan);
 assert.equal(P.linkCourse(c,[japan,india]).preMajorProgramId,'japan');
 const result=E.evaluate({profile:{year:2022},programs:[japan,india],courses:[c]});
 assert.equal(result.summary.programProgress.find(p=>p.id==='japan').elective.current,3);
 assert.equal(result.summary.programProgress.find(p=>p.id==='india').total.current,0);
 assert.equal(japan.autoRule.minimumRequiredCredits,null);
 const shared=before(japan.autoRule.ownCourseIdentities.find(c=>c.code==='1003.221'),japan);
 assert.equal(P.linkCourse(shared,[japan,india]).preMajorProgramId,null);
 assert.equal(P.linkCourse({...c,name:'다른 과목'},[japan,india]).preMajorProgramId,null);
});
test('Horticulture identities resolve its own courses without borrowing another plant submajor',()=>{
 const p=partial('원예생명공학전공','hort'),spec=p.autoRule.ownCourseIdentities.find(c=>c.code==='5172.301');
 const c=before(spec,p);assert.equal(P.linkCourse(c,[p]).preMajorProgramId,'hort');
 assert.equal(P.linkCourse(before({code:'5171.207',name:'작물생태학'},p),[p]).preMajorProgramId,null);
 assert.equal(P.resolve(p,{year:2022}).minimumRequiredCredits,null);
});
function arch(major,type='double',choice){const item=P.data.items.find(p=>p.major===major);return P.hydrate({...item,id:major,catalogId:item.id,type,approved:true,approvalTerm:'2025-1',...(choice?{regulationChoice:choice}:{})},{year:2022});}
test('Archaeology and art history separate incoming requirements from primary-major language rules',()=>{
 const a=arch('고고학전공'),h=arch('미술사학전공');
 assert.equal(a.autoRule.minimumCredits,39);assert.equal(a.autoRule.minimumRequiredCredits,9);assert.equal(h.autoRule.minimumRequiredCredits,6);
 assert.equal(a.autoRule.minimumSecondForeignCredits,undefined);assert.equal(h.autoRule.minimumEnglishCourses,undefined);
 const core=a.autoRule.groups[0].courses[0],c=before(core,a),original=structuredClone(c);
 assert.equal(P.linkCourse(c,[a,h]).preMajorProgramId,a.id);
 const result=E.evaluate({profile:{year:2022},programs:[a,h],courses:[c]});
 assert.equal(result.summary.programProgress.find(p=>p.id===a.id).required.current,3);
 assert.equal(result.summary.programProgress.find(p=>p.id===h.id).total.current,0);assert.deepEqual(c,original);
 const seminar=a.autoRule.requirementGroups[0].courses[0],taken={...row(seminar,9),provider:a.id,assignments:[a.id]};
 assert.equal(P.progress(a,[taken]).required.current,0);assert.equal(P.progress(a,[taken]).elective.current,3);
 assert.ok(P.checks(a,[taken],[taken]).some(x=>x.id.includes('requirement:seminar')&&x.status==='met'));
});
test('Archaeology/art history minor current 24-credit criteria require explicit applicability and no thesis',()=>{
 for(const name of ['고고학전공','미술사학전공']){
  assert.equal(arch(name,'minor').autoRule.variantId,undefined);
  const p=arch(name,'minor','published-current');assert.equal(p.autoRule.minimumCredits,24);assert.equal(p.autoRule.milestones.length,0);
  assert.equal(p.autoRule.minimumRequiredCredits,name==='고고학전공'?9:3);
 }
});
function ems(year=2022,type='double'){const item=P.data.items.find(p=>p.major==='환경재료과학전공');return P.hydrate({...item,id:'ems',catalogId:item.id,type,approved:true,approvalTerm:'2025-1'},{year});}
test('Environmental materials double uses its own 38 required credits and demands S for thesis',()=>{
 const p=ems(),specs=p.autoRule.groups.flatMap(g=>g.courses),courses=specs.map((s,i)=>({...row(s,i),provider:p.id,assignments:[p.id],grade:s.allowedGrades?'S':'A0'}));
 assert.match(P.checks(p,courses,courses).find(x=>x.id==='program:ems:credits').source.url,/category\/board-/);
 assert.equal(P.progress(p,courses).required.current,38);assert.equal(P.progress(p,courses).elective.target,10);
 assert.equal(P.checks(p,courses,courses).find(x=>x.id==='program:ems:group:thesis-course').status,'met');
 const wrong=courses.map(c=>c.code==='M1699.000400'?{...c,grade:'A0'}:c);
 assert.equal(P.checks(p,wrong,wrong).find(x=>x.id==='program:ems:group:thesis-course').status,'deficit');
 assert.equal(P.progress(p,wrong).required.current,35);
});
test('Environmental materials minor needs 24 credits of required subjects without forcing thesis',()=>{
 const p=ems(2020,'minor'),specs=p.autoRule.groups[0].courses.filter(s=>s.code!=='M1699.000400'&&s.credits===3).slice(0,8),courses=specs.map((s,i)=>row(s,i));
 assert.equal(P.progress(p,courses).required.current,24);assert.equal(P.progress(p,courses).elective.target,0);
 assert.equal(P.checks(p,courses,courses).find(x=>x.id==='program:ems:group:required').status,'met');assert.equal(p.autoRule.milestones.length,0);
 const later=ems(2023);assert.equal(later.autoRule.minimumCredits,48);assert.equal(later.autoRule.minimumRequiredCredits,null);assert.equal(later.autoRule.groups.length,0);
 assert.ok(P.reviewDetails(later).some(x=>x.includes('전공필수 과목 목록')));
});
test('Archaeology elective recognition respects course and credit caps and rejects ambiguous source typos',()=>{
 const a=arch('고고학전공'),list=a.autoRule.recognitionCourses;
 assert.ok(list.length>10);assert.equal(a.autoRule.maximumExternalCredits,12);
 assert.ok(!list.some(c=>c.code==='109.22'));assert.ok(!list.some(c=>c.code==='208.318A'&&c.name==='아메리카지리'));
 const courses=list.slice(0,5).map((s,i)=>({...row(s,i),provider:'other',assignments:[a.id],recognizedProgramIds:[a.id]}));
 const result=E.evaluate({profile:{year:2022},programs:[a],courses});
 assert.ok(result.checks.some(c=>c.id.includes('programCourseCap')&&c.status==='unknown'));
 assert.equal(result.summary.programProgress.find(p=>p.id===a.id).total.current,0);
});
const beforeData=JSON.stringify(P.data);
test('Resolving cohort variants preserves department review notes without mutating rule data',()=>{
 const p=ems();assert.ok(P.reviewDetails(p).some(s=>s.includes('3학점')));assert.ok(P.reviewDetails(p).some(s=>s.includes('타과')));
 assert.ok(!P.reviewDetails(p).some(s=>s.includes('이 학번의 지정 전필 구성')));
 const item=P.data.items.find(p=>p.baselineRows.some(r=>r.effectiveChangeDateUnverified));
 if(item){const spec={...item,id:'review-repeat',catalogId:item.id,type:'double',approved:true,approvalTerm:'2025-1'};P.resolve(spec,{year:2022});P.resolve(spec,{year:2022});}
 assert.equal(JSON.stringify(P.data),beforeData);
});
test('Forest and environmental materials prior electives resolve independently inside the shared school',()=>{
 const f=partial('산림환경학전공','forest'),m=ems();assert.equal(f.department,m.department);
 const forest=f.autoRule.ownCourseIdentities.find(c=>c.code==='5241.211'),material=m.autoRule.ownCourseIdentities.find(c=>c.code==='5242.309');
 assert.equal(P.linkCourse(before(forest,f),[f,m]).preMajorProgramId,f.id);
 assert.equal(P.linkCourse(before(material,m),[f,m]).preMajorProgramId,m.id);
 const wrong={...before(material,m),name:'다른 과목'};assert.equal(P.linkCourse(wrong,[f,m]).preMajorProgramId,null);
 assert.equal(f.autoRule.groups.length,0);assert.equal(f.autoRule.minimumRequiredCredits,null);
});
