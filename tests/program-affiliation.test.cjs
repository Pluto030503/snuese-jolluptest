const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const P=require('../web/program-rules.js'),E=require('../web/graduation-engine.js'),T=require('../web/transcript.js');
const term='2024-1',catalog=JSON.parse(fs.readFileSync(path.join(__dirname,'../web/data/courses/'+term+'.json'),'utf8')).items;
const source=name=>catalog.find(c=>T.norm(c.name)===T.norm(name));
const aerospace=['항공우주열역학','항공우주 고체역학 1'].map(source);assert.ok(aerospace.every(Boolean));
function program(major,id){const p=P.data.items.find(p=>p.major===major);return {id,catalogId:p.id,name:p.name,major:p.major,department:p.department,college:p.college,type:'double',approvalTerm:'2025-1',approved:true};}
const aero=program('항공우주공학과','aero'),mechanical=program('기계공학부','mechanical');
function legacy(row,index,extra={}){return {id:'course-'+index,code:row.code,name:row.name,credits:row.credits,grade:index?'B+':'A0',category:'전공',courseType:T.normalizeType(row.category),term,provider:'other',offeringDepartment:row.department,assignments:[],offerings:[{id:row.id,department:row.department,professor:row.professor,section:row.section,language:row.language}],...extra};}
const evaluate=(courses,programs=[aero])=>E.evaluate({profile:{year:2022},courses,programs});
const progress=(result,id='aero')=>result.summary.programProgress.find(p=>p.id===id);
const gpa=(result,id='aero')=>result.summary.programGpas.find(p=>p.id===id).gpa;

test('항공우주 두 과목을 먼저 등록한 뒤 다전공을 추가해도 전필 6학점과 평점에 반영한다',()=>{
 const courses=aerospace.map((r,i)=>legacy(r,i)),original=structuredClone(courses);
 assert.equal(evaluate(courses,[]).summary.earnedCredits,6);
 const result=evaluate(courses);assert.equal(progress(result).required.current,6);assert.ok(Math.abs(gpa(result)-3.65)<1e-9);
 assert.equal(result.summary.earnedCredits,6);assert.deepEqual(courses,original);
});
test('다른 두 다전공의 전공선택과 평점은 각각의 개설 전공으로 분리한다',()=>{
 const a=catalog.find(r=>r.department===aero.department&&r.category==='전선'&&r.credits===3);
 const m=catalog.find(r=>r.department===mechanical.department&&r.category==='전선'&&r.credits===3);assert.ok(a&&m);
 const courses=[legacy(a,0,{grade:'A0'}),legacy(m,1,{grade:'B0'})];const result=evaluate(courses,[aero,mechanical]);
 assert.equal(progress(result).elective.current,3);assert.equal(progress(result,'mechanical').total.current,3);
 assert.equal(gpa(result),4);assert.equal(gpa(result,'mechanical'),3);assert.equal(result.summary.earnedCredits,6);
});
test('필수·선택 구분만 알려진 전공도 입력된 취득 학점은 표시하되 미검증 목표는 만들지 않는다',()=>{
 const p={id:'manual',name:'직접 작성 전공',type:'double',approved:true,approvalTerm:'2025-1'};
 const rows=[legacy(aerospace[0],0,{provider:'manual',offeringDepartment:undefined,offerings:[],assignments:['manual'],courseType:'전공필수'}),legacy(aerospace[1],1,{provider:'manual',offeringDepartment:undefined,offerings:[],assignments:['manual'],courseType:'전공선택'})];
 const result=evaluate(rows,[p]),s=progress(result,'manual');assert.deepEqual(s.required,{current:3,target:null});assert.deepEqual(s.elective,{current:3,target:null});
});
test('기존의 잘못된 주전공 기본 배분은 복구하고 명시적으로 선택한 배분은 보존한다',()=>{
 const row=legacy(aerospace[0],0,{assignments:['home']});assert.deepEqual(P.linkCourse(row,[aero]).assignments,['aero']);
 assert.deepEqual(P.linkCourse({...row,assignmentMode:'manual'},[aero]).assignments,['home']);
 assert.deepEqual(P.linkCourse({...row,assignments:[],assignmentMode:'manual'},[aero]).assignments,[]);
});
test('같은 학과에 속한 여러 전공이나 개설학과가 혼재한 분반은 임의로 고르지 않는다',()=>{
 const programs=[{id:'a',name:'전공 가',major:'전공 가',department:'공통학부',manualEntry:true},{id:'b',name:'전공 나',major:'전공 나',department:'공통학부',manualEntry:true}];
 assert.deepEqual(P.linkCourse(legacy(aerospace[0],0,{offeringDepartment:'공통학부',offerings:[]}),programs).assignments,[]);
 const mixed=legacy(aerospace[0],0,{offerings:[{id:'one',department:aero.department},{id:'two',department:mechanical.department}]});
 assert.deepEqual(P.linkCourse(mixed,[aero,mechanical]).assignments,[]);
  const stale={...mixed,provider:'aero',assignmentMode:'automatic',assignments:['aero']};assert.deepEqual(P.linkCourse(stale,[aero,mechanical]).assignments,[]);
});
test('선이수한 일반선택·교양을 실제 수강편람의 코드·이름·학과와 대조해 전공으로 반영한다',async()=>{
 const oldFetch=global.fetch;global.fetch=async url=>({status:200,ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(__dirname,'../web',url),'utf8'))});
 try{
  const rows=aerospace.map((r,i)=>legacy(r,i,{category:i?'교양':'일반선택',courseType:i?'교양':'일반선택'})),original=structuredClone(rows);
  const refreshed=await T.refreshProgramCourses(rows,2022,[aero]);assert.deepEqual(rows,original);
  const result=evaluate(refreshed);assert.equal(progress(result).required.current,6);assert.ok(Math.abs(gpa(result)-3.65)<1e-9);
  assert.equal(result.summary.earnedCredits,6);assert.equal(result.summary.generalCredits,0);
  assert.equal(refreshed[0].courseType,'일반선택');assert.equal(refreshed[0].preMajorCourseType,'전공필수');
  const elective=catalog.find(r=>r.department===aero.department&&r.category==='전선'&&r.credits===3);
  const chosen=await T.enrichOne(legacy(elective,2,{courseType:'일반선택',category:'일반선택'}),2022,[aero]);
  assert.equal(progress(evaluate([chosen])).elective.current,3);
 }finally{global.fetch=oldFetch;}
});
test('코드가 다르거나 선발 이후 이수·교직·명시적 배분 제외인 과목은 선이수 자동 인정하지 않는다',()=>{
 const row=legacy(aerospace[0],0,{category:'일반선택',courseType:'일반선택',catalogIdentity:{code:aerospace[0].code,name:aerospace[0].name,department:aero.department,category:'전공필수'}});
 for(const extra of [{code:'000.000'},{name:'다른 과목'},{term:'2026-1'},{category:'교직'},{assignmentMode:'manual'},{preMajorRecognitionDisabled:true}]){
  const result=evaluate([{...row,...extra}]);assert.equal(progress(result).total.current,0);assert.equal(gpa(result),null);
 }
});
test('원래 S/U인 선이수 S는 학점에만, F·U·미확정은 취득 학점에서 제외하고 F는 평점에 반영한다',()=>{
 const row=legacy(aerospace[0],0,{gradingMethod:'native-su',category:'일반선택',courseType:'일반선택',catalogIdentity:{code:aerospace[0].code,name:aerospace[0].name,department:aero.department,category:'전공필수'}});
 assert.equal(progress(evaluate([{...row,grade:'S'}])).total.current,3);assert.equal(gpa(evaluate([{...row,grade:'S'}])),null);
 assert.equal(progress(evaluate([{...row,grade:'S',assignmentMode:'manual',assignments:['aero']}])).total.current,3);
 for(const extra of [{grade:'F'},{grade:'U'},{grade:'',pending:true}])assert.equal(progress(evaluate([{...row,...extra}])).total.current,0);
 assert.equal(gpa(evaluate([{...row,grade:'F'}])),0);
});
test('재업로드는 새로 복구한 자동 배분을 빈 이전 배분으로 덮어쓰지 않는다',()=>{
 const old=legacy(aerospace[0],0,{transcriptKey:'key'}),fresh={...old,provider:'aero',assignments:['aero'],assignmentMode:'automatic'};
 assert.deepEqual(T.merge([old],[fresh]).courses[0].assignments,['aero']);
 assert.deepEqual(T.merge([{...old,assignmentMode:'manual'}],[fresh]).courses[0].assignments,[]);
});

