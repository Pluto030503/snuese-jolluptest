const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const script=fs.readFileSync(path.join(__dirname,'../web/theme.js'),'utf8');
function setup(saved,systemDark=false,storageBlocked=false){
 const events={},listeners={},attrs={},label={textContent:''},data={},style={};
 const media={matches:systemDark,addEventListener:(k,f)=>events.media=f};
 const storage={getItem:()=>{if(storageBlocked)throw Error();return saved;},setItem:(k,v)=>{if(storageBlocked)throw Error();data[k]=v;}};
 const button={setAttribute:(k,v)=>attrs[k]=v,querySelector:()=>label,addEventListener:(k,f)=>listeners[k]=f};
 const document={documentElement:{dataset:{},style},getElementById:()=>button,querySelector:()=>null,addEventListener:(k,f)=>events[k]=f};
 vm.runInNewContext(script,{document,localStorage:storage,window:{matchMedia:()=>media,addEventListener:(k,f)=>events[k]=f}});
 events.DOMContentLoaded();return{document,events,listeners,attrs,label,data,media};
}
test('uses system preference initially, persists explicit choice and reloads it',()=>{
 const s=setup(null,true);assert.equal(s.document.documentElement.dataset.theme,'dark');
 assert.equal(s.attrs['aria-pressed'],'true');assert.equal(s.label.textContent,'라이트 모드');
 s.listeners.click();assert.equal(s.data['snu-orbit-theme-v1'],'light');
 const reload=setup(s.data['snu-orbit-theme-v1'],true);assert.equal(reload.document.documentElement.dataset.theme,'light');
 reload.media.matches=true;reload.events.media();assert.equal(reload.document.documentElement.dataset.theme,'light');
});
test('blocked local storage still allows switching; system changes follow until chosen',()=>{
 const s=setup(null,false,true);s.media.matches=true;s.events.media();assert.equal(s.document.documentElement.dataset.theme,'dark');
 s.listeners.click();assert.equal(s.document.documentElement.dataset.theme,'light');
});
test('storage events synchronize other tabs',()=>{
 const s=setup(null);s.events.storage({key:'snu-orbit-theme-v1',newValue:'dark'});
 assert.equal(s.document.documentElement.dataset.theme,'dark');assert.equal(s.attrs['aria-label'],'라이트 모드로 전환');
});
