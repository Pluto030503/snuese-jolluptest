(function(){
 'use strict';
 const key='snu-orbit-theme-v1',media=window.matchMedia('(prefers-color-scheme: dark)');
 let preference;
 try{preference=localStorage.getItem(key);}catch{}
 function apply(theme){
  const dark=theme==='dark';document.documentElement.dataset.theme=dark?'dark':'light';
  document.documentElement.style.colorScheme=dark?'dark':'light';
  const button=document.getElementById('theme-toggle');
  if(button){button.setAttribute('aria-pressed',String(dark));button.setAttribute('aria-label',dark?'라이트 모드로 전환':'다크 모드로 전환');button.querySelector('span').textContent=dark?'라이트 모드':'다크 모드';}
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#161616':'#f5f5f5');
 }
 apply(preference==='light'||preference==='dark'?preference:media.matches?'dark':'light');
 document.addEventListener('DOMContentLoaded',()=>{
  apply(document.documentElement.dataset.theme);
  document.getElementById('theme-toggle')?.addEventListener('click',()=>{
   preference=document.documentElement.dataset.theme==='dark'?'light':'dark';
   try{localStorage.setItem(key,preference);}catch{}
   apply(preference);
  });
 });
 media.addEventListener('change',()=>{if(!preference)apply(media.matches?'dark':'light');});
 window.addEventListener('storage',event=>{if(event.key===key){preference=event.newValue;apply(preference|| (media.matches?'dark':'light'));}});
})();
