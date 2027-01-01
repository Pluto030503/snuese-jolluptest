const {test}=require('node:test');
const assert=require('node:assert/strict');
const E=require('../web/graduation-engine.js');
const proof=(evidence='테스트용 학과 확인 근거')=>({status:'confirmed',evidence});
let serial=0;
function c(key,extra={}){const d=E.catalog.find(c=>c.key===key);assert.ok(d,key);const teaching=d.kind.startsWith('teaching');const major=['content','education','essay','otherMajor'].includes(d.kind);return {id:`t${++serial}`,name:d.name,ruleKey:key,credits:d.credits,grade:'A0',term:'2021-1',category:major?'전공':teaching?'교직':'교양',provider:major||teaching?'earth':'other',assignments:major?['home']:[],...extra};}
function custom(name,credits,extra={}){return {id:`t${++serial}`,name,credits,grade:'A0',term:'2021-1',category:'일반선택',provider:'other',assignments:[],...extra};}
function complete(year=2020){
 const cs=[...E.rules.majorContentKeys,...E.rules.majorEducationKeys,'scienceEssay','fieldTrip1','fieldTrip2','fieldTrip3','meteorites','earthData','earthCommunication'].map(k=>c(k));
 cs.push(custom('추가 전공선택',1,{category:'전공',provider:'earth',assignments:['home']}));
 for(const x of cs.slice(0,3))x.englishTaught=true;
 cs.find(x=>x.ruleKey==='fieldTrip2').term='2022-1';cs.find(x=>x.ruleKey==='fieldTrip3').term='2023-1';
 cs.push(...['introEducation','educationHistory','curriculum','evaluation','educationTechnology','educationPsychology','specialEducation','teachingPractice','schoolViolence','volunteer1','volunteer2','schoolPracticum'].map(k=>c(k)));
 cs.find(x=>x.ruleKey==='volunteer2').term='2021-2';cs.find(x=>x.ruleKey==='schoolPracticum').term='2022-2';
 if(year>=2024)cs.push(c('digitalEducation'));
 cs.push(...['writing1','writing2','english2','math1','math1Practice','math2','math2Practice','physics1','physicsLab1','chemistry1','chemistryLab1','biology1','biologyLab1'].map(k=>c(k)));
 cs.push(custom('프랑스어 1',3,{category:'교양',generalArea:'외국어'}));
 if(year>=2025){cs.push(c('computing'));for(const area of E.rules.newGeneralAreas.slice(0,3))cs.push(custom(`영역 과목 ${area}`,3,{category:'교양',generalArea:area}));cs.push(custom('베리타스 예시',3,{category:'교양',generalArea:'베리타스'}));}
 else{for(const area of ['언어와 문학','역사와 철학','정치와 경제','자연과 기술'])cs.push(custom(`영역 과목 ${area}`,3,{category:'교양',generalArea:area,recommendedApproval:proof()}));}
 cs.push(custom('체육 실기',year>=2025?1:2,{category:'교양',generalArea:'체육'}));
 const total=cs.reduce((n,x)=>n+x.credits,0);for(let remain=130-total;remain>0;remain-=Math.min(remain,6))cs.push(custom(`기타 이수 ${remain}`,Math.min(remain,6)));
 const confirmations=Object.fromEntries(['ge2020Conflict','englishTaughtPolicy','additionalRequirements','thesisAdvisor','thesisPresentation','thesisSubmitted','graduationApplication','certificateApplication','departmentAudit','overlapPolicyVerified'].map(k=>[k,proof()]));
 return {profile:{year,completedTwoTermsBy2020:true,newTeps:400,transcriptComplete:true,sampleData:false},courses:cs,programs:[],confirmations,events:{aptitudeTerms:['2021-1','2022-1'],firstAidTerms:['2021-2','2022-2'],genderEducationTerms:Array.from({length:year>=2021?4:2},(_,i)=>`${Math.max(year,2021)+i}-1`)},overlapPolicy:'new2026'};
}
const check=(r,id)=>r.checks.find(c=>c.id===id);
const run=x=>E.evaluate(x);
test('교육봉사와 교육봉사활동은 번호와 이수 학점에 맞게 인정한다',()=>{
 for(const title of ['교육봉사','교육봉사활동']){
  const x=complete(2022);
  x.courses=x.courses.filter(c=>!['volunteer1','volunteer2'].includes(c.ruleKey));
  const service=(name,credits)=>custom(name,credits,{category:'교직',grade:'S'});
  x.courses.push(service(title+'1',1));
  assert.deepEqual(check(run(x),'practicumRequired').missingCourses,['volunteer2']);
  x.courses.push(service(title+' 2',1));
  assert.equal(check(run(x),'practicumRequired').status,'met');
  x.courses.splice(-2,2,service(title,2));
  assert.equal(check(run(x),'practicumRequired').status,'met');
  assert.equal(check(run(x),'practicumCredits').current,4);
  x.courses.at(-1).grade='U';
  assert.equal(check(run(x),'practicumRequired').status,'deficit');
 }
});
test('2020~2026 모든 검토 학번의 완전 입력 기준 충족',()=>{for(const year of [2020,2021,2022,2023,2024,2025,2026]){const r=run(complete(year));assert.equal(r.eligible,true,JSON.stringify({year,failed:r.checks.filter(c=>c.status!=='met')},null,2));assert.equal(r.summary.totalCredits,130);assert.equal(r.summary.majorTarget,60);}});
test('공식 학번별 체크리스트 교양 39/41/44 및 교직소양 6/7 적용',()=>{for(const [year,ge,lit] of [[2020,39,6],[2021,41,6],[2022,41,6],[2023,41,6],[2024,41,7],[2025,44,7],[2026,44,7]]){const r=run(complete(year));assert.equal(check(r,'generalCredits').target,ge);assert.equal(check(r,'literacyCredits').target,lit);assert.equal(check(r,'foreignCredits').target,year<=2022?4:6);}});
test('2023-06-22 공지에 따라 모든 대상 학번에서 논술 별도 필수 해제',()=>{for(let year=2020;year<=2026;year++)assert.equal(check(run(complete(year)),'majorEssay'),undefined);});
test('환경지구과학을 학점만으로 대체하지 않음',()=>{const x=complete();x.courses=x.courses.filter(c=>c.ruleKey!=='environment');x.courses.push(custom('추가전공 대체불가',3,{category:'전공',provider:'earth',assignments:['home']}));const r=run(x);assert.equal(r.summary.majorCredits,60);assert.equal(check(r,'majorContent').status,'deficit');assert.equal(r.eligible,false);});
test('과학논리 대체가 교양 총학점을 추가하지 않음',()=>{const x=complete(2025);x.courses=x.courses.filter(c=>c.ruleKey!=='writing2');const r=run(x);assert.equal(check(r,'writing2').status,'met');assert.equal(r.summary.generalCredits,42);assert.equal(check(r,'generalCredits').status,'deficit');});
test('공식 학번별 체크리스트로 해소된 각주 충돌은 다시 요구하지 않음',()=>{const x=complete();delete x.confirmations.ge2020Conflict;assert.equal(check(run(x),'ge2020Conflict'),undefined);assert.equal(run(x).eligible,true);});
test('2022 개정 운영규정의 영어진행 권장 학점은 졸업 의무로 강제하지 않음',()=>{for(let year=2020;year<=2026;year++){const x=complete(year);delete x.confirmations.englishTaughtPolicy;for(const row of x.courses)row.englishTaught=false;assert.equal(check(run(x),'englishTaught'),undefined);assert.equal(check(run(x),'englishTaughtPolicy'),undefined);assert.equal(run(x).eligible,true);}});
test('미래 학번에 자동 외삽 금지',()=>{const x=complete();x.profile.year=2027;assert.equal(run(x).eligible,null);});
test('입력 완료 표시는 판정 조건에서 제거하고 샘플 성적은 검토로 남긴다',()=>{const x=complete();const before=run(x);delete x.profile.transcriptComplete;assert.equal(run(x).eligible,before.eligible);assert.ok(!run(x).checks.some(c=>c.id==='transcriptComplete'));x.profile.sampleData=true;assert.equal(run(x).eligible,null);});
test('재수강·동일과목 중복 합산 방지 및 최종 기록 선택',()=>{const x=complete();const first=x.courses[0];x.courses.push({...first,id:'duplicate',term:'2022-1'});let r=run(x);assert.equal(r.summary.totalCredits,127);assert.equal(r.eligible,null);first.counted=true;r=run(x);assert.equal(r.summary.totalCredits,130);assert.equal(r.eligible,true);});
test('F는 취득학점에서 제외하되 전공 평점 분모에 포함',()=>{const x=complete();for(const c of x.courses.filter(c=>c.category==='전공'))c.grade='F';const r=run(x);assert.equal(r.summary.majorCredits,0);assert.equal(check(r,'homeGpa').current,0);assert.equal(r.eligible,false);});
test('S는 교양 취득학점에는 포함, GPA에서는 제외',()=>{const x=complete();x.courses.push(custom('S 교양',3,{category:'교양',grade:'S'}));const r=run(x);assert.equal(r.summary.totalCredits,133);assert.equal(r.summary.overallGpa,4);});
test('전필·전선 S 성적은 별도 S/U 승인 없이 전공학점에 포함하고 평점에서는 제외',()=>{for(const courseType of ['전공필수','전공선택',undefined]){const x=complete();x.courses[0].grade='S';x.courses[0].courseType=courseType;const r=run(x);assert.equal(r.eligible,true);assert.equal(r.summary.majorCredits,60);assert.equal(r.summary.overallGpa,4);assert.ok(!r.checks.some(c=>c.id.startsWith('su:')));}});
test('타과 전선 승인 누락 시 자동 인정 금지',()=>{const x=complete();const c=x.courses.find(c=>c.name==='추가 전공선택');c.provider='other';assert.equal(run(x).eligible,null);c.majorApproval=proof();assert.equal(run(x).eligible,true);});
test('교직 과목은 개설 학과와 계열에 관계없이 동일하게 인정',()=>{
 for(let year=2020;year<=2026;year++){
  const input=complete(year),base=run(input);
  for(const [provider,department] of [['other','국어교육과'],['scienceEducation','물리교육과'],['unknown','']]){
   const courses=input.courses.map(row=>row.category==='교직'?{...row,provider,offeringDepartment:department}:row);
   const result=run({...input,courses});
   assert.equal(result.eligible,true);
   assert.equal(result.checks.some(item=>item.id.startsWith('provider:')||item.title?.includes('개설강좌 조건')),false);
   assert.equal(result.summary.teachingCredits,base.summary.teachingCredits);
   assert.equal(result.summary.teachingGpa,base.summary.teachingGpa);
   for(const id of ['theoryCredits','theoryCount','literacyRequired','practicumRequired'])assert.equal(check(result,id).status,'met');
  }
 }
});
test('교직실무 미이수 및 실습·봉사 동시수강은 계속 검사',()=>{
 const x=complete();
 x.courses=x.courses.filter(c=>c.ruleKey!=='teachingPractice');
 x.courses.find(c=>c.ruleKey==='schoolPracticum').term='2021-1';
 const r=run(x);
 assert.equal(check(r,'literacyRequired').status,'deficit');
 assert.equal(check(r,'practicumTerm').status,'deficit');
});
test('교직검사 및 응급처치는 비연속 2학기 필요',()=>{const x=complete();x.events.firstAidTerms=['2021-1','2021-2'];assert.equal(check(run(x),'firstAid').status,'deficit');x.events.firstAidTerms=['2021-1','2021-2','2022-1'];assert.equal(check(run(x),'firstAid').status,'met');x.events.firstAidTerms=['2021-여름','2022-1'];assert.equal(check(run(x),'firstAid').status,'unknown');});
test('성인지교육은 2020학번 2회, 2021학번 이후 4회를 적용한다',()=>{
 for(const year of [2020,2021,2024,2026]){
  const input=complete(year),r=check(run(input),'genderEducation');
  assert.equal(r.target,year===2020?2:4);assert.equal(r.status,'met');
  delete input.events.genderEducationTerms;
  assert.equal(check(run(input),'genderEducation').status,'deficit');
 }
});
test('성인지교육은 같은 해 중복, 시행 전·입학 전 기록을 횟수로 더하지 않는다',()=>{
 const x=complete(2021);x.events.genderEducationTerms=['2021-1','2021-2','2021-1','2022-1','2023-1'];
 let r=check(run(x),'genderEducation');assert.equal(r.current,3);assert.equal(r.status,'deficit');
 x.events.genderEducationTerms.push('2024-2');assert.equal(check(run(x),'genderEducation').status,'met');
 x.events.genderEducationTerms=['2020-1','2020-2','2021-summer'];assert.equal(check(run(x),'genderEducation').status,'unknown');
 const y=complete(2024);y.events.genderEducationTerms=['2021-1','2022-1','2023-1','2024-1'];assert.equal(check(run(y),'genderEducation').current,1);
});
test('명시적인 연간 횟수 예외 승인이 없으면 총 입력 개수로 충족시키지 않는다',()=>{
 const x=complete(2021);x.events.genderEducationTerms=['2021-1','2021-2','2022-1','2022-2'];
 assert.equal(check(run(x),'genderEducation').status,'deficit');
 x.confirmations.genderEducationAnnualException=proof();assert.equal(check(run(x),'genderEducation').status,'met');
});
test('수학·실험 동시수강 및 수강학기 누락 검사',()=>{const x=complete();x.courses.find(c=>c.ruleKey==='math1Practice').term='2022-1';assert.equal(check(run(x),'math1').status,'deficit');x.courses.find(c=>c.ruleKey==='math1Practice').term='';assert.equal(check(run(x),'math1').status,'unknown');});
test('입학 New TEPS 297/298/386/387/452/453/525/526 경계',()=>{for(const [score,key] of [[298,'english1'],[386,'english1'],[387,'english2'],[452,'english2'],[453,'advancedEnglish'],[525,'advancedEnglish']]){const x=complete();x.profile.newTeps=score;assert.ok(check(run(x),'englishCourse').detail.includes(E.catalog.find(c=>c.key===key).name));}const x=complete();x.profile.newTeps=297;assert.equal(check(run(x),'englishSequence').status,'deficit');x.profile.newTeps=526;assert.equal(check(run(x),'englishCourse'),undefined);});
function withProgram(type='double',approvalTerm='2026-1'){
 const x=complete();const p={id:'p1',type,name:'다른 전공',approved:true,approvalTerm,minimumCredits:type==='minor'?21:39,minimumGpa:2,requiredCourses:['다전공필수'],rulesVerified:true,ruleSource:'https://example.snu.ac.kr/verified',confirmations:{additional:proof()}};x.programs=[p];x.confirmations.multiMajorAuditRequest=proof();
 x.courses.push(custom('다전공필수',3,{category:'전공',assignments:['p1']}));for(let i=3;i<p.minimumCredits;i+=3)x.courses.push(custom(`다전공선택 ${i}`,3,{category:'전공',assignments:['p1']}));return x;
}
test('승인된 다전공만 주전공 52 적용, 관심과정 선택만으로 감축 금지',()=>{const x=withProgram('minor');assert.equal(run(x).summary.majorTarget,52);x.programs[0].approved=false;x.profile.track='복수전공';assert.equal(run(x).summary.majorTarget,60);assert.equal(run(x).eligible,null);});
test('일반 복수/부/연합/연계/설계 유형의 확장형 규정 입력 지원',()=>{for(const type of ['double','minor','combined','linked','designed']){const x=withProgram(type);assert.equal(run(x).eligible,true,type);}});
test('타 전공의 최소학점만으로 이수 완료 판정 금지',()=>{const x=withProgram();x.programs[0].rulesVerified=false;assert.equal(run(x).eligible,null);x.programs[0].minimumCredits=35;assert.equal(check(run(x),'program:p1:minimum').status,'deficit');});
test('다전공 중복은 총 취득학점에서 한 번만 집계',()=>{const x=withProgram();const before=run(x).summary.totalCredits;const c=x.courses[0];c.assignments=['home','p1'];c.overlapApproval=proof();const r=run(x);assert.equal(r.summary.totalCredits,before);assert.equal(r.eligible,true);});
test('2026 중복 4과목, 부전공 중복, 종전 규정 적용대상 오류 차단',()=>{const x=withProgram();for(const c of x.courses.slice(0,4)){c.assignments=['home','p1'];c.overlapApproval=proof();}assert.equal(check(run(x),'overlapCount').status,'deficit');x.programs[0].type='minor';assert.ok(run(x).checks.some(c=>c.id.startsWith('overlapType:')&&c.status==='deficit'));x.programs[0].type='double';x.overlapPolicy='legacy';assert.equal(check(run(x),'legacyEligibility:p1').status,'deficit');});
test('학생설계전공 2022 이전 승인자는 39를 무조건 적용하지 않음',()=>{const x=withProgram('designed','2021-2');delete x.programs[0].minimumCredits;assert.equal(check(run(x),'program:p1:historical').status,'unknown');});
test('공통과학은 일반 연합전공 39학점으로 통과시키지 않음',()=>{const x=withProgram('combined');x.programs[0].name='공통과학 연합전공';const r=run(x);assert.equal(check(r,'program:p1:credits').target,50);assert.equal(check(r,'program:p1:credits').status,'deficit');assert.equal(r.eligible,null);assert.ok(check(r,'program:p1:basic:physics'));});
test('컴퓨팅 영역명을 실제 과목 2개로 세지 않음',()=>{const x=complete(2025);x.courses=x.courses.filter(c=>!['math2','math2Practice','computing'].includes(c.ruleKey));x.courses.push(c('computingFoundation'),c('computingCore'));assert.equal(check(run(x),'scienceChoices').status,'deficit');});
test('악성·불완전 입력은 예외 없이 확인 필요',()=>{assert.doesNotThrow(()=>run({profile:{year:2020},courses:[null,{}, {name:'x',grade:'A+',credits:999}],programs:[]}));assert.equal(run({profile:{year:2020},courses:[{}]}).eligible,null);});
module.exports={complete,proof,c,custom};
test('여름·겨울학기의 수학 이론과 연습도 동시수강을 확인한다',()=>{for(const term of ['2024-summer','2024-winter']){const x=complete();for(const c of x.courses.filter(c=>['math1','math1Practice'].includes(c.ruleKey)))c.term=term;assert.equal(check(run(x),'math1').status,'met');}});
test('계절학기를 교직검사 정규학기나 다전공 선발학기로 잘못 인정하지 않는다',()=>{const x=withProgram();x.programs[0].approvalTerm='2024-summer';x.events.aptitudeTerms=['2021-summer','2022-winter'];assert.equal(run(x).summary.majorTarget,60);assert.equal(check(run(x),'aptitude').status,'unknown');});
test('관련 없는 과목을 필수과목 키만 지정해 통과시킬 수 없음',()=>{const x=complete();const v=x.courses.find(c=>c.ruleKey==='environment');v.name='이름이 다른 별개 과목';let r=run(x);assert.equal(check(r,'majorContent').status,'deficit');assert.equal(r.eligible,null);v.equivalenceApproval=proof();r=run(x);assert.equal(check(r,'majorContent').status,'met');});
test('기록 ID 중복 및 실제 승인일 없는 다전공 감축 차단',()=>{const x=withProgram();x.programs[0].approvalTerm='';assert.equal(run(x).summary.majorTarget,60);x.courses.push({...x.courses[0]});assert.equal(run(x).eligible,null);});
test('통합과학 2017 이후 기준은 50학점·전공평점2.0·기본21·타분야29를 적용',()=>{
 const x=complete();const p={id:'cs',name:'공통과학',type:'commonScience',approved:true,approvalTerm:'2025-1',confirmations:{interpretation:proof(),essay:proof(),gpaScope:proof()}};x.programs=[p];
 for(const row of x.courses.slice(0,5)){row.assignments.push('cs');row.overlapApproval=proof();}
 const keys=[...E.rules.commonScience.requiredKeys.filter(k=>!['solid1','atmosphere1','scienceEssay'].includes(k)),'717.226A','718.201','719.240'];
 const rows=keys.map(k=>c(k,{category:'전공',provider:'other',assignments:['cs']}));
 const fields={scienceEducation:'education',generalPhysics2:'physics','717.226A':'physics',generalChemistry2:'chemistry','718.201':'chemistry',generalBiology2:'biology','719.240':'biology'};
 for(const row of rows)if(fields[row.ruleKey]){row.basicFields=[fields[row.ruleKey]];row.basicMappingApproval=proof();}
 x.courses.push(...rows,custom('공통과학 추가 인정 2학점',2,{category:'전공',assignments:['cs']}));
 const result=run(x);
 assert.equal(check(result,'program:cs:credits').target,50);
 assert.equal(check(result,'program:cs:gpa').target,2);
 assert.equal(check(result,'program:cs:overlap').status,'met');
 assert.equal(check(result,'program:cs:basicCredits').target,21);
 assert.equal(check(result,'program:cs:otherFields').target,29);
 assert.equal(check(result,'program:cs:history'),undefined);
 assert.equal(check(result,'program:cs:gpaScope'),undefined);
 assert.equal(check(result,'program:cs:required').status,'deficit');
 assert.ok(check(result,'program:cs:required').missingCourses.includes('scienceEssay'));
});
test('JSON 가져오기에서 화면을 깨뜨리는 배열·프로필 형식을 차단',()=>{
 globalThis.EarthGraduation=E;(require('../web/academic-calendar.js'),require('../web/graduation-ui.js'));const validate=globalThis.GraduationUI.validateImport;
 const x=complete();assert.equal(validate(x),x);x.courses[0].assignments={};assert.throws(()=>validate(x));
 x.courses[0].assignments=['home'];x.profile.name={};assert.throws(()=>validate(x));
});
test('판정 및 백업 조회 후에도 입력 이벤트가 같은 설정 객체를 갱신',()=>{
 const ui=globalThis.GraduationUI;const state={profile:{year:2020},grades:[],audit:ui.defaultAudit(),isSampleData:true};
 const before=state.audit;ui.payload(state);ui.result(state);assert.equal(state.audit,before);
 before.programs=[{id:'p',name:'부전공',type:'minor',approved:true,approvalTerm:'2025-1'}];
 assert.equal(ui.result(state).summary.majorTarget,52);
});
