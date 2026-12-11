const {test}=require('node:test'),assert=require('node:assert/strict');
const E=require('../web/graduation-engine.js');
const row={id:'recommended-test',name:'권장과목 테스트',credits:3,grade:'A0',category:'교양',courseType:'교양(권장과목)',generalArea:'역사와 철학',term:'2022-1'};
const check=(courses,year=2022)=>E.evaluate({profile:{year},courses}).checks.find(c=>c.id==='recommended');

test('권장과목 미이수는 확인 필요가 아닌 부족으로 표시한다',()=>{
 const c=check([]);assert.equal(c.label,'학문의 세계 권장과목 이수');assert.equal(c.status,'deficit');assert.equal(c.detail,'미이수');
 for(const change of [{grade:'F'},{grade:'U'},{grade:'',pending:true},{courseType:'교양'},{generalArea:'정치와 경제'}])assert.equal(check([{...row,...change}]).status,'deficit');
});
test('권장과목 분류 또는 기존 인정 기록을 가진 이수 과목은 충족이다',()=>{
 for(const grade of ['A0','S'])assert.equal(check([{...row,grade}]).status,'met');
 assert.equal(check([{...row,courseType:'교양',recommendedApproval:{status:'confirmed',evidence:'공식 수강편람'}}]).status,'met');
 assert.equal(check([row],2025),undefined);
});
