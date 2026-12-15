const {test}=require('node:test');
const assert=require('node:assert/strict');
globalThis.EarthGraduation=require('../web/graduation-engine.js');
require('../web/academic-calendar.js');
require('../web/graduation-ui.js');
const UI=globalThis.GraduationUI,E=globalThis.EarthGraduation;

test('졸업 예정 외 연도 목록은 입학연도부터 한국 시간 현재 연도 다음 해까지다',()=>{
 const now=new Date('2026-12-10T12:00:00+09:00');
 assert.deepEqual(UI.yearOptions(2024,now).map(([year])=>year),['2024','2025','2026','2027']);
 assert.deepEqual(UI.approvalYears(2024,now),UI.yearOptions(2024,now));
 assert.equal(UI.validateApprovalTerm('2027-2',2024,now),'2027-2');
 assert.equal(UI.validateApprovalTerm('2024-2',2024,now),'2024-2');
 assert.throws(()=>UI.validateApprovalTerm('2023-2',2024,now));
 assert.throws(()=>UI.validateApprovalTerm('2028-1',2024,now));
 assert.throws(()=>UI.validateApprovalTerm('2026-summer',2024,now));
 assert.deepEqual(UI.yearOptions(2028,now),[]);
 assert.equal(UI.yearOptions(2024,new Date('2026-12-31T15:00:00Z')).at(-1)[0],'2028');
 assert.equal(UI.yearOptions(2024,new Date('2027-01-10T00:00:00+09:00')).at(-1)[0],'2028');
});

test('성인지교육 입력 횟수가 학번에 따라 달라지고 기존 이벤트 백업도 호환된다',()=>{
 assert.equal(UI.eventDefinitions({profile:{year:2020}}).find(e=>e.key==='genderEducationTerms').count,2);
 assert.equal(UI.eventDefinitions({profile:{year:2021}}).find(e=>e.key==='genderEducationTerms').count,4);
 assert.deepEqual(UI.defaultAudit().events.genderEducationTerms,[]);
 const html=UI.profile({profile:{year:2024},audit:UI.defaultAudit(),grades:[]},{heading:s=>s});
 assert.doesNotMatch(html,/이수한 학기를 골라 주세요/);
 assert.match(html,/성인지교육 4차/);
 const admission=html.match(/<select name="year"[^>]*>[\s\S]*?<\/select>/)[0];
 assert.match(admission,/option value="2022"/); // Admission year itself must remain correctable.
 assert.doesNotMatch(html.replace(admission,''),/option value="2023"/);
 const graduation=html.match(/<select name="graduationYear"[^>]*>([\s\S]*?)<\/select>/)[1];
 assert.match(graduation,/option value="2044"/);
 assert.doesNotMatch(graduation,/option value="2045"/);
 assert.doesNotMatch(html.replace(/<select name="graduationYear"[^>]*>[\s\S]*?<\/select>/,''),/option value="2032"/);
});

test('기존 학기 기록과 계절학기를 연도·학기 선택으로 그대로 옮긴다',()=>{
 for(const [saved,year,semester] of [['2026학년도 2학기','2026','2'],['2027학년도 1학기','2027','1'],['2024-summer','2024','summer'],['2025학년도 겨울학기','2025','winter']]){
  assert.deepEqual(UI.splitTerm(saved),{year,semester});assert.deepEqual(UI.splitTerm(UI.joinTerm(year,semester)),{year,semester});assert.deepEqual(UI.splitTerm(UI.joinTerm(year,semester,true)),{year,semester});
 }
 assert.deepEqual(UI.splitTerm('아직 정하지 않았어요'),{year:'',semester:''});
 assert.equal(UI.joinTerm('2026',''),'');
});
test('성적 수정으로 숨긴 확인 기록이나 전공 규정이 사라지지 않는다',()=>{
 const proof={status:'confirmed',evidence:'기존 기록'};
 const old={id:'c',name:'환경지구과학',ruleKey:'environment',grade:'B0',term:'2024-2',majorApproval:proof,basicFields:['earth']};
 const next=UI.updateCourse(old,{grade:'A0',term:'2024-2'});assert.deepEqual(next.majorApproval,proof);assert.deepEqual(next.basicFields,['earth']);assert.equal(old.grade,'B0');
 const p={id:'p',name:'경제학',type:'double',minimumCredits:39,rulesVerified:true,requiredCourses:['거시경제학'],confirmations:{additional:proof}};
 const changed=UI.updateProgram(p,{approvalTerm:'2025-1'});assert.equal(changed.rulesVerified,false);assert.deepEqual(changed.confirmations,p.confirmations);assert.deepEqual(changed.previousRuleDraft.requiredCourses,p.requiredCourses);assert.equal(changed.requiredCourses,undefined);
 assert.equal(UI.updateProgram(p,{name:'다른 전공'}).rulesVerified,false);
});
test('다른 과목으로 바꾸면 이전 과목의 승인으로 필수를 충족시키지 않는다',()=>{
 const old={id:'c',name:'환경지구과학',ruleKey:'environment',majorApproval:{status:'confirmed',evidence:'기존 과목 승인'}};
 assert.equal(UI.updateCourse(old,{name:'다른 과목',ruleKey:undefined}).majorApproval,undefined);
});
test('계절학기 순서를 구분해도 정규학기의 비연속 조건은 유지한다',()=>{
 assert.ok(E.termIndex('2024-1')<E.termIndex('2024-summer'));
 assert.ok(E.termIndex('2024-summer')<E.termIndex('2024-2'));
 assert.ok(E.termIndex('2024-2')<E.termIndex('2024-winter'));
 assert.ok(E.termIndex('2024-winter')<E.termIndex('2025-1'));
 assert.equal(E.termIndex('2024-2')-E.termIndex('2024-1'),1);
 assert.equal(E.termIndex('2025-1')-E.termIndex('2024-1'),2);
 assert.equal(E.termIndex('2024-여름'),null);
});


test('입학연도 미입력 계정도 학기 연도를 고를 수 있고 입학연도를 임의 저장하지 않는다',()=>{
 const now=new Date('2026-12-15T12:00:00+09:00');
 for(const value of [null,undefined,'',0]){const years=UI.yearOptions(value,now);assert.equal(years[0][0],'2020');assert.equal(years.at(-1)[0],'2027');}
 const state={profile:{year:null},audit:UI.defaultAudit(),grades:[]};
 const html=UI.profile(state,{heading:s=>s});assert.match(html,/입학연도 선택/);assert.equal(state.profile.year,null);
});
