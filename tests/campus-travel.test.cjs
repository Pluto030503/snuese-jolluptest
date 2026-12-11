const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const paths=[];global.fetch=async url=>{paths.push(url);return {ok:true,json:async()=>JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../web',url),'utf8'))};};
const travel=require('../web/campus-travel.js');
test('이동시간 데이터는 한 번만 읽고 방향별로 조회한다',async()=>{
 await Promise.all([travel.load(),travel.load()]);assert.equal(paths.length,2);
 const up=travel.lookup('13동','301'),down=travel.lookup('301','13');assert.ok(up.seconds>down.seconds);assert.equal(up.status,'uncalibrated_estimate');assert.equal(travel.lookup('없는 동','13'),null);
});
test('이동 가능성은 모형 기준으로만 표시하고 동일 동도 실내 여유를 남긴다',async()=>{
 await travel.load();assert.equal(travel.checkTransition('13','301',5).status,'insufficient');assert.equal(travel.checkTransition('13','301',60).status,'fits_model');assert.equal(travel.checkTransition('13','301',60).guaranteed,false);
 assert.equal(travel.checkTransition('unknown','13',10).status,'unknown');const same=travel.lookup('13','13');assert.equal(same.outdoorMinutes,0);assert.ok(same.classChangeMinutes>0);
});
