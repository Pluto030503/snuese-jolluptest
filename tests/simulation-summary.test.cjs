const {test}=require('node:test');
const assert=require('node:assert/strict');
const E=require('../web/graduation-engine.js');
const course=(id,credits,grade,assignments=[])=>({id,name:'과목 '+id,credits,grade,category:assignments.length?'전공':'교양',provider:'earth',assignments});
test('4.3 만점 가중평균은 F를 포함하고 S/U와 제외한 재수강 기록은 빼며 총학점은 중복 합산하지 않는다',()=>{
 const input={profile:{year:2024},programs:[{id:'p',name:'다른 전공',type:'double',approved:true,approvalTerm:'2025-1'}],courses:[course('a',3,'A+',['home','p']),course('b',1,'B0',['home']),course('c',2,'F',['p']),course('s',2,'S'),course('u',2,'U'),{...course('old',3,'A0'),counted:false}]};
 const s=E.evaluate(input).summary;
 assert.equal(s.earnedCredits,6);
 assert.ok(Math.abs(s.overallGpa-(3*4.3+3)/6)<1e-9);
 assert.ok(Math.abs(s.programGpas.find(p=>p.id==='home').gpa-(3*4.3+3)/4)<1e-9);
 assert.equal(s.programGpas.find(p=>p.id==='p').gpa,0); // shared A+ awaits approval; the assigned F remains in the denominator.
 input.courses[0].overlapApproval={status:'confirmed',evidence:'학과 승인'};input.overlapPolicy='new2026';
 assert.ok(Math.abs(E.evaluate(input).summary.programGpas.find(p=>p.id==='p').gpa-3*4.3/5)<1e-9);
});
test('성적이 없거나 S/U만 있는 전공 평점은 0 대신 미정이다',()=>{
 const s=E.evaluate({profile:{year:2024},courses:[course('s',3,'S',['home'])],programs:[{id:'empty',name:'빈 전공',type:'minor'}]}).summary;
 assert.equal(s.overallGpa,null);assert.ok(s.programGpas.every(p=>p.gpa===null));
});
test('학교 전체 최저학점은 확인된 다전공 총학점 규칙에 따라 늘어나며 전공별 학점 자체는 더하지 않는다',()=>{
 const p={id:'p',rulesVerified:true,ruleSource:'https://example.org/rules',totalCreditRuleVerified:true,minimumCredits:39,minimumTotalCredits:140};
 assert.deepEqual(E.graduationCreditTarget([p]),{credits:140,complete:true});
 assert.equal(E.graduationCreditTarget([{...p,minimumCredits:60,minimumTotalCredits:130}]).credits,130);
 assert.deepEqual(E.graduationCreditTarget([{...p,rulesVerified:false}]),{credits:130,complete:false});
 assert.equal(E.graduationCreditTarget([{...p,additionalGraduationCredits:15}]).credits,145);
});
test('시뮬레이션은 네 카드와 전공별 평점을 표시하고 소개 그림 및 카드 설명은 출력하지 않는다',()=>{
 globalThis.EarthGraduation=E;require('../web/academic-calendar.js');require('../web/graduation-ui.js');
 const html=GraduationUI.simulation({profile:{year:2024},grades:[course('a',3,'A+',['home','p'])],audit:{programs:[{id:'p',name:'추가 전공',type:'minor'}]}},{heading:(s,extra='')=>s+extra,icon:()=>'',stat:(label,value,unit,foot)=>`<article data-card="${label}">${value}${unit}${foot}</article>`});
 assert.match(html,/data-card="취득학점"/);assert.match(html,/data-card="교직평점"/);assert.match(html,/data-card="전체평점"/);assert.match(html,/>전공평점</);assert.match(html,/추가 전공/);assert.match(html,/지학과 이수규정 보기/);
 assert.doesNotMatch(html,/hero-copy|hero-art|stat-foot|예시 성적으로 둘러/);
});
test('교직평점은 F를 포함하고 S/U를 제외한 교직 과목만 학점 가중평균한다',()=>{
 const courses=[{...course('t1',3,'A0'),category:'교직'},{...course('tf',1,'F'),category:'교직'},{...course('ts',2,'S'),category:'교직'},course('other',3,'A+')];
 assert.equal(E.evaluate({profile:{year:2024},courses}).summary.teachingGpa,3);
});

test('모든 지원 학번의 판단 화면에서 출처 쪽수와 문서 해설을 숨긴다',()=>{
 globalThis.EarthGraduation=E;require('../web/academic-calendar.js');require('../web/graduation-ui.js');
 for(let year=2020;year<=2026;year++){
  const html=GraduationUI.simulation({profile:{year},grades:[],audit:{programs:[]}},{heading:(s,extra='')=>s+extra,icon:()=>'',stat:()=>''});
  assert.doesNotMatch(html,/audit-source|PDF|#page=|\d+\s*쪽|본문|각주|붙임\s*[12]/);
  assert.match(html,/지학과 이수규정 보기/);
  const state={profile:{year},grades:[],audit:{programs:[]}};
  assert.doesNotMatch(html,/결과 저장|audit-export-result/);
  assert.equal(GraduationUI.publicResult,undefined);
  assert.ok(GraduationUI.result(state).source);
 }
});
test('주전공 전선 표시는 별도 필수 전선에서 분리하고 학번별 5/7학점을 적용한다',()=>{
 const def=E.catalog.find(c=>c.key==='scienceEssay');
 const essay={...course('essay',2,'A0',['home']),name:def.name,ruleKey:def.key};
 const env=E.catalog.find(c=>c.key==='environment');
 const environment={...course('environment',3,'A0',['home']),name:env.name,ruleKey:env.key};
 for(const [year,required,single,multi] of [[2020,42,13,5],[2021,42,13,5],[2022,42,13,5],[2023,42,13,5],[2024,42,15,7],[2025,42,15,7],[2026,42,15,7]]){
  let s=E.evaluate({profile:{year},courses:[essay]}).summary;
  assert.equal(s.homeRequired.target,required);assert.equal(s.homeElective.target,single);
  assert.equal(s.homeRequired.current,0);assert.equal(s.homeElective.current,2);
  s=E.evaluate({profile:{year},courses:[essay,environment],programs:[{id:'p',name:'다른 전공',type:'double',approved:true,approvalTerm:'2026-1'}]}).summary;
  assert.equal(s.homeElective.target,multi);assert.equal(s.homeElective.current,2);assert.equal(s.homeRequired.target+s.homeElective.target,required+multi);
 }
});
test('다전공별 필수·선택 분류는 검증된 목록을 사용하고 없는 기준을 추정하지 않는다',()=>{
 const rows=[{...course('a',3,'A0',['p']),key:'math1',name:'수학 및 연습 1'},course('b',3,'B0',['p'])];
 const p={id:'p',name:'테스트 전공',rulesVerified:true,ruleSource:'https://example.org/rules',requiredCourses:['math1'],minimumRequiredCredits:3,minimumElectiveCredits:6,minimumCredits:9};
 let split=E.splitProgramCredits(p,rows);
 assert.deepEqual(split.required,{current:3,target:3});assert.deepEqual(split.elective,{current:3,target:6});
 split=E.splitProgramCredits({...p,rulesVerified:false},rows);
 assert.deepEqual(split.required,{current:null,target:null});assert.deepEqual(split.elective,{current:null,target:null});assert.equal(split.unclassifiedCredits,6);
});
