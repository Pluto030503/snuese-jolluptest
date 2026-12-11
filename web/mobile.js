(function(){
 'use strict';
 const media=matchMedia('(max-width:760px)'),sidebar=document.querySelector('.sidebar'),workspace=document.querySelector('.workspace'),toggle=document.getElementById('mobile-menu-toggle'),close=document.getElementById('mobile-menu-close'),backdrop=document.getElementById('mobile-nav-backdrop');
 let previous=null;
 function set(open){
  open=Boolean(open&&media.matches);document.body.classList.toggle('mobile-nav-open',open);toggle.setAttribute('aria-expanded',String(open));backdrop.hidden=!open;
  if(open){previous=document.activeElement;sidebar.inert=false;sidebar.setAttribute('role','dialog');sidebar.setAttribute('aria-modal','true');sidebar.setAttribute('aria-label','메뉴');workspace.inert=true;close.focus();}
  else{workspace.inert=Boolean(window.SiteMaintenance?.active());sidebar.removeAttribute('role');sidebar.removeAttribute('aria-modal');sidebar.removeAttribute('aria-label');sidebar.inert=media.matches||Boolean(window.SiteMaintenance?.active());if(previous?.isConnected&&!document.body.classList.contains('maintenance-open'))previous.focus({preventScroll:true});previous=null;}
 }
 toggle.addEventListener('click',()=>set(true));close.addEventListener('click',()=>set(false));backdrop.addEventListener('click',()=>set(false));
 sidebar.addEventListener('click',e=>{if(e.target.closest('a.nav-link,.brand'))set(false);});
 document.addEventListener('keydown',event=>{
  if(!document.body.classList.contains('mobile-nav-open'))return;
  if(event.key==='Escape'){event.preventDefault();set(false);return;}
  if(event.key==='Tab'){
   const controls=Array.from(sidebar.querySelectorAll('a[href],button:not([disabled])')).filter(el=>el.getClientRects().length);
   const first=controls[0],last=controls.at(-1);
   if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
   else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  }
 });
 media.addEventListener('change',()=>{set(false);rootResize();});
 function rootResize(){window.dispatchEvent(new Event('mobilelayoutchange'));}
 window.addEventListener('maintenanceended',()=>{sidebar.inert=media.matches&&!document.body.classList.contains('mobile-nav-open');});
 set(false);
})();
