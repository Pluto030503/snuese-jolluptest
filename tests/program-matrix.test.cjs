const {test}=require('node:test'),assert=require('node:assert/strict');
const P=require('../web/program-rules.js'),E=require('../web/graduation-engine.js');
function types(item){return item.major==='공통과학'?['commonScience']:item.college==='연합전공'?['combined']:item.college==='연계전공'?['linked']:['double','minor'];}
function program(item,type,year){return {...item,id:'p',catalogId:item.id,type,approved:true,approvalTerm:(year+1)+'-1',curriculumYear:Math.max(year,...(item.standardYears||[]))};}
function row(p,grade='A0'){const spec=p.type==='commonScience'?E.catalog.find(c=>c.code===({A0:'717.224A',S:'717.226A',F:'718.208',U:'718.309','':'717.319A'})[grade]):p.autoRule?.strictListedCourseRecognition?p.autoRule.recognitionCourses.filter(c=>!c.credits||c.credits===3)[['A0','S','F','U',''].indexOf(grade)]:null;return {id:'row-'+grade,name:spec?.name||'회귀 검사 전공과목 '+grade,code:spec?.code||'999.'+({A0:'001',S:'002',F:'003',U:'004','':'005'})[grade],credits:3,grade,pending:grade==='',term:p.approvalTerm,provider:p.id,category:'전공',courseType:'전공선택',assignments:[p.id],assignmentMode:'manual'};}
test('all 148 entries, 2020–2026 cohorts and every valid program type keep independent earned credits and GPA',()=>{
 let checked=0;
 for(const item of P.data.items)for(let year=2020;year<=2026;year++)for(const type of types(item)){
  const p=program(item,type,year),rule=P.resolve(p,{year});if(rule.eligibleForApproval===false)continue;
  const courses=['A0','S','F','U',''].map(g=>row({...p,autoRule:rule},g)),original=structuredClone(courses);
  const result=E.evaluate({profile:{year},programs:[p],courses}),progress=result.summary.programProgress.find(s=>s.id==='p');
  assert.equal(progress.total.current,6,item.major+' '+year+' '+type);
  assert.equal(result.summary.programGpas.find(s=>s.id==='p').gpa,2,item.major);
  assert.equal(result.summary.earnedCredits,6);assert.deepEqual(courses,original);checked++;
 }
 assert.ok(checked>1000);
});
test('every available program can recognize exact own-major preselection identities without changing original categories',()=>{
 let checked=0;
 for(const item of P.data.items)for(const type of types(item)){
  const p=P.hydrate(program(item,type,2022),{year:2022});if(p.autoRule?.eligibleForApproval===false||type==='commonScience')continue;
  const spec=p.autoRule?.strictListedCourseRecognition?row(p):{code:'999.001',name:'선이수 회귀 과목'};
  const c={...row(p),term:'2022-2',code:spec.code,name:spec.name,provider:'other',category:'일반선택',courseType:'일반선택',assignments:[],assignmentMode:'automatic',offeringDepartment:item.major,catalogIdentity:{code:spec.code,name:spec.name,department:item.major,category:'전공필수'}};
  const linked=P.linkCourse(c,[p]);assert.equal(linked.preMajorProgramId,p.id,item.major);assert.equal(c.category,'일반선택');
  const result=E.evaluate({profile:{year:2022},programs:[p],courses:[c]});assert.equal(result.summary.programProgress[0].total.current,3,item.major);assert.equal(result.summary.earnedCredits,3);checked++;
 }
 assert.ok(checked>100);
});
test('all shared schools require actual sub-major identity even with only one selected program',()=>{
 let checked=0;
 for(const item of P.data.items){
  const distinct=new Set(P.data.items.filter(other=>P.norm(other.department)===P.norm(item.department)).map(i=>P.norm(i.major)));
  if(distinct.size<2||P.norm(item.department)===P.norm(item.major))continue;
  const p=program(item,types(item)[0],2022);assert.equal(P.departmentOwners(item.department,[p]).length,0,item.major);
  assert.equal(P.departmentOwners(item.major,[p])[0]?.id,'p',item.major);checked++;
 }
 assert.ok(checked>40);
});
