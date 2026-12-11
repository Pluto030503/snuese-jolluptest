const {test}=require('node:test'),assert=require('node:assert/strict');
const M=require('../web/maintenance.js');
test('월·목 04:00~05:00 한국 시간에만 점검 화면을 표시한다',()=>{
 for(const stamp of ['2026-12-14T04:00:00+09:00','2026-12-14T04:59:59+09:00','2026-12-17T04:30:00+09:00'])assert.equal(M.active(new Date(stamp)),true,stamp);
 for(const stamp of ['2026-12-14T03:59:59+09:00','2026-12-14T05:00:00+09:00','2026-12-15T04:30:00+09:00','2026-12-11T04:30:00+09:00'])assert.equal(M.active(new Date(stamp)),false,stamp);
 assert.match(M.view(),/서버 점검중/);assert.match(M.view(),/server-maintenance.png/);
});
