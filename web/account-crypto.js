(function(root){
 'use strict';
 const enc=new TextEncoder(),dec=new TextDecoder();
 const iterations=600000;
 function base64(bytes){let value='';for(let i=0;i<bytes.length;i+=8192)value+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(value);}
 function bytes(value){return Uint8Array.from(atob(value),c=>c.charCodeAt(0));}
 async function hash(value){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(value))),b=>b.toString(16).padStart(2,'0')).join('');}
 function normalizeId(id){return String(id||'').normalize('NFKC').trim().toLowerCase();}
 const reservedIds=['admin','administrator','root','superuser'];
 function assertSignupId(id){if(reservedIds.includes(normalizeId(id)))throw new Error('admin, administrator, root, superuser는 사용할 수 없는 아이디예요.');}
 async function credentials(year,id,password){
  if(typeof id!=='string')throw new Error('아이디를 확인해 주세요.');
  const username=normalizeId(id),last=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric'}).format(new Date());
  if(year!==null&&year!==undefined&&year!==''&&(!Number.isInteger(Number(year))||Number(year)<2020||Number(year)>Number(last)+1))throw new Error('입학년도를 확인해 주세요.');
  if(!/^[a-z0-9_.-]{3,40}$/.test(username))throw new Error('아이디는 영문·숫자·밑줄·점·하이픈으로 3~40자 입력해 주세요.');
  if(typeof password!=='string'||password.length<4||password.length>128)throw new Error('비밀번호는 4~128자로 입력해 주세요.');
  const lookup=await hash(year===null||year===undefined||year===''?'snu-graduation-account-v2\0'+username:'snu-graduation-account-v1\0'+year+'\0'+username);
  const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
  const seed=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode('snu-graduation-kdf-v1\0'+lookup),iterations,hash:'SHA-256'},material,256);
  const hkdf=await crypto.subtle.importKey('raw',seed,'HKDF',false,['deriveKey','deriveBits']);
  const params=label=>({name:'HKDF',hash:'SHA-256',salt:enc.encode(lookup),info:enc.encode(label)});
  const key=await crypto.subtle.deriveKey(params('record-encryption-v1'),hkdf,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  const auth=new Uint8Array(await crypto.subtle.deriveBits(params('account-authentication-v1'),hkdf,256));
  return {year:year===null||year===undefined||year===''?null:Number(year),username,lookup,key,authSecret:base64(auth).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
 }
 async function transform(data,format,compress){
  const stream=new Blob([data]).stream().pipeThrough(compress?new CompressionStream(format):new DecompressionStream(format));
  const reader=stream.getReader(),chunks=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>60*1024*1024){await reader.cancel();throw new Error('저장된 파일이 너무 커요.');}chunks.push(value);}
  const result=new Uint8Array(size);let offset=0;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}return result;
 }
 async function encrypt(value,session){
  let raw=enc.encode(JSON.stringify(value)),compression='none';
  if(typeof CompressionStream!=='undefined'){raw=await transform(raw,'gzip',true);compression='gzip';}
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const data=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('snu-records-v1:'+session.lookup)},session.key,raw));
  return {version:1,compression,iv:base64(iv),data:base64(data)};
 }
 async function decrypt(payload,session){
  if(payload?.version!==1||!['gzip','none'].includes(payload.compression)||typeof payload.iv!=='string'||typeof payload.data!=='string'||payload.data.length>40*1024*1024)throw new Error('저장된 데이터 형식을 확인해 주세요.');
  let raw;
  try{raw=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(payload.iv),additionalData:enc.encode('snu-records-v1:'+session.lookup)},session.key,bytes(payload.data)));}
  catch{throw new Error('기록을 복호화하지 못했어요. 계정 정보와 비밀번호를 확인해 주세요.');}
  if(payload.compression==='gzip')raw=await transform(raw,'gzip',false);
  return JSON.parse(dec.decode(raw));
 }
 const api={credentials,encrypt,decrypt,normalizeId,assertSignupId,base64,bytes,iterations};
 root.AccountCrypto=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
