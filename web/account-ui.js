(function(root){
 'use strict';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function emptyState(year){return {profile:{name:'',year:Number(year),department:'지구과학교육과',graduation:'',newTeps:null},grades:[],audit:root.GraduationUI.defaultAudit(),isSampleData:false};}
 function login(mode='login',values={}){
  const signup=mode==='signup',last=Number(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric'}).format(new Date()))+1;
  return `<div class="auth-card"><div class="auth-main-image" aria-hidden="true"></div><h1>${signup?'계정 생성':'로그인'}</h1><form id="account-auth-form"><label class="field">입학년도<select name="accountYear" required><option value="">입학년도 선택</option>${Array.from({length:last-2019},(_,i)=>2020+i).map(year=>`<option value="${year}" ${String(values.year)===String(year)?'selected':''}>${year}년</option>`).join('')}</select></label><label class="field">아이디<input name="accountId" value="${esc(values.id||'')}" required minlength="3" maxlength="40" autocomplete="username" autocapitalize="none" spellcheck="false" pattern="[A-Za-z0-9_.\\-]{3,40}" placeholder="영문·숫자 등 3~40자"></label><label class="field">비밀번호<input name="accountPassword" type="password" required minlength="4" maxlength="128" autocomplete="${signup?'new-password':'current-password'}" placeholder="4자 이상 입력해 주세요"></label>${signup?'<p class="auth-password-note">비밀번호는 찾을 수 없으니 기억하기 쉽게 설정해 주세요.</p><p class="auth-retention-note">1년간 로그인하지 않으면 계정과 기록이 삭제돼요.</p>':''}<p id="account-auth-error" class="auth-error" role="alert"></p><button class="primary-button" type="submit">${signup?'계정 생성':'로그인'}</button><button class="secondary-button" id="account-auth-switch" type="button">${signup?'로그인으로 돌아가기':'계정 생성'}</button></form></div>`;
 }
 root.AccountUI={emptyState,login};if(typeof module==='object'&&module.exports)module.exports={emptyState,login};
})(globalThis);
