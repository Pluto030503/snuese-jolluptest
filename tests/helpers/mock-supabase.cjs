// Disposable protocol test double. Never deploy this server or use real accounts here.
class MockSupabase{
 constructor(){this.users=new Map();this.tokens=new Map();this.records=new Map();this.documents=new Map();this.calls=[];this.offline=false;}
 async fetch(url,options={}){
  if(this.offline)throw new Error('offline');
  const u=new URL(url),path=u.pathname,method=options.method||'GET',body=options.body?JSON.parse(options.body):{};
  this.calls.push({path,search:u.search,method,body});const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
  if(path==='/functions/v1/accounts'&&body.action==='register'){
   const email=body.lookup+'@accounts.invalid';if(this.users.has(email))return reply({message:'이미 있는 계정입니다'},409);
   this.users.set(email,{id:crypto.randomUUID(),email,password:body.authSecret});return reply({message:'created'},201);
  }
  if(path==='/auth/v1/token'){
   const user=u.searchParams.get('grant_type')==='refresh_token'?this.tokens.get(body.refresh_token):this.users.get(body.email);
   if(!user||(body.password&&user.password!==body.password))return reply({message:'Invalid login credentials'},400);
   const token=crypto.randomUUID(),refresh=crypto.randomUUID();this.tokens.set(token,user);this.tokens.set(refresh,user);
   return reply({access_token:token,refresh_token:refresh,expires_in:3600,user:{id:user.id}});
  }
  const token=options.headers?.Authorization?.replace(/^Bearer /,''),user=this.tokens.get(token);
  if(!user)return reply({message:'not authenticated'},401);
  if(path==='/auth/v1/logout'){this.tokens.delete(token);return reply({});}
  if(path==='/functions/v1/accounts'&&body.action==='delete'){
   if(body.authSecret!==user.password)return reply({message:'비밀번호를 확인해 주세요.'},401);
   this.users.delete(user.email);this.records.delete(user.id);for(const [key,owner] of this.tokens)if(owner.id===user.id)this.tokens.delete(key);
   for(const key of this.documents.keys())if(key.startsWith(user.id+'/'))this.documents.delete(key);return reply({});
  }
  if(path==='/rest/v1/account_records'){
   if(method==='GET'){
    if(u.searchParams.has('user_id')&&u.searchParams.get('user_id')!=='eq.'+user.id)return reply([]);
    const record=this.records.get(user.id);return reply(record?[u.searchParams.get('select')==='revision'?{revision:record.revision}:record]:[]);
   }
   if(method==='POST'){if(body.user_id!==user.id)return reply({message:'RLS'},403);if(this.records.has(user.id))return reply({message:'duplicate'},409);const row={revision:1,encrypted_payload:body.encrypted_payload};this.records.set(user.id,row);return reply([row],201);}
   if(method==='PATCH'){
    if(u.searchParams.get('user_id')!=='eq.'+user.id)return reply({message:'RLS'},403);
    const previous=this.records.get(user.id);if(!previous||u.searchParams.get('revision')!=='eq.'+previous.revision)return reply([]);
    const next={revision:previous.revision+1,encrypted_payload:body.encrypted_payload};this.records.set(user.id,next);return reply([next]);
   }
  }
  const prefix='/storage/v1/object/',storagePath=path.slice(prefix.length).replace(/^authenticated\//,'').replace(/^account-documents\//,'');
  if(path.startsWith(prefix)){
   if(!storagePath.startsWith(user.id+'/'))return reply({message:'RLS'},403);
   if(method==='POST'){this.documents.set(storagePath,body);return reply({});}
   return this.documents.has(storagePath)?reply(this.documents.get(storagePath)):reply({message:'not found'},404);
  }
  return reply({message:'not found'},404);
 }
}
class MemoryCache{constructor(){this.values=new Map();this.savedSession=null;}async get(key){return this.values.get(key);}async put(key,value){this.values.set(key,structuredClone(value));}async delete(key){this.values.delete(key);}async session(mode,value){if(mode==='readonly')return this.savedSession;if(value===undefined)this.savedSession=null;else this.savedSession=structuredClone(value);}}
module.exports={MockSupabase,MemoryCache};
