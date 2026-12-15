const icons = {
  earnedCredits:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h4m-3 5 2 2 5-5"/>',
  teachingGrade:'<rect x="3" y="3" width="18" height="13" rx="2"/><path d="M12 16v5m-4 0h8M7 7h10M7 11h6"/>',
  overallGrade:'<path d="M8 3h8v5a4 4 0 0 1-8 0V3Zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 1v5m-4 4h8m-6-4h4v4"/>',
  majorGrade:'<path d="m2 9 10-5 10 5-10 5-10-5Zm4 2v6c4 3 8 3 12 0v-6m4-2v8"/>',

  user:'<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  chart:'<path d="M4 3v17h17M8 15l4-5 4 3 5-8"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18M8 15h2m4 0h2m-8 3h2"/>',
  book:'<path d="M12 5c-3-2-6-2-10-1v15c4-1 7-1 10 1 3-2 6-2 10-1V4c-4-1-7-1-10 1Zm0 0v15"/>',
  planet:'<circle cx="12" cy="12" r="7"/><ellipse cx="12" cy="12" rx="12" ry="4" transform="rotate(-32 12 12)"/><path d="M17 4h.01"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
  spark:'<path d="m12 3 2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3Zm7 0v4m-2-2h4"/>',
  cap:'<path d="m2 9 10-5 10 5-10 5-10-5Zm4 2v6c4 3 8 3 12 0v-6m4-2v8"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  save:'<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2ZM7 3v6h10V3M7 21v-7h10v7"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.info}</svg>`;
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// The legacy preview storage is deliberately left untouched and is never copied into a new account.
let state=AccountUI.emptyState(2020),authMode='login',authValues={},hasUnsavedForm=false;
const accountClient=new CloudAccounts.Client(globalThis.SNUAccountConfig||{}, {
 onStatus:renderSyncStatus,
 onRemote:value=>{state=normalizeAccountState(value);GraduationUI.resetSession();render();notify('다른 기기의 기록을 반영했어요.');},
 onConflict:()=>showSyncConflict()
});
globalThis.AccountService=accountClient;
function normalizeAccountState(value){
 if(!value||typeof value!=='object'||!value.profile||!Array.isArray(value.grades)||!value.audit||!Array.isArray(value.audit.programs))throw new Error('저장된 기록 형식을 확인해 주세요.');
 return {profile:{...AccountUI.emptyState(accountClient.session?.year||2020).profile,...value.profile},grades:value.grades,audit:{...GraduationUI.defaultAudit(),...value.audit},isSampleData:false};
}
function showAuth(){
 document.body.classList.add('auth-open');document.title='로그인 · 지학지니';
 document.getElementById('account-auth-screen').innerHTML=AccountUI.login(authMode,authValues);
 document.getElementById('main').innerHTML='';document.getElementById('user-name').textContent='';
 document.getElementById('account-auth-switch').onclick=()=>{const f=new FormData(document.getElementById('account-auth-form'));authValues={id:f.get('accountId'),remember:f.has('rememberLogin')};authMode=authMode==='login'?'signup':'login';showAuth();};
 const accountId=document.querySelector('#account-auth-form [name=accountId]');
 if(authMode==='signup'){
  const validateId=()=>{let message='';try{AccountCrypto.assertSignupId(accountId.value);}catch(error){message=error.message;}const note=document.getElementById('account-id-error');note.textContent=message;note.hidden=!message;accountId.setCustomValidity(message);accountId.setAttribute('aria-invalid',String(!!message));if(message)accountId.setAttribute('aria-describedby','account-id-error');else accountId.removeAttribute('aria-describedby');};
  accountId.addEventListener('input',validateId);validateId();
 }
 document.getElementById('account-auth-form').onsubmit=async event=>{
  event.preventDefault();const form=event.currentTarget,fields=new FormData(form),buttons=[...form.querySelectorAll('button')];
  if(buttons.some(b=>b.disabled))return;buttons.forEach(b=>b.disabled=true);
  const error=document.getElementById('account-auth-error');error.textContent='';form.setAttribute('aria-busy','true');
  try{
   const value=await accountClient.authenticate(null,fields.get('accountId'),fields.get('accountPassword'),authMode==='signup',AccountUI.emptyState,fields.has('rememberLogin'));
   form.reset();authValues={};state=normalizeAccountState(value);GraduationUI.resetSession();hasUnsavedForm=false;
   const loadedState=state,loadedCourses=state.grades,loadedSession=accountClient.session;
   const refreshed=await Transcript.refreshProgramCourses(loadedCourses,state.profile.year,state.audit.programs);
   if(accountClient.session!==loadedSession)throw new Error('다시 로그인해 주세요.');
   if(state===loadedState&&state.grades===loadedCourses)state.grades=refreshed;
   document.body.classList.remove('auth-open');document.getElementById('account-auth-screen').innerHTML='';
   history.replaceState(null,'','#profile');render();
   if(accountClient.conflict)showSyncConflict();else if(accountClient.dirty)await accountClient.save(state);
  }catch(e){error.textContent=e.message;}
  finally{if(form.isConnected){buttons.forEach(b=>b.disabled=false);form.removeAttribute('aria-busy');}}
 };
}
function renderSyncStatus(status){
 const el=document.getElementById('account-sync-status');if(!el)return;
 const labels={saving:'저장 중…',saved:'저장됨',offline:'동기화 대기',conflict:'동기화 확인'};
 el.textContent=labels[status]||'';el.dataset.status=status||'';
}
function showSyncConflict(){const dialog=document.getElementById('account-sync-conflict');if(accountClient.session&&accountClient.conflict&&!dialog.open)dialog.showModal();}
async function leaveAccount(){
 try{await accountClient.logout();state=AccountUI.emptyState(2020);GraduationUI.resetSession();authMode='login';hasUnsavedForm=false;closeUserMenu();showAuth();}
 catch(error){notify(error.message);}
}
function closeUserMenu(){document.getElementById('account-user-menu').hidden=true;document.getElementById('user-menu-toggle').setAttribute('aria-expanded','false');}
// Grade point lookup is defined before rendering or accepting edits.
function getPoints(grade) { return ({'A+':4.3,'A0':4,'A-':3.7,'B+':3.3,'B0':3,'B-':2.7,'C+':2.3,'C0':2,'C-':1.7,'D+':1.3,'D0':1,'D-':.7,'F':0,'S':null,'U':null})[grade]; }
const gradePoints = Object.fromEntries(['A+','A0','A-','B+','B0','B-','C+','C0','C-','D+','D0','D-','F','S','U'].map(g=>[g,getPoints(g)]));
const navItems = [{id:'profile',label:'나의 정보',icon:'user'},{id:'simulation',label:'졸업 시뮬레이션',icon:'chart'},{id:'grades',label:'나의 학기',icon:'book'},{id:'department',label:'지학과 소개',icon:'cap'}];
function notify(message) { const el=document.getElementById('toast');el.textContent=message;el.classList.add('visible');clearTimeout(notify.timer);notify.timer=setTimeout(()=>el.classList.remove('visible'),3500); }
function save(){
 syncCurrentTerm();hasUnsavedForm=false;
 return accountClient.save({profile:state.profile,grades:state.grades,audit:state.audit,isSampleData:false}).catch(error=>{notify(error.message);return false;});
}
function updateUser(){document.getElementById('user-name').textContent=state.profile.name||accountClient.session?.username||'';}
function heading(title,extra=''){return `<div class="page-heading"><h1>${title}</h1>${extra}</div>`;}

function stat(label,value,unit,foot,ico,color=''){return `<article class="stat-card"><div class="stat-card-head"><span>${label}</span><span class="stat-icon ${color}">${icon(ico)}</span></div><div class="stat-value">${value}<small>${unit}</small></div>${foot?`<div class="stat-foot">${foot}</div>`:''}</article>`;}

function simulationView(){return GraduationUI.simulation(state,{icon,heading,stat});}
function profileView(){return GraduationUI.profile(state,{icon,heading,stat});}
function gradesView(){return GraduationUI.grades(state,{icon,heading,stat});}
function departmentView(){return DepartmentIntro.view(state,{heading},{compact:matchMedia('(max-width:760px)').matches});}
function render(){if(!accountClient.session){showAuth();return;}syncCurrentTerm();let route=location.hash.slice(1)||'simulation';if(!navItems.some(n=>n.id===route)){route='simulation';if(location.hash)history.replaceState(null,'','#simulation');}document.querySelector('.navigation').innerHTML=navItems.map(n=>`<a href="#${n.id}" class="nav-link ${route===n.id?'active':''}" ${route===n.id?'aria-current="page"':''}>${icon(n.icon)}<span>${n.label}</span></a>`).join('');document.title=`${navItems.find(n=>n.id===route).label} · 지학지니`;document.getElementById('main').innerHTML=({profile:profileView,simulation:simulationView,grades:gradesView,department:departmentView})[route]();updateUser();bindEvents();}
function bindEvents(){GraduationUI.bind(state,{save,render,notify});}

// Refresh only the derived field, preserving any unsaved profile edits.
function syncCurrentTerm(){
 GraduationUI.refreshYearChoices(state);
 const term=AcademicCalendar.currentTerm();
 state.profile.semester=term.label;
 const year=document.querySelector('[data-current-year]'),semester=document.querySelector('[data-current-semester]');
 if(year)year.value=`${term.year}학년도`;
 if(semester)semester.value=`${term.semesterLabel}`;
}
let currentTermTimer,lastCalendarCheck=0;
async function refreshCalendar(){
 if(Date.now()-lastCalendarCheck<3600000)return;
 lastCalendarCheck=Date.now();
 try{
  const response=await fetch('./data/academic-calendar.json',{cache:'no-store'});
  if(!response.ok)return;
  const data=await response.json();
  if(!Array.isArray(data.periods)||!data.periods.length||!data.periods.every(p=>Number.isInteger(p.year)&&['summer','winter'].includes(p.semester)&&/^\d{4}-\d{2}-\d{2}$/.test(p.start)&&/^\d{4}-\d{2}-\d{2}$/.test(p.end)&&p.start<=p.end))return;
  globalThis.SNUAcademicCalendarData=data;
  syncCurrentTerm();
 }catch{/* Keep the bundled official calendar when offline. */}
}
let lastProgramCheck=0;
function renderDatabaseUpdated(){
 const value=globalThis.SNUDatabaseMetadata?.updatedAt,date=new Date(value);
 const valid=typeof value==='string'&&Number.isFinite(date.getTime());
 const parts=valid?Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(p=>[p.type,p.value])):null;
 document.querySelectorAll('[data-database-updated]').forEach(el=>{
  el.textContent=parts?`${parts.year}.${parts.month}.${parts.day}`:'업데이트 날짜 확인 중';
  if(valid)el.dateTime=value;
 });
}
let lastDatabaseCheck=0;
async function refreshDatabaseMetadata(){
 renderDatabaseUpdated();
 if(Date.now()-lastDatabaseCheck<3600000)return;lastDatabaseCheck=Date.now();
 try{
  const response=await fetch('./data/database-metadata.json',{cache:'no-store'});
  if(!response.ok)return;
  const data=await response.json();
  if(data.schemaVersion!==1||typeof data.updatedAt!=='string'||!Number.isFinite(Date.parse(data.updatedAt)))return;
  globalThis.SNUDatabaseMetadata=data;renderDatabaseUpdated();
 }catch{/* Keep the bundled timestamp offline. */}
}
async function refreshProgramCatalog(){
 if(Date.now()-lastProgramCheck<3600000)return;
 lastProgramCheck=Date.now();
 try{
  const response=await fetch('./data/program-catalog.json',{cache:'no-store'});
  if(!response.ok)return;
  const data=await response.json();
  if(data.schemaVersion!==1||!Array.isArray(data.items)||data.items.length<80||!data.items.every(p=>['college','department','major','name'].every(k=>typeof p[k]==='string'&&p[k].length>0&&p[k].length<=200)))return;
  globalThis.SNUProgramCatalog=data;
  GraduationUI.refreshProgramChoices(state);
 }catch{/* Keep the last bundled directory while offline. */}
}
function watchCurrentTerm(){
 clearTimeout(currentTermTimer);
 if(document.hidden)return; // visibilitychange resumes checks before the screen is used.
 refreshDatabaseMetadata();
 SourceNotices.refresh();
 SiteNotices.refresh();
 refreshCalendar();
 refreshProgramCatalog();
 syncCurrentTerm();
 // Recheck at every minute boundary, including midnight in Korea.
 currentTermTimer=setTimeout(watchCurrentTerm,60000-Date.now()%60000);
}
window.addEventListener('focus',watchCurrentTerm);
window.addEventListener('maintenanceended',watchCurrentTerm);
window.addEventListener('mobilelayoutchange',()=>{if(accountClient.session&&location.hash==='#department')render();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)watchCurrentTerm();});
watchCurrentTerm();

