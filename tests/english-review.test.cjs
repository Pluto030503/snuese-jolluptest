const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../web/transcript.js');
const E=require('../web/graduation-engine.js');
const P=require('../web/program-rules.js');
globalThis.EarthGraduation=E;globalThis.ProgramRules=P;
require('../web/academic-calendar.js');require('../web/graduation-ui.js');

test('manual English selection survives section changes and repeated transcript imports',()=>{
 const row={id:'a',transcriptKey:'2022-1|x|000',name:'영강 과목',code:'x',term:'2022-1',credits:3,grade:'A0',offerings:[{id:'ko',language:'한국어',professor:'교수'}]};
 const marked=T.setEnglishTaught(row,'yes');
 assert.equal(T.applyOffering(marked,'ko').englishTaught,true);
 assert.equal(T.merge([marked],[row]).courses[0].englishTaught,true);
 const cleared=T.setEnglishTaught(marked,'');
 assert.equal(T.applyOffering(cleared,'ko').englishTaught,false);
 assert.equal(T.merge([cleared],[row]).courses[0].englishTaught,false);
 assert.equal(GraduationUI.updateCourse(marked,{name:'다른 과목'}).englishTaughtOverride,undefined);
});

test('English credit totals include successful S grades and exclude F, U, pending and excluded records',()=>{
 const base={name:'영어 수업',credits:3,term:'2022-1',category:'일반선택',provider:'other'};
 const courses=['A0','S','F','U',''].map((grade,i)=>T.setEnglishTaught({...base,id:String(i),name:'영어 수업 '+i,grade,pending:!grade},'yes'));
 courses.push({...courses[0],id:'excluded',name:'제외 과목',counted:false});
 const result=E.evaluate({profile:{year:2022},courses});
 assert.equal(result.summary.englishTaughtCredits,6);
 assert.equal(result.summary.englishTaughtMajorCredits,0);
 assert.ok(!result.checks.some(c=>c.id==='transcriptComplete'));
});

test('English control offers only a blank option and the requested marker',()=>{
 const html=GraduationUI.englishSelect({id:'x',name:'과목',englishTaught:true});
 assert.equal((html.match(/<option /g)||[]).length,2);
 assert.match(html,/>ⓔ<\/option>/);
 assert.match(html,/value="yes" selected/);
 assert.doesNotMatch(html,/>영어<|>한국어</);
});

test('review explanations list concrete missing evidence without inventing a thesis requirement',()=>{
 const p={id:'test',name:'테스트전공',autoRule:{minimumCredits:39,minimumIsSchoolFloor:true,groups:[],notes:['동일·대체과목은 학과 인정 범위를 확인해 주세요.']}};
 const items=P.reviewDetails(p);
 assert.ok(items.some(s=>s.includes('전공필수 과목 목록')));
 assert.ok(items.some(s=>s.includes('전공선택 최소 이수학점')));
 assert.ok(items.some(s=>s.includes('동일·대체과목')));
 assert.ok(items.some(s=>s.includes('반드시 필요하다는 뜻은 아니에요')));
 const check=P.checks(p,[],[]).find(c=>c.id==='program:test:rules');
 assert.deepEqual(check.reviewItems,items);
 const known=P.reviewDetails({...p,autoRule:{...p.autoRule,milestones:[{id:'thesis'}]}});
 assert.ok(!known.some(s=>s.includes('졸업논문·시험 등 별도')));
});
