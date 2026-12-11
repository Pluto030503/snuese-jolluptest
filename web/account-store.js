(function(root){
 'use strict';
 const C=root.AccountCrypto||(typeof require==='function'?require('./account-crypto.js'):null);
 class CipherCache{
  async db(){return new Promise((resolve,reject)=>{const r=indexedDB.open('snu-encrypted-accounts-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('snapshots');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(new Error('브라우저 저장 공간을 열지 못했어요.'));});}
  async run(mode,key,value){const db=await this.db();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('snapshots',mode),store=tx.objectStore('snapshots');const r=mode==='readonly'?store.get(key):value===undefined?store.delete(key):store.put(value,key);tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(new Error('브라우저에 암호화 기록을 저장하지 못했어요.'));});}finally{db.close();}}
  get(key){return this.run('readonly',key);}put(key,value){return this.run('readwrite',key,value);}delete(key){return this.run('readwrite',key);}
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
   try{response=await this.fetch(this.config.url+path,{method,headers:{apikey:this.config.publishableKey,...(auth?{Authorization:'Bearer '+this.session.access_token}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});}
   catch{throw new Error('서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.');}
   const data=await response.json().catch(()=>null);
   if(!response.ok){const error=new Error(data?.message||data?.msg||data?.error_description||'요청을 처리하지 못했어요.');error.status=response.status;throw error;}
   return data;
  }
  async refreshToken(){
   if(!this.session)throw new Error('다시 로그인해 주세요.');
   if(Date.now()<this.session.expiresAt-60000)return;
   if(!this.refreshing)this.refreshing=(async()=>{const data=await this.request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:this.session.refresh_token},auth:false});Object.assign(this.session,data,{expiresAt:Date.now()+data.expires_in*1000});})().finally(()=>{this.refreshing=null;});
   await this.refreshing;
  }
  async authenticate(year,id,password,signup,emptyState){
   this.requireConfig();const identity=await C.credentials(year,id,password);
   if(signup)await this.request('/functions/v1/accounts',{method:'POST',auth:false,body:{action:'register',lookup:identity.lookup,authSecret:identity.authSecret}});
   let token;
   try{token=await this.request('/auth/v1/token?grant_type=password',{method:'POST',auth:false,body:{email:identity.lookup+'@accounts.invalid',password:identity.authSecret}});}
   catch(error){if(error.status===400||error.status===401)throw new Error('입학년도·아이디·비밀번호를 확인해 주세요.');throw error;}
   this.session={...token,...identity,authSecret:undefined,expiresAt:Date.now()+token.expires_in*1000,revision:0};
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
    this.onStatus(this.conflict?'conflict':this.dirty?'offline':'saved');return state;
   }catch(error){this.session=null;throw error;}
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
   if(!this.session||this.pending||this.conflict)return;
   try{
    if(this.dirty){const cached=await this.cache.get(this.session.lookup);if(cached?.dirty)await this.push(cached.payload);return;}
    const session=this.session,rows=await this.request('/rest/v1/account_records?select=encrypted_payload,revision');
    if(this.session!==session||this.pending||this.dirty||!rows.length||rows[0].revision===session.revision)return;
    const state=await C.decrypt(rows[0].encrypted_payload,session);session.revision=rows[0].revision;
    await this.cache.put(session.lookup,{payload:rows[0].encrypted_payload,baseRevision:session.revision,dirty:false});this.onRemote(state);this.onStatus('saved');
   }catch(error){this.onStatus('offline',error.message);}
  }
  async resolveConflict(useLocal){
   if(!this.conflict)return null;
   const value=this.conflict,session=this.session;this.conflict=null;session.revision=value.remoteRevision;
   if(useLocal){await this.save(value.local);return value.local;}
   await this.cache.put(session.lookup,{payload:await C.encrypt(value.remote,session),baseRevision:session.revision,dirty:false});this.dirty=false;this.onStatus('saved');return value.remote;
  }
  async logout(){await this.queue;if(this.dirty)throw new Error('아직 서버에 반영되지 않은 수정이 있어요. 연결 후 저장을 마치거나, 충돌을 먼저 해결해 주세요.');try{await this.request('/auth/v1/logout?scope=local',{method:'POST'});}catch{/* Releasing local keys still signs out this browser. */}this.session=null;this.conflict=null;}
  async deleteAccount(password){
   await this.queue;const session=this.session;if(!session)throw new Error('다시 로그인해 주세요.');
   const check=await C.credentials(session.year,session.username,password);
   try{await this.request('/auth/v1/token?grant_type=password',{method:'POST',auth:false,body:{email:session.lookup+'@accounts.invalid',password:check.authSecret}});}catch{throw new Error('비밀번호를 확인해 주세요.');}
   await this.request('/functions/v1/accounts',{method:'POST',body:{action:'delete'}});
   try{await this.cache.delete(session.lookup);}finally{this.session=null;this.dirty=false;this.conflict=null;}
  }
  async putDocument(file,analysis){
   const id=crypto.randomUUID(),record={id,name:file.name,size:file.size,addedAt:new Date().toISOString(),analysis,file:C.base64(new Uint8Array(await file.arrayBuffer()))};
   const payload=await C.encrypt(record,this.session),path=this.session.user.id+'/'+id+'.json';
   await this.request('/storage/v1/object/account-documents/'+path,{method:'POST',body:payload});
   return {id,name:file.name,size:file.size,addedAt:record.addedAt,status:analysis.status,pageCount:analysis.pageCount,candidateCount:analysis.requirementCandidates.length,sha256:analysis.sha256,cloud:true};
  }
  async getDocument(id){
   if(!/^[a-f0-9-]{36}$/.test(id))return null;
   const payload=await this.request('/storage/v1/object/authenticated/account-documents/'+this.session.user.id+'/'+id+'.json');
   const record=await C.decrypt(payload,this.session);return {...record,file:new Blob([C.bytes(record.file)],{type:'application/pdf'})};
  }
 }
 root.CloudAccounts={Client,CipherCache};if(typeof module==='object'&&module.exports)module.exports={Client,CipherCache};
})(globalThis);
