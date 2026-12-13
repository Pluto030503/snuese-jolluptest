const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../web/program-rules.js');
const E=require('../web/graduation-engine.js');

function program(year=2022){
 const item=P.data.items.find(p=>p.major==='천문학전공');
 return P.hydrate({id:'astro',catalogId:item.id,major:item.major,name:item.name,college:item.college,department:item.department,type:'double',approved:true,approvalTerm:year===2026?'2027-1':'2026-1'},{year});
}
function course(code,name,department,college='자연과학대학',extra={}){
 const id='offering:'+code;
 return {id:code,code,name,credits:3,grade:'A0',term:'2024-1',category:'전공',courseType:'전공선택',provider:'other',assignments:[],assignmentMode:'automatic',offeringId:id,offeringDepartment:department,
  catalogIdentity:{code,name,department,category:'전공선택'},offerings:[{id,code,name,department,college,category:'전선'}],...extra};
}
function evaluate(p,rows,year=2022){return E.evaluate({profile:{year},programs:[p],courses:rows});}
function astroGpa(result){return result.summary.programGpas.find(p=>p.id==='astro');}

test('Astronomy recognizes exact undergraduate math and physics offerings before selection',()=>{
 const p=program(),c=course('M2173.004300','역학','물리천문학부','자연과학대학',{category:'일반선택'});
 const linked=P.linkCourse(c,[p]);
 assert.deepEqual(linked.assignments,['astro']);assert.equal(linked.preMajorProgramId,'astro');
 assert.equal(linked.provider,'other');assert.equal(linked.preMajorCourseType,'전공선택');
 const result=evaluate(p,[c]);
 assert.equal(astroGpa(result).earnedCredits,3);assert.equal(astroGpa(result).gpa,4);
 assert.ok(!result.checks.some(c=>c.id.startsWith('programRecognition:')));
 assert.equal(c.category,'일반선택');assert.deepEqual(c.assignments,[]);
});

test('Other science and engineering courses share a 15-credit cap; physics is outside that cap',()=>{
 const p=program();
 const chemistry=[['3343.205','유기화학 1'],['3343.206','유기화학 2'],['3343.207','물리화학 1'],['3343.301A','물리화학 2'],['3343.307','물리화학 3'],['3343.310','기초 생화학']].map(([code,name])=>course(code,name,'화학부'));
 const physics=course('M2173.004300','역학','물리천문학부');
 let check=evaluate(p,[...chemistry.slice(0,5),physics]).checks.find(c=>c.id==='program:astro:otherCollegeLimit');
 assert.equal(check.status,'met');assert.equal(check.current,15);assert.equal(check.target,15);
 check=evaluate(p,[...chemistry,physics]).checks.find(c=>c.id==='program:astro:otherCollegeLimit');
 assert.equal(check.status,'deficit');assert.equal(check.current,18);
 const engineering=course('4190.310','자료구조','컴퓨터공학부','공과대학');
 assert.deepEqual(P.linkCourse(engineering,[p]).assignments,['astro']);
});

test('A college label alone, edited title, or graduate/general course never grants automatic recognition',()=>{
 const p=program(),base=course('3343.205','유기화학 1','화학부');
 for(const c of [
  {...base,catalogIdentity:null},
  {...base,name:'같은 번호의 다른 과목'},
  {...base,offerings:base.offerings.map(o=>({...o,category:'전공'}))},
  {...base,offerings:base.offerings.map(o=>({...o,category:'교양'}))},
  {...base,offerings:base.offerings.map(o=>({...o,college:''}))},
 ]){
  assert.deepEqual(P.linkCourse(c,[p]).assignments,[]);
  assert.equal(astroGpa(evaluate(p,[c])).earnedCredits,0);
 }
});

test('Explicit approval of a graduate course still remains subject to the college credit cap',()=>{
 const p=program(),base=course('3343.205','유기화학 1','화학부');
 const graduate={...base,assignmentMode:'manual',assignments:['astro'],recognizedProgramIds:['astro'],offerings:base.offerings.map(o=>({...o,category:'전공'}))};
 const result=evaluate(p,[graduate]);
 assert.equal(astroGpa(result).earnedCredits,3);
 assert.equal(result.checks.find(c=>c.id==='program:astro:otherCollegeLimit').current,3);
});
test('A graduate course labelled 전선 is not undergraduate proof; validated career metadata and future export fields are used',()=>{
 const p=program(),graduate=course('701.503','한국교육사연구','교육학과','공과대학');
 assert.deepEqual(P.linkCourse(graduate,[p]).assignments,[]);
 const unknown=course('unlisted','새로운 과목','화학부');
 assert.deepEqual(P.linkCourse(unknown,[p]).assignments,[]);
 const future={...unknown,term:'2027-1',offerings:unknown.offerings.map(o=>({...o,academicCareer:'학사'}))};
 assert.deepEqual(P.linkCourse(future,[p]).assignments,['astro']);
 assert.deepEqual(P.linkCourse({...future,offerings:future.offerings.map(o=>({...o,academicCareer:'석사'}))},[p]).assignments,[]);
 const old=course('3343.205','유기화학 1','화학부');
 assert.equal(P.recognitionGroup(p,old),'college');
 assert.equal(P.recognitionGroup(p,{...old,term:'2027-1'}),null);
});

test('Astronomy own electives resolve the shared department without treating physics electives as astronomy own courses',()=>{
 const p=program(2026);
 const own=[course('3348.455','전산천문학','물리천문학부'),course('3345.321','태양계천문학 및 실험','물리천문학부')];
 assert.equal(P.linkCourse(own[0],[p]).provider,'astro');
 let check=evaluate(p,own,2026).checks.find(c=>c.id==='program:astro:ownElectiveCount');
 assert.equal(check.status,'met');assert.equal(check.current,2);
 const physics=course('M2173.004300','역학','물리천문학부');
 check=evaluate(p,[own[0],physics],2026).checks.find(c=>c.id==='program:astro:ownElectiveCount');
 assert.equal(check.status,'deficit');assert.equal(check.current,1);
});

test('F affects astronomy GPA while S earns credits; explicit allocation and opt-out stay intact',()=>{
 const p=program(),c=course('M2173.004300','역학','물리천문학부');
 const failure=astroGpa(evaluate(p,[{...c,grade:'F'}]));
 assert.equal(failure.earnedCredits,0);assert.equal(failure.gpa,0);
 const satisfactory=astroGpa(evaluate(p,[{...c,grade:'S'}]));
 assert.equal(satisfactory.earnedCredits,3);assert.equal(satisfactory.gpa,null);
 assert.deepEqual(P.linkCourse({...c,assignmentMode:'manual',assignments:['home']},[p]).assignments,['home']);
 assert.deepEqual(P.linkCourse({...c,category:'일반선택',preMajorRecognitionDisabled:true},[p]).assignments,[]);
 const other={...p,id:'other',name:'다른 전공',major:'다른 전공',department:'다른 학과'};
 assert.deepEqual(P.linkCourse(c,[p,other]).assignments,[]);
});
