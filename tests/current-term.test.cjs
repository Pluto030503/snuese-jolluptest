const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../web/academic-calendar-data.js');
const {currentTerm}=require('../web/academic-calendar.js');

test('한국 시간 자정에 학년도와 학기를 전환한다',()=>{
 for(const [date,label] of [
  ['2027-02-28T14:59:59Z','2026학년도 2학기'],
  ['2027-02-28T15:00:00Z','2027학년도 1학기'],
  ['2027-08-31T14:59:59Z','2027학년도 1학기'],
  ['2027-08-31T15:00:00Z','2027학년도 2학기'],
  ['2027-12-31T15:00:00Z','2027학년도 2학기'],
  ['2028-02-29T14:59:59Z','2027학년도 2학기'],
  ['2028-02-29T15:00:00Z','2028학년도 1학기'],
  ['2050-03-01T00:00:00+09:00','2050학년도 1학기'],
  ['2100-09-01T00:00:00+09:00','2100학년도 2학기'],
 ])assert.equal(currentTerm(new Date(date)).label,label);
});
test('공식 계절수업 개강일과 종강일을 한국 시간으로 포함한다',()=>{
 for(const [date,semester] of [
 ['2026-06-22T23:59:59+09:00','1'],['2026-06-23T00:00:00+09:00','summer'],
 ['2026-08-03T23:59:59+09:00','summer'],['2026-08-04T00:00:00+09:00','1'],
 ['2026-12-21T23:59:59+09:00','2'],['2026-12-22T00:00:00+09:00','winter'],
 ['2027-01-25T23:59:59+09:00','winter'],['2027-01-26T00:00:00+09:00','2']
 ])assert.equal(currentTerm(new Date(date)).semester,semester);
 assert.equal(currentTerm(new Date('2027-01-15T12:00:00+09:00')).label,'2026학년도 겨울계절');
});
test('새로 발표된 미래 계절수업 데이터도 코드 수정 없이 반영한다',()=>{
 const future={periods:[{year:2040,semester:'winter',start:'2040-12-20',end:'2041-01-30'}]};
 assert.equal(currentTerm(new Date('2041-01-15T00:00:00+09:00'),future).label,'2040학년도 겨울계절');
});
test('저장된 현재 학기는 화면과 백업에 영향을 주지 않는다',()=>{
 globalThis.EarthGraduation=require('../web/graduation-engine.js');
 require('../web/graduation-ui.js');
 const state={profile:{semester:'1999학년도 1학기'},grades:[]};
 const ui=globalThis.GraduationUI;
 assert.equal(ui.payload(state).profile.semester,currentTerm().label);
 const html=ui.profile(state,{heading:s=>s});
 assert.match(html,/data-current-year[^>]+readonly/);
 assert.match(html,/data-current-semester[^>]+readonly/);
 assert.doesNotMatch(html,/name="current(?:Year|Semester)"/);
 assert.doesNotMatch(html,/1999학년도/);
});
