const {test}=require('node:test');
const assert=require('node:assert/strict');
const E=require('../web/graduation-engine.js');
const P=require('../web/program-rules.js');
const T=require('../web/transcript.js');
const proof={status:'confirmed',evidence:'학과 승인 기록'};
function program(major,type='double',year=2022){const item=P.data.items.find(p=>p.major===major);assert.ok(item,major);return P.hydrate({id:'p',catalogId:item.id,college:item.college,department:item.department,major:item.major,name:item.name,type,approved:true,approvalTerm:'2026-1'}, {year});}
function row(id,extra={}){return {id,name:id,credits:3,grade:'A0',category:'전공',provider:'p',term:'2024-1',assignments:['p'],courseType:'전공선택',...extra};}
function check(result,id){return result.checks.find(c=>c.id===id);}

test('Aesthetics requires three of four core courses and keeps thesis credits elective',()=>{
 const p=program('미학과'),core=p.autoRule.groups[0].courses;
 const rows=core.slice(0,3).map((c,i)=>row('a'+i,{...c,courseType:'전공필수'}));
 rows.push(row('thesis',{name:'미학졸업논문지도',code:'115.444',credits:2}));
 const progress=P.progress(p,rows);
 assert.deepEqual(progress.required,{current:9,target:9});
 assert.deepEqual(progress.elective,{current:2,target:30});
 assert.equal(progress.groups[0].missing.length,0);
 assert.equal(progress.groups[1].missing.length,0);
 assert.ok(P.progress(p,rows.filter(c=>c.id!=='a2')).groups[0].missing.length);
});

test('Aesthetics external limits and own-course minima differ for double and minor',()=>{
 const double=program('미학과'),minor=program('미학과','minor');
 const rows=Array.from({length:4},(_,i)=>row('external'+i,{provider:'other'}));
 const checks=P.checks(double,rows,rows);
 assert.equal(checks.find(c=>c.id==='program:p:externalLimit').status,'met');
 assert.equal(checks.find(c=>c.id==='program:p:ownElectiveCredits').status,'deficit');
 const minorChecks=P.checks(minor,rows,rows);
 assert.equal(minorChecks.find(c=>c.id==='program:p:externalLimit').status,'deficit');
 assert.equal(minorChecks.find(c=>c.id==='program:p:ownCredits').target,12);
 assert.equal(minor.autoRule.minimumRequiredCredits,0);
 assert.equal(minor.autoRule.minimumElectiveCredits,21);
 assert.equal(minor.autoRule.milestones?.length||0,0);
});