test('나의 학기에서 바꾼 교과구분과 전공 선택이 전필·전선 합계에 반영된다',()=>{
 global.EarthGraduation=E;require('../web/graduation-ui.js');
 const ui=global.GraduationUI;
 const base={id:'outside',name:'가상 수업',credits:3,grade:'A0',category:'일반선택',courseType:'일반선택',provider:'other',assignments:[]};
 const elective=ui.changeType(base,'전공선택',[]);
 assert.deepEqual(elective.assignments,['home']);
 assert.equal(evaluate([elective],[]).summary.homeElective.current,3);
 const required=ui.changeType(elective,'전공필수',[]);
 const s=evaluate([required],[]).summary;
 assert.deepEqual([s.homeRequired.current,s.homeElective.current,s.earnedCredits],[3,0,3]);
 assert.equal(evaluate([ui.changeType(required,'교양',[])],[]).summary.majorCredits,0);
 assert.match(ui.majorChoices([],['home'],'전공선택',elective),/data-major-choice value="home" checked/);
 assert.equal(ui.majorChoices([],[],'교양',base),'');
 assert.match(ui.majorChoices([],[],'일반선택'),/hidden disabled/);
 assert.match(ui.majorChoices([aero],['aero'],'전공필수'),/value="aero" checked/);
});
test('다전공 지정과목 교과구분을 바꾸면 총점과 필수 과목 목록을 유지하면서 학점만 이동한다',()=>{
 const row=legacy(aerospace[0],0,{courseType:'전공선택',assignmentMode:'manual',assignments:['aero']});
 const result=evaluate([row]),p=progress(result);
 assert.deepEqual([p.required.current,p.elective.current,p.total.current],[0,3,3]);
 assert.equal(gpa(result),4);
 const required=progress(evaluate([{...row,courseType:'전공필수'}]));
 assert.deepEqual([required.required.current,required.elective.current],[3,0]);
 assert.deepEqual(p.groups.map(g=>g.missing),required.groups.map(g=>g.missing));
 assert.equal(evaluate([{...row,assignments:[]}]).summary.programGpas.find(p=>p.id==='aero').earnedCredits,0);
});
test('mobile full-width grade controls exclude major checkboxes',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../web/mobile.css'),'utf8');
 assert.doesNotMatch(css,/\.semester-grades-table\s+input\s*[,{}][^{]*?width:\s*100%\s*!important/);
 assert.match(css,/\.major-choices input\[type=checkbox\]\{[^}]*width:16px/);
});
