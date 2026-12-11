const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const web=path.join(__dirname,'../web');
const {guide}=require('../web/pwa.js');

test('install manifest and PNG exports stay within the GitHub Pages project',()=>{
 const manifest=JSON.parse(fs.readFileSync(path.join(web,'manifest.webmanifest'),'utf8'));
 for(const key of ['start_url','scope'])assert.equal(manifest[key],'./');
 const start=new URL(manifest.start_url,'https://pluto030503.github.io/snuese-jolluptest/manifest.webmanifest');
 assert.equal(new URL(manifest.id,start.origin).href,start.href);
 assert.equal(manifest.display,'standalone');assert.equal(manifest.name,'지학지니');
 for(const icon of manifest.icons){
  assert.ok(icon.src.startsWith('./'));const raw=fs.readFileSync(path.join(web,icon.src));
  assert.equal(raw.subarray(1,4).toString(),'PNG');
  assert.equal(icon.sizes,raw.readUInt32BE(16)+'x'+raw.readUInt32BE(20));
 }
 const apple=fs.readFileSync(path.join(web,'assets/app/apple-touch-icon.png'));
 assert.equal(apple.readUInt32BE(16),180);assert.equal(apple.readUInt32BE(20),180);
 assert.ok(manifest.icons.some(i=>i.purpose==='maskable'));
});

test('manual installation guidance covers iPhone, iPad desktop UA, Android and Windows',()=>{
 assert.match(guide('iPhone'),/홈 화면에 추가/);
 assert.match(guide('Macintosh',5),/Safari/);
 assert.match(guide('Android'),/앱 설치/);
 assert.match(guide('Windows'),/Edge/);
});

function worker(fetch){
 const events={},self={registration:{scope:'https://example.test/snuese-jolluptest/'},clients:{claim:async()=>{}},skipWaiting:()=>{},addEventListener:(n,fn)=>events[n]=fn};
 vm.runInNewContext(fs.readFileSync(path.join(web,'sw.js'),'utf8'),{self,fetch,Response});
 return events;
}
test('service worker uses fresh network navigation without any CacheStorage or account interception',async()=>{
 let calls=0,response;const events=worker(async(request,options)=>{calls++;assert.equal(options.cache,'no-cache');return new Response('latest');});
 events.fetch({request:{method:'GET',mode:'navigate',url:'https://example.test/snuese-jolluptest/'},respondWith:p=>response=p});
 assert.equal(await (await response).text(),'latest');assert.equal(calls,1);
 for(const request of [{method:'POST',mode:'cors',url:'https://example.test/snuese-jolluptest/'},{method:'GET',mode:'cors',url:'https://example.test/snuese-jolluptest/data/courses/2026-2.json'},{method:'GET',mode:'navigate',url:'https://example.test/other/'}]){
  events.fetch({request,respondWith:()=>assert.fail('must not intercept')});
 }
 assert.equal(calls,1);
 assert.doesNotMatch(fs.readFileSync(path.join(web,'sw.js'),'utf8'),/caches\.|indexedDB|localStorage|supabase/i);
});
test('offline navigation shows a retry screen and never a stale graduation result',async()=>{
 let response;const events=worker(async()=>{throw Error('offline');});
 events.fetch({request:{method:'GET',mode:'navigate',url:'https://example.test/snuese-jolluptest/'},respondWith:p=>response=p});
 const r=await response;assert.equal(r.status,503);assert.equal(r.headers.get('cache-control'),'no-store');
 const html=await r.text();assert.match(html,/인터넷 연결/);assert.match(html,/href="\.\/"/);assert.doesNotMatch(html,/졸업 가능|취득학점/);
});
test('install buttons are available before and after login and favicon follows system theme',()=>{
 const html=fs.readFileSync(path.join(web,'index.html'),'utf8');
 assert.match(html,/rel="manifest" href="\.\/manifest.webmanifest"/);
 assert.match(html,/rel="apple-touch-icon"/);assert.match(html,/data-install-app/);
 const auth=require('../web/account-ui.js');assert.match(auth.login(),/data-install-app/);
 assert.match(fs.readFileSync(path.join(web,'assets/app/favicon.svg'),'utf8'),/prefers-color-scheme:dark/);
});