document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon);});
document.querySelector('.skip-link').addEventListener('click',event=>{event.preventDefault();document.getElementById('main').focus();});
window.addEventListener('hashchange',()=>{render();window.scrollTo({top:0,behavior:'instant'});document.getElementById('main').focus({preventScroll:true});});
document.getElementById('user-menu-toggle').onclick=()=>{const menu=document.getElementById('account-user-menu');menu.hidden=!menu.hidden;document.getElementById('user-menu-toggle').setAttribute('aria-expanded',String(!menu.hidden));};
 document.addEventListener('click',event=>{if(!event.target.closest('.account-user-area'))closeUserMenu();});
 document.addEventListener('keydown',event=>{if(event.key==='Escape')closeUserMenu();});
 document.getElementById('account-logout').onclick=leaveAccount;
 document.getElementById('account-open-delete').onclick=()=>{closeUserMenu();document.getElementById('account-delete-form').reset();document.getElementById('account-delete-error').textContent='';document.getElementById('account-delete-dialog').showModal();};
 document.getElementById('account-cancel-delete').onclick=()=>document.getElementById('account-delete-dialog').close();
 document.getElementById('account-delete-form').onsubmit=async event=>{
  event.preventDefault();const button=event.currentTarget.querySelector('[type=submit]');if(button.disabled)return;button.disabled=true;
  try{await accountClient.deleteAccount(new FormData(event.currentTarget).get('deletePassword'));document.getElementById('account-delete-dialog').close();state=AccountUI.emptyState(2020);GraduationUI.resetSession();authMode='login';showAuth();notify('계정을 삭제했어요.');}
  catch(error){document.getElementById('account-delete-error').textContent=error.message;}
  finally{button.disabled=false;}
 };
 document.getElementById('account-sync-status').onclick=showSyncConflict;
 for(const [id,useLocal] of [['account-use-local',true],['account-use-server',false]])document.getElementById(id).onclick=async event=>{
  event.currentTarget.disabled=true;try{const value=await accountClient.resolveConflict(useLocal);if(value){state=normalizeAccountState(value);GraduationUI.resetSession();render();}if(!accountClient.conflict)document.getElementById('account-sync-conflict').close();}catch(error){notify(error.message);}finally{event.target.disabled=false;}
 };
 document.addEventListener('input',event=>{if(event.target.closest('#main form'))hasUnsavedForm=true;});
 window.addEventListener('online',()=>accountClient.poll());
 setInterval(()=>{if(!document.hidden&&!hasUnsavedForm)accountClient.poll();},30000);
 showAuth();
 accountClient.restoreRemembered().then(value=>{if(value){state=normalizeAccountState(value);GraduationUI.resetSession();document.body.classList.remove('auth-open');document.getElementById('account-auth-screen').innerHTML='';render();if(accountClient.conflict)showSyncConflict();}});
