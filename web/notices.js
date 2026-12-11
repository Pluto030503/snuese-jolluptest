(function(root){
 'use strict';
 const DAY=86400000,PAGE_SIZE=10;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const formatDate=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
 function expiresAt(stamp){const d=new Date(stamp),month=d.getUTCMonth();d.setUTCFullYear(d.getUTCFullYear()+5);if(d.getUTCMonth()!==month)d.setUTCDate(0);return +d;}
 function history(data,now=Date.now()){
  const seen=new Set();return (Array.isArray(data?.items)?data.items:[]).filter(n=>{
   const date=Date.parse(n?.createdAt);
   if(typeof n?.id!=='string'||seen.has(n.id)||typeof n.content!=='string'||!n.content.trim()||!Number.isFinite(date)||date>now||now>=expiresAt(n.createdAt))return false;
   seen.add(n.id);return true;
  }).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)||b.id.localeCompare(a.id));
 }
 function active(data,now=Date.now()){return history(data,now).filter(n=>now-Date.parse(n.createdAt)<3*DAY);}
 function pageData(data,page=1,now=Date.now()){
  const all=history(data,now),pages=Math.max(1,Math.ceil(all.length/PAGE_SIZE)),current=Math.max(1,Math.min(pages,Math.trunc(page)||1));
  return {items:all.slice((current-1)*PAGE_SIZE,current*PAGE_SIZE),page:current,pages};
 }
 function pageHTML(data,page=1,now=Date.now()){
  const result=pageData(data,page,now),start=Math.max(1,Math.min(result.page-2,result.pages-4)),numbers=Array.from({length:Math.min(5,result.pages)},(_,i)=>start+i);
  return {list:result.items.length?result.items.map(n=>`<li><span>${esc(n.content)}</span><time datetime="${esc(n.createdAt)}">${esc(formatDate.format(new Date(n.createdAt)))}</time></li>`).join(''):'<li class="notice-history-empty">공지사항이 없어요.</li>',
   pagination:`<button type="button" data-notice-page="${result.page-1}" ${result.page===1?'disabled':''} aria-label="이전 페이지">이전</button>${numbers.map(p=>`<button type="button" data-notice-page="${p}" ${p===result.page?'aria-current="page"':''} aria-label="${p}페이지">${p}</button>`).join('')}<button type="button" data-notice-page="${result.page+1}" ${result.page===result.pages?'disabled':''} aria-label="다음 페이지">다음</button>`,page:result.page};
 }
 let currentData={schemaVersion:1,items:[]},index=0,page=1,signature='',historySignature='',lastFetch=0,rotation,transition,bound=false;
 function drawHistory(){
  const dialog=document.getElementById('notice-history');if(!dialog)return;
  const result=pageHTML(currentData,page);page=result.page;
  dialog.querySelector('.notice-history-list').innerHTML=result.list;
  dialog.querySelector('.notice-pagination').innerHTML=result.pagination;
 }
 function lines(items){
  const current=items[index%items.length]?.content||'졸업하고싶다...',next=items[(index+1)%items.length]?.content||current;
  const track=document.querySelector('.announcement-track'),button=document.getElementById('announcement-toggle');
  if(!track||!button)return;
  track.classList.remove('is-advancing');
  track.innerHTML=`<span id="announcement-current" class="announcement-line">${esc(current)}</span><span class="announcement-line" aria-hidden="true">${esc(next)}</span>`;
  button.title=current;
 }
 function render(data=currentData){
  currentData=data;
  const historyKey=history(data).map(n=>n.id+'|'+n.content+'|'+n.createdAt).join('\n');
  if(historyKey!==historySignature){historySignature=historyKey;drawHistory();}
  const items=active(data),key=items.map(n=>n.id+'|'+n.content).join('\n');
  if(key===signature&&document.querySelector('.announcement-line'))return;
  signature=key;index=0;clearInterval(rotation);clearTimeout(transition);lines(items);
  if(items.length>1)rotation=setInterval(()=>{
   const dialog=document.getElementById('notice-history'),button=document.getElementById('announcement-toggle');
   if(document.hidden||dialog?.open||button?.matches(':hover')||button?.contains(document.activeElement))return;
   const fresh=active(currentData);
   if(fresh.map(n=>n.id+'|'+n.content).join('\n')!==signature){render(currentData);return;}
   document.querySelector('.announcement-track')?.classList.add('is-advancing');
   transition=setTimeout(()=>{index=(index+1)%items.length;lines(items);},450);
  },5000);
 }
 function bind(){
  if(bound)return;const button=document.getElementById('announcement-toggle'),dialog=document.getElementById('notice-history');
  if(!button||!dialog)return;bound=true;
  button.addEventListener('click',()=>{page=1;drawHistory();if(!dialog.open)dialog.showModal();});
  document.getElementById('notice-history-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{
   const target=event.target.closest('[data-notice-page]');
   if(target&&!target.disabled){page=Number(target.dataset.noticePage);drawHistory();dialog.querySelector('.notice-history-list').scrollTop=0;}
   if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}
  });
 }
 async function refresh(){
  bind();render(root.SNUSiteNotices||currentData);
  if(Date.now()-lastFetch<60000)return;lastFetch=Date.now();
  try{
   const response=await fetch('./data/notices.json',{cache:'no-store'});if(!response.ok)return;
   const data=await response.json();if(data.schemaVersion!==1||!Array.isArray(data.items))return;
   root.SNUSiteNotices=data;render(data);
  }catch{/* Offline: keep the bundled public history. */}
 }
 const api={history,active,pageData,pageHTML,expiresAt,refresh,render};root.SiteNotices=api;
 if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
