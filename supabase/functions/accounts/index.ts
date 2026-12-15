import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

const url=Deno.env.get('SUPABASE_URL')!;
const secret=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if(!secret)throw new Error('Missing server API key');
const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
const origins=(Deno.env.get('ALLOWED_ORIGINS')||'https://pluto030503.github.io,http://127.0.0.1:4173,http://127.0.0.1:4174').split(',').map(s=>s.trim());

Deno.serve(async request=>{
 const origin=request.headers.get('origin')||'';
 const headers={'Access-Control-Allow-Origin':origins.includes(origin)?origin:origins[0],'Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Vary':'Origin','Cache-Control':'no-store'};
 const reply=(status:number,message:string)=>Response.json({message},{status,headers});
 if(!origins.includes(origin))return reply(403,'허용되지 않은 사이트예요.');
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(request.method!=='POST')return reply(405,'지원하지 않는 요청이에요.');
 try{
  if(Number(request.headers.get('content-length')||0)>4096)return reply(413,'요청이 너무 커요.');
  const reader=request.body?.getReader();let text='',size=0;const decoder=new TextDecoder();
  if(reader)for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();return reply(413,'요청이 너무 커요.');}text+=decoder.decode(value,{stream:true});}
  text+=decoder.decode();let body;try{body=JSON.parse(text);}catch{return reply(400,'요청을 확인해 주세요.');}
  if(!body||typeof body!=='object'||Array.isArray(body))return reply(400,'요청을 확인해 주세요.');
  if(body.action==='register'){
   const username=typeof body.username==='string'?body.username.normalize('NFKC').trim().toLowerCase():'';
   if(!/^[a-z0-9_.-]{3,40}$/.test(username))return reply(400,'아이디를 확인해 주세요. 페이지를 새로고침한 뒤 다시 시도해 주세요.');
   if(['admin','administrator','root','superuser'].includes(username))return reply(400,'admin, administrator, root, superuser는 사용할 수 없는 아이디예요.');
   const expected=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('snu-graduation-account-v2\0'+username))),v=>v.toString(16).padStart(2,'0')).join('');
   if(body.lookup!==expected)return reply(400,'계정 정보가 일치하지 않아요.');
   if(!/^[a-f0-9]{64}$/.test(body.lookup)||!/^[a-zA-Z0-9_-]{43}$/.test(body.authSecret))return reply(400,'계정 정보를 확인해 주세요.');
   const ip=request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()||'unknown';
   const seed=new TextEncoder().encode(secret+'|'+ip+'|'+Math.floor(Date.now()/3600000));
   const bucket=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',seed)),v=>v.toString(16).padStart(2,'0')).join('');
   const quota=await admin.rpc('consume_signup_quota',{p_bucket:bucket});
   if(quota.error)return reply(503,'계정 서버 설정을 확인해 주세요.');
   if(!quota.data)return reply(429,'가입 요청이 많아요. 잠시 후 다시 시도해 주세요.');
   // Reserve IDs belonging to the former year-based identity protocol too.
   const legacy=new Set();
   const lastYear=Number(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric'}).format(new Date()))+1;
   for(let year=2020;year<=lastYear;year++)legacy.add(Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('snu-graduation-account-v1\0'+year+'\0'+username))),v=>v.toString(16).padStart(2,'0')).join('')+'@accounts.invalid');
   let complete=false;
   for(let page=1;page<=5;page++){
    const listed=await admin.auth.admin.listUsers({page,perPage:1000});
    if(listed.error)return reply(503,'계정 중복 확인을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.');
    if(listed.data.users.some(user=>legacy.has(user.email||'')))return reply(409,'이미 있는 계정입니다');
    if(listed.data.users.length<1000){complete=true;break;}
   }
   if(!complete)return reply(503,'계정 중복 확인을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.');
   // This is a non-deliverable identifier, not a claimed or verified personal email.
   const {error}=await admin.auth.admin.createUser({email:body.lookup+'@accounts.invalid',password:body.authSecret,email_confirm:true});
   if(error){if(error.code==='email_exists'||/already.*registered|already.*exists/i.test(error.message))return reply(409,'이미 있는 계정입니다');return reply(400,'계정을 만들지 못했어요. 잠시 후 다시 시도해 주세요.');}
   return reply(201,'계정을 만들었어요.');
  }
  if(body.action==='delete'){
   const token=request.headers.get('authorization')?.replace(/^Bearer /,'');
   if(!token)return reply(401,'다시 로그인해 주세요.');
   const {data,error}=await admin.auth.getUser(token);
   if(error||!data.user)return reply(401,'다시 로그인해 주세요.');
   const id=data.user.id;
   if(typeof body.authSecret!=='string'||!/^[a-zA-Z0-9_-]{43}$/.test(body.authSecret))return reply(401,'비밀번호를 확인해 주세요.');
   const verifier=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
   const verified=await verifier.auth.signInWithPassword({email:data.user.email!,password:body.authSecret});
   if(verified.error||verified.data.user?.id!==id)return reply(401,'비밀번호를 확인해 주세요.');
   await verifier.auth.signOut({scope:'local'});
   // Original uploads never enter Storage. Derived data cascades with the account record.
   const removed=await admin.auth.admin.deleteUser(id);
   if(removed.error)return reply(503,'계정 삭제를 완료하지 못했어요. 다시 시도해 주세요.');
   return reply(200,'계정을 삭제했어요.');
  }
  return reply(400,'요청을 확인해 주세요.');
 }catch{return reply(500,'요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.');}
});