test('German required subjects follow entry cohort rather than year of selection',()=>{
 const a=program('독어독문학과','minor',2025).autoRule,b=program('독어독문학과','minor',2026).autoRule;
 assert.ok(a.groups[0].courses.some(c=>c.name==='독문번역연습 1'));
 assert.ok(!b.groups[0].courses.some(c=>c.name==='독문번역연습 1'));
 assert.ok(b.groups[0].courses.some(c=>c.name==='독문학이란 무엇인가'));
});
test('English minor explicitly has zero required credits and 21 elective credits',()=>{
 const p=program('영어영문학과','minor'),progress=P.progress(p,[row('선택')]);
 assert.equal(progress.classified,true);assert.deepEqual(progress.required,{current:0,target:0});assert.deepEqual(progress.elective,{current:3,target:21});
 assert.ok(!P.reviewDetails(p).some(s=>s.includes('필수 과목 목록')));
});
test('Psychology minor prerequisite is checked outside its 21 major credits',()=>{
 const p=program('심리학과','minor'),rows=Array.from({length:7},(_,i)=>row('심리선택'+i));
 let checks=P.checks(p,rows,rows,{allPassed:rows});
 assert.equal(checks.find(c=>c.id==='program:p:credits').current,21);
 assert.equal(checks.find(c=>c.id==='program:p:supplement:intro').status,'deficit');
 const intro=row('intro',{name:'심리학개론',code:'E11.146',category:'교양',provider:'other',assignments:[]});
 checks=P.checks(p,rows,rows,{allPassed:[...rows,intro]});
 assert.equal(checks.find(c=>c.id==='program:p:supplement:intro').status,'met');
 assert.equal(checks.find(c=>c.id==='program:p:credits').current,21);
});
test('Humanities foreign lectures include other departments and general education',()=>{
 const p=program('국어국문학과'),rows=[row('전공')];
 const all=[...rows,row('영어',{category:'교양',englishTaught:true}),row('독일어',{category:'일반선택',lectureLanguage:'독일어'}),row('프랑스어',{category:'교양',lectureLanguage:'프랑스어'})];
 assert.equal(P.checks(p,rows,rows,{allPassed:all}).find(c=>c.id==='program:p:foreignLanguage').status,'met');
 all[1].studyAbroad=true;
 assert.equal(P.checks(p,rows,rows,{allPassed:all}).find(c=>c.id==='program:p:foreignLanguage').current,2);
});
test('Linguistics cross-department credit caps differ between double and minor',()=>{
 const rows=[row('타과1',{provider:'other'}),row('타과2',{provider:'other'})];
 assert.equal(P.checks(program('언어학과'),rows,rows).find(c=>c.id==='program:p:externalLimit').status,'met');
 assert.equal(P.checks(program('언어학과','minor'),rows,rows).find(c=>c.id==='program:p:externalLimit').status,'deficit');
});
test('Physics 2024 and 2025 require 25 and 15 credits; minor remains 12',()=>{
 for(const [year,type,target] of [[2024,'double',25],[2025,'double',15],[2026,'double',15],[2020,'minor',12],[2026,'minor',12]])assert.equal(program('물리학전공',type,year).autoRule.minimumRequiredCredits,target);
});
test('A coded required catalog identity can resolve a shared school; a name alone cannot',()=>{
 const p=program('물리학전공','double',2025),identity={name:'역학',code:'M2173.004300',department:'물리천문학부',category:'전공필수'};
 const c=row('physics',{...identity,offeringDepartment:identity.department,catalogIdentity:identity,provider:'unknown',assignments:[],assignmentMode:'automatic'});
 assert.deepEqual(P.linkCourse(c,[p]).assignments,['p']);
 assert.deepEqual(P.linkCourse({...c,catalogIdentity:null},[p]).assignments,[]);
 const general={...c,term:'2024-1',category:'일반선택'};
 assert.equal(P.linkCourse(general,[p]).preMajorProgramId,'p');
 assert.equal(P.linkCourse({...general,code:'different'},[p]).preMajorProgramId,null);
});
test('2020 gender training distinguishes two completed terms and missing history',()=>{
 const events={genderEducationTerms:['2021-1','2022-1']};
 assert.equal(check(E.evaluate({profile:{year:2020,completedTwoTermsBy2020:true},events}),'genderEducation').target,2);
 assert.equal(check(E.evaluate({profile:{year:2020,completedTwoTermsBy2020:false},events}),'genderEducation').target,4);
 assert.equal(check(E.evaluate({profile:{year:2020},events}),'genderEducationLegacy').status,'unknown');
});
test('Reviewed Earth electives require both code and title, without changing stored approvals',()=>{
 const spec=E.rules.recognizedEarthElectives.find(c=>c.code==='300.203A');
 const c=row('earth-external',{name:spec.name,code:spec.code,assignments:['home'],provider:'other'});
 assert.equal(E.evaluate({profile:{year:2022},courses:[c]}).summary.majorCredits,3);
 assert.equal(E.evaluate({profile:{year:2022},courses:[{...c,name:'동일 번호의 다른 과목'}]}).summary.majorCredits,0);
 assert.equal(c.majorApproval,undefined);
});
test('Earth overlap never permits combined degrees and enforces 9-credit own limit',()=>{
 const p={id:'p',name:'시험 전공',type:'combined',approved:true,approvalTerm:'2026-1'};
 const rows=Array.from({length:3},(_,i)=>row('공유'+i,{credits:4,provider:'earth',assignments:['home','p'],overlapApproval:proof}));
 let result=E.evaluate({profile:{year:2022},programs:[p],courses:rows,overlapPolicy:'new2026'});
 assert.ok(result.checks.some(c=>c.id.startsWith('overlapType:')&&c.status==='deficit'));
 p.type='double';result=E.evaluate({profile:{year:2022},programs:[p],courses:rows,overlapPolicy:'new2026'});
 assert.equal(check(result,'overlapCount').status,'met');assert.equal(check(result,'departmentOverlap:p:own').status,'deficit');
});
test('Psychology external S credit exception overrides the general S/U permission',()=>{
 const p=program('심리학과');const c=row('타과S',{provider:'other',grade:'S',term:'2022-1',recognizedProgramIds:['p']});
 const result=E.evaluate({profile:{year:2022},programs:[p],courses:[c]});
 assert.equal(result.summary.programGpas.find(r=>r.id==='p').earnedCredits,0);
 assert.equal(check(result,'programExternalSu:타과S:p').status,'deficit');
});
test('Selected lecture language survives enrichment for non-English foreign courses',()=>{
 const c=T.applyOffering({offerings:[{id:'de',language:'독일어',department:'독어독문학과'}]},'de');
 assert.equal(c.lectureLanguage,'독일어');assert.equal(c.englishTaught,null);
});
test('Astronomy 2026 changes the required subject set without rewriting earlier cohorts',()=>{
 const older=program('천문학전공','minor',2025).autoRule,newer=program('천문학전공','minor',2026).autoRule;
 assert.ok(older.groups[0].courses.some(c=>c.name==='천체물리학개론 1'));
 assert.ok(!newer.groups[0].courses.some(c=>c.name==='천체물리학개론 1'));
 assert.ok(newer.groups[0].courses.some(c=>c.name==='항성과 항성계'));
 assert.equal(program('천문학전공','double',2026).autoRule.minimumOwnElectiveCourses,2);
});
test('History education uses selection year and keeps mandatory electives in the elective bucket',()=>{
 const p=program('역사교육과','double',2020);p.approvalTerm='2022-2';
 const a=P.hydrate(p,{year:2020});p.approvalTerm='2023-1';const b=P.hydrate(p,{year:2020});
 assert.notEqual(a.autoRule.variantId,b.autoRule.variantId);assert.equal(b.autoRule.minimumCredits,53);
 assert.ok(a.autoRule.groups[0].courses.some(c=>c.code==='M1858.000300'));assert.ok(b.autoRule.groups[0].courses.some(c=>c.code==='M1858.001200'));
 const selected=row('materials',{code:'712.401',name:'세계사교재연구 및 지도법'}),progress=P.progress(b,[selected]);
 assert.equal(progress.required.current,0);assert.equal(progress.elective.current,3);
 assert.equal(program('역사교육과','minor').autoRule.minimumCredits,36);
});
function ppe(type,term){const item=P.data.items.find(p=>p.major==='정치-경제-철학'&&p.college===(type==='linked'?'연계전공':'연합전공'));return P.hydrate({...item,id:'ppe',catalogId:item.id,type,approved:true,approvalTerm:term},{year:2020});}
test('PPE allows the one required course to contribute to its politics area exactly once in total credits',()=>{
 const p=ppe('combined','2025-1'),rows=[row('intro',{name:'정치학원론',code:'200.103'}),row('political',{name:'국제정치학개론',code:'200.104'})];
 const progress=P.progress(p,rows);
 assert.equal(progress.groups.find(g=>g.id==='politics').missing.length,0);
 assert.equal(progress.required.current,3);assert.equal(progress.elective.current,3);assert.equal(progress.total.current,6);
});
test('Old PPE linked degree remains valid for earlier selections but rejects new 2024-2 selections',()=>{
 assert.equal(ppe('linked','2024-1').autoRule.variantId,'ppe-linked-through-2024-1');
 assert.equal(ppe('linked','2024-2').autoRule.eligibleForApproval,false);
});
test('PPE preselection cap orders summer and winter correctly',()=>{
 const p=ppe('linked','2024-2');p.autoRule={...ppe('linked','2024-1').autoRule,eligibleForApproval:true,status:'resolved'};
 const rows=Array.from({length:4},(_,i)=>row('pre'+i,{term:'2024-summer'}));
 assert.equal(P.checks(p,rows,rows).find(c=>c.id==='program:ppe:preApprovalCredits').status,'deficit');
});
test('STS applies selection-year boundaries and exposes only permitted choices for prior selections',()=>{
 const p=program('과학기술학','linked',2020);p.approvalTerm='2024-2';
 let r=P.resolve(p,{year:2020});assert.equal(r.variantId,'sts-2024');
 assert.deepEqual(r.regulationOptions.map(o=>o.value),['sts-2025','sts-2026']);
 r=P.resolve({...p,regulationChoice:'sts-2026'},{year:2020});assert.equal(r.variantId,'sts-adopt-2026');
 p.approvalTerm='2026-1';r=P.resolve({...p,regulationChoice:'sts-2024'},{year:2020});assert.notEqual(r.status,'resolved');
});
test('Coded cross-department preselection can be recognized only with an exact catalog identity',()=>{
 const p=ppe('combined','2025-1'),identity={code:'200.103',name:'정치학원론',department:'정치외교학부',category:'전공필수'};
 const c=row('political',{...identity,category:'일반선택',term:'2022-1',assignments:[],assignmentMode:'automatic',offeringDepartment:identity.department,catalogIdentity:identity});
 const linked=P.linkCourse(c,[p]);assert.equal(linked.preMajorProgramId,'ppe');assert.equal(linked.preMajorCourseType,'전공필수');assert.deepEqual(linked.assignments,['ppe']);
 assert.deepEqual(P.linkCourse({...c,catalogIdentity:{...identity,code:'different'}},[p]).assignments,[]);
 const manual=P.linkCourse({...c,assignmentMode:'manual',assignments:[]},[p]);assert.deepEqual(manual.assignments,[]);
});
test('Integrated science never fills its 50 major credits or GPA with generic teaching and foundation courses',()=>{
 const p={id:'cs',name:'통합과학',type:'commonScience',approved:true,approvalTerm:'2025-1'},names=['교육학개론','물리학 1','지구과학교육론'];
 const courses=names.map((name,i)=>row('invalid'+i,{name,provider:'earth',category:i===0?'교직':'전공',assignments:['cs']}));
 const result=E.evaluate({profile:{year:2022},programs:[p],courses});
 assert.equal(result.summary.programGpas.find(p=>p.id==='cs').earnedCredits,0);
 assert.equal(result.summary.programGpas.find(p=>p.id==='cs').gpa,null);
});
test('General education cannot be counted in the home major by changing only its assignment',()=>{
 const c=row('general',{provider:'earth',category:'교양',assignments:['home']});
 const result=E.evaluate({profile:{year:2022},courses:[c]});
 assert.equal(result.summary.majorCredits,0);assert.equal(result.summary.generalCredits,3);
 assert.equal(check(result,'homeCategory:general').status,'unknown');
});
test('Foundation English is excluded from foreign-language minima but still checks the required sequence',()=>{
 const courses=[row('foundation',{name:'기초영어',credits:2,category:'교양',provider:'other',assignments:[],term:'2020-1'}),row('english1',{name:'대학영어 1',category:'교양',provider:'other',assignments:[],term:'2020-2'})];
 const result=E.evaluate({profile:{year:2020,newTeps:297},courses});
 assert.equal(check(result,'foreignCount').current,1);assert.equal(check(result,'foreignCredits').current,3);
 assert.equal(check(result,'englishSequence').status,'met');assert.equal(result.summary.generalCredits,5);
});
test('Environment Earth Science remains mandatory and does not satisfy the separate general elective target',()=>{
 const c=row('env',{name:'환경지구과학',provider:'earth',assignments:['home']});
 const result=E.evaluate({profile:{year:2022},courses:[c]});
 assert.deepEqual(result.summary.homeRequired,{current:0,target:42});assert.deepEqual(result.summary.homeElective,{current:0,target:13});
 const empty=E.evaluate({profile:{year:2022}});assert.ok(check(empty,'majorContent').missingCourses.includes('environment'));
});
test('2025 computing choices deduplicate the same area but allow different reviewed areas',()=>{
 const first=row('computing1',{category:'교양',generalArea:'컴퓨팅 기초',areaApproval:proof,assignments:[]}),second=row('computing2',{category:'교양',generalArea:'컴퓨팅 기초',areaApproval:proof,assignments:[]});
 let result=E.evaluate({profile:{year:2025},courses:[first,second]});assert.equal(check(result,'scienceChoices').status,'deficit');
 second.generalArea='컴퓨팅 핵심';result=E.evaluate({profile:{year:2025},courses:[first,second]});assert.equal(check(result,'scienceChoices').status,'met');
});
test('A partial information-culture model retains explicit required classifications',()=>{
 const p=program('정보문화학','combined'),courses=[row('required',{courseType:'전공필수'}),row('practice',{name:'창의연구실습',courseType:'전공선택'})];
 const progress=P.progress(p,courses);assert.equal(progress.required.current,3);assert.equal(progress.elective.current,3);
 assert.ok(P.reviewDetails(p).some(s=>s.includes('필수 과목 목록')));
});
test('Food and clothing minors use 24 credits and exclude the college freshman seminar',()=>{
 for(const name of ['식품영양학과','의류학과']){
  const p=program(name,'minor'),c=row('seminar',{name:'생활과학신입생세미나',credits:1});
  assert.equal(p.autoRule.minimumCredits,24);
  assert.ok(E.evaluate({profile:{year:2022},programs:[p],courses:[c]}).checks.some(c=>c.id.startsWith('programForbidden:')));
 }
});
test('STS excludes overseas credits even if the user confirms a general recognition checkbox',()=>{
 const p=program('과학기술학','linked'),c=row('overseas',{studyAbroad:true,recognizedProgramIds:['p']});
 const result=E.evaluate({profile:{year:2022},programs:[p],courses:[c]});
 assert.equal(result.summary.programGpas.find(p=>p.id==='p').earnedCredits,0);assert.equal(check(result,'programExchange:overseas:p').status,'deficit');
});
test('C-minus second foreign-language completion can be checked from passed general courses',()=>{
 const p=program('국어국문학과'),c=row('foreign',{name:'초급프랑스어 1',category:'교양',generalArea:'외국어',grade:'C-',assignments:[]});
 assert.equal(P.checks(p,[],[],{allPassed:[c]}).find(c=>c.id==='program:p:milestone:second-language').status,'met');
 c.grade='D+';assert.equal(P.checks(p,[],[],{allPassed:[c]}).find(c=>c.id==='program:p:milestone:second-language').status,'unknown');
});
