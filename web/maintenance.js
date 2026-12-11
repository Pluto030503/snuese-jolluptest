(function(root){
 'use strict';
 const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',weekday:'short',hour:'2-digit',hourCycle:'h23'});
 function active(now=new Date()){const p=Object.fromEntries(fmt.formatToParts(now).map(p=>[p.type,p.value]));return ['Mon','Thu'].includes(p.weekday)&&p.hour==='04';}
 function view(){return '<div class="maintenance-content"><img src="./assets/maintenance/server-maintenance.png" alt="서버를 점검하는 일러스트" width="320" height="320"><h1>서버 점검중</h1><p>더 나은 서비스를 위해 자료를 업데이트하고 있어요.</p><p class="maintenance-hours">월·목요일 오전 4시–5시</p></div>';}
 let wasActive=false,originalFocus=null;const inertBefore=new Map();
 function sync(now=new Date()){
  const el=document.getElementById('maintenance-screen');if(!el)return;
  const value=active(now);
  if(value&&!wasActive){
   originalFocus=document.activeElement;el.innerHTML=view();el.hidden=false;
   for(const child of document.body.children)if(child!==el&&!['SCRIPT','LINK'].includes(child.tagName)){inertBefore.set(child,child.inert);child.inert=true;}
   document.body.classList.add('maintenance-open');el.focus();
  }else if(!value&&wasActive){
   el.hidden=true;for(const [child,inert] of inertBefore)child.inert=inert;inertBefore.clear();document.body.classList.remove('maintenance-open');
   if(originalFocus?.isConnected)originalFocus.focus({preventScroll:true});root.dispatchEvent(new Event('maintenanceended'));
  }
  wasActive=value;
 }
 if(typeof document!=='undefined'){
  sync();setInterval(()=>sync(),15000);root.addEventListener('focus',()=>sync());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});
 }
 root.SiteMaintenance={active,view,sync};if(typeof module==='object'&&module.exports)module.exports=root.SiteMaintenance;
})(globalThis);
