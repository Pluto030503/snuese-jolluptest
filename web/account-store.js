(function(root){
 'use strict';
 const C=root.AccountCrypto||(typeof require==='function'?require('./account-crypto.js'):null);
 class CipherCache{
  async db(){return new Promise((resolve,reject)=>{const r=indexedDB.open('snu-encrypted-accounts-v1',2);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('snapshots'))r.result.createObjectStore('snapshots');if(!r.result.objectStoreNames.contains('session'))r.result.createObjectStore('session');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(new Error('브라우저 저장 공간을 열지 못했어요.'));});}
  async run(mode,key,value){const db=await this.db();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('snapshots',mode),store=tx.objectStore('snapshots');const r=mode==='readonly'?store.get(key):value===undefined?store.delete(key):store.put(value,key);tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(new Error('브라우저에 암호화 기록을 저장하지 못했어요.'));});}finally{db.close();}}
  get(key){return this.run('readonly',key);}put(key,value){return this.run('readwrite',key,value);}delete(key){return this.run('readwrite',key);}
  async session(mode,value){const db=await this.db();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('session',mode),store=tx.objectStore('session'),r=mode==='readonly'?store.get('active'):value===undefined?store.delete('active'):store.put(value,'active');tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(new Error('로그인 유지 정보를 저장하지 못했어요.'));});}finally{db.close();}}
 }
 class Client{
  constructor(config,options={}){this.config=config;this.fetch=options.fetch||root.fetch.bind(root);this.cache=options.cache||new CipherCache();this.onStatus=options.onStatus||(()=>{});this.onRemote=options.onRemote||(()=>{});this.onConflict=options.onConflict||(()=>{});this.session=null;this.queue=Promise.resolve();this.pending=0;this.dirty=false;this.conflict=null;}
  get configured(){
   const local=this.config.developmentMode===true&&/^http:\/\/127\.0\.0\.1:\d+$/.test(this.config.url)&&root.location?.hostname==='127.0.0.1';
   const key=this.config.publishableKey||'';let safeKey=key.startsWith('sb_publishable_');
   if(!safeKey){try{safeKey=JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='anon';}catch{/* Secret keys must never be accepted by browser configuration. */}}
   return (/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(this.config.url)||local)&&safeKey;
  }
  requireConfig(){if(!this.configured)throw new Error('아직 계정 서버가 연결되지 않았어요. 연결 설정 후 사용할 수 있어요.');}
  async request(path,{method='GET',body,auth=true,headers={}}={}){
   this.requireConfig();if(auth)await this.refreshToken();
   let response;
   try{response=await this.fetch(this.config.url+path,{method,...(typeof AbortSignal!=='undefined'&&AbortSignal.timeout?{signal:AbortSignal.timeout(20000)}:{}),headers:{apikey:this.config.publishableKey,...(auth?{Authorization:'Bearer '+this.session.access_token}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});}
   catch{throw new Error('서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.');}
   const data=await response.json().catch(()=>null);
   if(!response.ok){const error=new Error(data?.message||data?.msg||data?.error_description||'요청을 처리하지 못했어요.');error.status=response.status;throw error;}
   return data;
  }
  async refreshToken(){
   if(!this.session)throw new Error('다시 로그인해 주세요.');
   if(Date.now()<this.session.expiresAt-60000)return;
   if(!this.refreshing){const session=this.session;this.refreshing=(async()=>{const data=await this.request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:session.refresh_token},auth:false});if(this.session!==session)throw new Error('로그인 상태가 바뀌었어요. 다시 시도해 주세요.');Object.assign(session,data,{expiresAt:Date.now()+data.expires_in*1000});})().finally(()=>{this.refreshing=null;});}
   await this.refreshing;if(this.session?.remember)await this.cache.session?.('readwrite',this.session);
  }
  async authenticate(year,id,password,signup,emptyState,remember=false){
   this.requireConfig();if(signup)C.assertSignupId(id);let identity,token;
   const last=Number(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric'}).format(new Date()))+1;
   const attempts=signup?[null]:[null,...Array.from({length:last-2019},(_,i)=>2020+i)];
   for(const candidate of attempts){const next=await C.credentials(candidate,id,password);try{if(signup)await this.request('/functions/v1/accounts',{method:'POST',auth:false,body:{action:'register',lookup:next.lookup,authSecret:next.authSecret,username:next.username}});token=await this.request('/auth/v1/token?grant_type=password',{method:'POST',auth:false,body:{email:next.lookup+'@accounts.invalid',password:next.authSecret}});identity=next;break;}catch(error){if(signup||!(error.status===400||error.status===401))throw error;}}
   if(!token)throw new Error('아이디 또는 비밀번호를 확인해 주세요.');
   this.session={...token,...identity,authSecret:undefined,expiresAt:Date.now()+token.expires_in*1000,revision:0,remember:!!remember,legacy:identity.year!==null};
   try{
    const rows=await this.request('/rest/v1/account_records?select=encrypted_payload,revision');let state;
    if(rows.length){this.session.revision=rows[0].revision;state=await C.decrypt(rows[0].encrypted_payload,this.session);}
    else{
     state=emptyState(identity.year);const cipher=await C.encrypt(state,this.session);
     const created=await this.request('/rest/v1/account_records',{method:'POST',body:{user_id:token.user.id,encrypted_payload:cipher},headers:{Prefer:'return=representation'}});
     this.session.revision=created[0].revision;
    }
    const cached=await this.cache.get(identity.lookup);
    this.dirty=false;this.conflict=null;
    if(cached?.dirty){
     if(cached.baseRevision===this.session.revision){state=await C.decrypt(cached.payload,this.session);this.dirty=true;}
     else{this.conflict={remote:state,local:await C.decrypt(cached.payload,this.session),remoteRevision:this.session.revision};this.dirty=true;}
    }
    if(!cached?.dirty)await this.cache.put(identity.lookup,{payload:await C.encrypt(state,this.session),baseRevision:this.session.revision,dirty:false});
    this.onStatus(this.conflict?'conflict':this.dirty?'offline':'saved');if(this.session.remember)await this.cache.session?.('readwrite',this.session);else await this.cache.session?.('readwrite');return state;
   }catch(error){this.session=null;throw error;}
  }
  async restoreRemembered(){
   this.requireConfig();let saved;try{saved=await this.cache.session?.('readonly');}catch{return null;}if(!saved)return null;this.session={...saved};
   try{await this.refreshToken();const rows=await this.request('/rest/v1/account_records?select=encrypted_payload,revision');if(!rows.length)throw new Error('계정을 찾지 못했어요.');this.session.revision=rows[0].revision;const state=await C.decrypt(rows[0].encrypted_payload,this.session);const cached=await this.cache.get(this.session.lookup);this.dirty=false;this.conflict=null;if(cached?.dirty){this.conflict={remote:state,local:await C.decrypt(cached.payload,this.session),remoteRevision:this.session.revision};this.dirty=true;}this.onStatus(this.conflict?'conflict':'saved');return state;}catch(error){this.session=null;if(error.status===400||error.status===401)await this.cache.session?.('readwrite');return null;}
  }
  async save(value){
   if(!this.session)throw new Error('다시 로그인해 주세요.');
   const snapshot=JSON.parse(JSON.stringify(value)),session=this.session;this.pending++;this.onStatus('saving');
   const job=this.queue.catch(()=>{}).then(async()=>{
    if(this.session!==session)return false;
    const payload=await C.encrypt(snapshot,session);this.dirty=true;
    await this.cache.put(session.lookup,{payload,baseRevision:session.revision,dirty:true});
    if(this.conflict){this.conflict.local=snapshot;this.onStatus('conflict');return false;}
    return this.push(payload);
   }).catch(error=>{this.onStatus('offline',error.message);return false;}).finally(()=>{this.pending--;});
   this.queue=job;return job;
  }
  async push(payload){
   const session=this.session;
   const rows=await this.request('/rest/v1/account_records?user_id=eq.'+encodeURIComponent(session.user.id)+'&revision=eq.'+session.revision,{method:'PATCH',body:{encrypted_payload:payload},headers:{Prefer:'return=representation'}});
   if(!rows.length){const latest=await this.request('/rest/v1/account_records?select=encrypted_payload,revision');if(!latest.length)throw new Error('계정을 찾지 못했어요. 다시 로그인해 주세요.');this.conflict={remote:await C.decrypt(latest[0].encrypted_payload,session),local:await C.decrypt(payload,session),remoteRevision:latest[0].revision};this.onStatus('conflict');this.onConflict(this.conflict);return false;}
   session.revision=rows[0].revision;
   await this.cache.put(session.lookup,{payload,baseRevision:session.revision,dirty:false});this.dirty=false;this.onStatus('saved');return true;
  }
  async poll(){
   if(!this.session||this.pending||this.conflict||this.polling)return;
   this.polling=true;
   try{
    if(this.dirty){const cached=await this.cache.get(this.session.lookup);if(cached?.dirty)await this.push(cached.payload);return;}
    const session=this.session,versions=await this.request('/rest/v1/account_records?select=revision');
    if(this.session!==session||this.pending||this.dirty||!versions.length||versions[0].revision===session.revision)return;
    const rows=await this.request('/rest/v1/account_records?select=encrypted_payload,revision');
    if(this.session!==session||this.pending||this.dirty||!rows.length||rows[0].revision===session.revision)return;
    const state=await C.decrypt(rows[0].encrypted_payload,session);
    if(this.session!==session||this.pending||this.dirty)return;
    // The server already has this clean snapshot. Avoid racing an offline dirty-cache write.
    this.onRemote(state);session.revision=rows[0].revision;this.onStatus('saved');
   }catch(error){this.onStatus('offline',error.message);}finally{this.polling=false;}
  }
  async resolveConflict(useLocal){
   if(!this.conflict)return null;
   const value=this.conflict,session=this.session;this.conflict=null;session.revision=value.remoteRevision;
   if(useLocal){await this.save(value.local);return value.local;}
   await this.cache.put(session.lookup,{payload:await C.encrypt(value.remote,session),baseRevision:session.revision,dirty:false});this.dirty=false;this.onStatus('saved');return value.remote;
  }
  async logout(){await this.queue;if(this.dirty)throw new Error('아직 서버에 반영되지 않은 수정이 있어요. 연결 후 저장을 마치거나, 충돌을 먼저 해결해 주세요.');try{await this.request('/auth/v1/logout?scope=local',{method:'POST'});}catch{/* Releasing local keys still signs out this browser. */}await this.cache.session?.('readwrite');this.session=null;this.conflict=null;}
  async deleteAccount(password){
   await this.queue;const session=this.session;if(!session)throw new Error('다시 로그인해 주세요.');
   const check=await C.credentials(session.year,session.username,password);
   await this.request('/functions/v1/accounts',{method:'POST',body:{action:'delete',authSecret:check.authSecret}});
   try{await this.cache.delete(session.lookup);await this.cache.session?.('readwrite');}finally{this.session=null;this.dirty=false;this.conflict=null;}
  }
 }
 root.CloudAccounts={Client,CipherCache};if(typeof module==='object'&&module.exports)module.exports={Client,CipherCache};
})(globalThis);
