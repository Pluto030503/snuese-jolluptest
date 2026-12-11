const {test}=require('node:test'),assert=require('node:assert/strict');
const M=require('../web/maintenance.js');
test('매일 04:00~05:00 한국 시간에만 점검 화면을 표시한다',()=>{
 for(let day=14;day<=20;day++)for(const time of ['04:00:00','04:59:59'])assert.equal(M.active(new Date(`2026-12-${day}T${time}+09:00`)),true);
 for(const stamp of ['2026-12-14T03:59:59+09:00','2026-12-14T05:00:00+09:00','2026-12-15T03:59:59+09:00','2026-12-11T05:00:00+09:00'])assert.equal(M.active(new Date(stamp)),false,stamp);
 assert.match(M.view(),/서버 점검중/);assert.match(M.view(),/server-maintenance.png/);
});
