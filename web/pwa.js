(function(root){
 'use strict';
 function guide(ua='',touch=0){
  if(/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&touch>1))return 'Safari에서 공유 버튼을 누른 뒤 ‘홈 화면에 추가’를 선택해 주세요. ‘웹 앱으로 열기’가 보이면 켜 주세요.';
  if(/Android/.test(ua))return 'Chrome 또는 Samsung Internet의 메뉴에서 ‘앱 설치’나 ‘홈 화면에 추가’를 선택해 주세요.';
  return 'Chrome 또는 Edge의 주소창 설치 아이콘을 누르거나, 브라우저 메뉴에서 ‘앱 설치’를 선택해 주세요.';
 }
 if(typeof module==='object'&&module.exports)module.exports={guide};
 if(typeof document==='undefined')return;
 let pending=null,busy=false,didInstall=false;
 const standalone=matchMedia('(display-mode: standalone)'),dialog=document.getElementById('install-guide');
 const installed=()=>didInstall||standalone.matches||navigator.standalone===true;
 function sync(){document.querySelectorAll('[data-install-app]').forEach(b=>{b.hidden=installed();b.disabled=busy;});}
 function showGuide(){
  if(root.SiteMaintenance?.active())return;
  document.getElementById('install-guide-text').textContent=guide(navigator.userAgent,navigator.maxTouchPoints);
  if(!dialog.open)dialog.showModal();
 }
 root.addEventListener('beforeinstallprompt',event=>{event.preventDefault();pending=event;sync();});
 root.addEventListener('appinstalled',()=>{didInstall=true;pending=null;sync();if(dialog.open)dialog.close();});
 standalone.addEventListener('change',sync);
 document.addEventListener('click',async event=>{
  if(!event.target.closest('[data-install-app]')||busy||root.SiteMaintenance?.active())return;
  if(document.body.classList.contains('mobile-nav-open'))document.getElementById('mobile-menu-close').click();
  const prompt=pending;pending=null;
  if(!prompt){showGuide();return;}
  busy=true;sync();
  try{await prompt.prompt();await prompt.userChoice;}catch{showGuide();}finally{busy=false;sync();}
 });
 document.getElementById('install-guide-close').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
 new MutationObserver(sync).observe(document.getElementById('account-auth-screen'),{childList:true});
 new MutationObserver(()=>{if(dialog.open&&root.SiteMaintenance?.active())dialog.close();}).observe(document.body,{attributes:true,attributeFilter:['class']});
 sync();
 if('serviceWorker' in navigator&&root.isSecureContext){
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
 }
})(globalThis);
