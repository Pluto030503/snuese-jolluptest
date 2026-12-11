const {test}=require('node:test'),assert=require('node:assert/strict');
const N=require('../web/notices.js'),now=Date.parse('2026-12-11T12:00:00Z');
const notice=(id,age=0)=>({id:String(id),content:`자료 ${id} 업데이트`,createdAt:new Date(now-age).toISOString()});
test('메인 공지는 72시간 이내만 보이며 5년 기록은 별도로 남는다',()=>{
 const a=notice('new'),b=notice('old',3*86400000),c=notice('almost',3*86400000-1);
 const data={items:[a,b,c,notice('future',-1)]};
 assert.deepEqual(N.active(data,now).map(n=>n.id),['new','almost']);
 assert.equal(N.history(data,now).length,3);
 assert.equal(N.history({items:[{...a,createdAt:'2021-12-11T12:00:00Z'}]},now).length,0);
});
test('기록은 날짜순으로 10개씩 나누고 범위 밖 페이지도 처리한다',()=>{
 const data={items:Array.from({length:23},(_,i)=>notice(i,i*1000))};
 assert.equal(N.pageData(data,1,now).items.length,10);
 assert.equal(N.pageData(data,2,now).items[0].id,'10');
 assert.equal(N.pageData(data,999,now).items.length,3);
 assert.equal(N.pageData(data,999,now).page,3);
 const empty=N.pageHTML({items:[]},1,now);assert.match(empty.list,/공지사항이 없어요/);assert.doesNotMatch(empty.list,/졸업하고싶다/);
});
test('중복·잘못된 날짜·미래 기록을 제외하고 HTML을 안전하게 출력한다',()=>{
 const a={...notice('a'),content:'<script>bad</script> 업데이트'};
 const data={items:[a,a,{...notice('b'),createdAt:'bad'}]};
 assert.equal(N.history(data,now).length,1);
 assert.match(N.pageHTML(data,1,now).list,/&lt;script&gt;/);assert.doesNotMatch(N.pageHTML(data,1,now).list,/<script>/);
 assert.equal(N.expiresAt('2024-02-29T12:00:00Z'),Date.parse('2029-02-28T12:00:00Z'));
});
