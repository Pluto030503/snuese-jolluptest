const {test}=require('node:test'),assert=require('node:assert/strict');
const T=require('../web/transcript.js');
const E=require('../web/graduation-engine.js');

test('증명서의 일선을 일반선택으로 불러오고 수정 목록에도 제공한다',()=>{
 const {courses}=T.parse([{page:1,text:'2022 1학기 123.456 000 3 A0 일선 N 학기성적 일반선택 과목'}]);
 assert.equal(courses[0].courseType,'일반선택');assert.equal(courses[0].category,'일반선택');
 assert.ok(T.types.includes('일반선택'));assert.deepEqual(courses[0].assignments,[]);
 const result=E.evaluate({profile:{year:2022},courses});
 assert.equal(result.summary.earnedCredits,3);assert.equal(result.summary.overallGpa,4);
 assert.equal(result.summary.majorCredits,0);
});

test('수강편람 분반 선택과 다시 불러오기 후에도 일반선택 구분을 유지한다',()=>{
 const c=T.parse([{page:1,text:'2022 1학기 123.456 000 3 S 일선 N 학기성적 일반선택 과목'}]).courses[0];
 const enriched=T.applyOffering({...c,offerings:[{id:'x',department:'지구과학교육과',language:'영어',recommended:true}]},'x');
 assert.equal(enriched.courseType,'일반선택');assert.equal(enriched.category,'일반선택');
 const merged=T.merge([enriched],[c]);assert.equal(merged.courses[0].category,'일반선택');
 const result=E.evaluate({profile:{year:2022},courses:merged.courses});
 assert.equal(result.summary.earnedCredits,3);assert.equal(result.summary.overallGpa,null);
});
