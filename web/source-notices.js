(function(root){
 'use strict';
 const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const safeLink=url=>typeof url==='string'&&/^https:\/\//.test(url)?url:null;
 function render(data){
  const el=document.getElementById('source-notices');if(!el)return;
  const notices=Array.isArray(data?.notices)?data.notices:[];
  el.hidden=!notices.length;
  if(!notices.length){el.innerHTML='';return;}
  el.innerHTML=`<details><summary>기준 자료가 바뀌었어요 <span>${notices.length}건</span></summary><ul>${notices.map(n=>{
   const url=safeLink(n.url),snapshot=typeof n.snapshot==='string'&&/^sources\/updates\/[a-zA-Z0-9_/-]+\.(?:pdf|txt)$/.test(n.snapshot)?n.snapshot:null;
   const date=String(n.detectedAt||'').slice(0,10);
   return `<li><strong>${escape(n.title)}</strong><small>${escape(date)} 확인</small><p>${escape(n.message)}</p><div>${url?`<a href="${escape(url)}" target="_blank" rel="noopener">공식 원문</a>`:''}${snapshot?`<a href="${escape(snapshot)}" download>변경된 자료 받기</a>`:''}</div></li>`;
  }).join('')}</ul></details>`;
 }
 let lastCheck=0;
 async function refresh(){
  render(root.SNUSourceChecks);
  if(Date.now()-lastCheck<3600000)return;lastCheck=Date.now();
  try{
   const response=await fetch('./data/source-checks.json',{cache:'no-store'});
   if(!response.ok)return;
   const data=await response.json();
   if(data.schemaVersion!==1||!Array.isArray(data.notices))return;
   root.SNUSourceChecks=data;render(data);
  }catch{/* Offline: keep the bundled notices. */}
 }
 root.SourceNotices={refresh,render};
})(globalThis);
