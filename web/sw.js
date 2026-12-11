'use strict';
// Network-only navigation: no course catalog, transcript, credential or account caching.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||event.request.mode!=='navigate'||!event.request.url.startsWith(self.registration.scope))return;
 event.respondWith(fetch(event.request,{cache:'no-cache'}).catch(()=>new Response(`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>연결 확인 · 지학지니</title><style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#161616;color:#f5f5f5;font:16px/1.8 system-ui}main{max-width:360px;padding:28px}h1{font-size:24px}p{color:#bbb}a{color:inherit;display:inline-block;padding:10px 18px;border:1px solid #777;border-radius:8px;text-decoration:none}</style><main><h1>인터넷 연결을 확인해 주세요</h1><p>연결되면 지학지니를 다시 열 수 있어요.</p><a href="./">다시 열기</a></main></html>`,{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"}})));
});
