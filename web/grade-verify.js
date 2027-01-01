(function(root){
 'use strict';
 const T=root.Transcript;
 const endpoint='https://snuese-verify.pluto030503.workers.dev/verify';
 const badLayout='과목과 성적 칸을 안전하게 분리하기 어려워요. 검증을 끄고 기기에서만 읽어 주세요.';
 const normalize=s=>String(s).normalize('NFKC').replace(/\s/g,'');
 let active;
 function canvas(width,height){
  const c=document.createElement('canvas');c.width=width;c.height=height;
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);return c;
 }
 function clear(c){c.width=c.height=0;}
 function dispose(cells){for(const row of cells.splice(0)){clear(row.left);clear(row.right);}}
 async function pdfPage(page,items,cells){
  const years=items.filter(v=>v.x>=35&&v.x<=45&&/^20\d\d$/.test(v.str)).sort((a,b)=>b.y-a.y);
  if(!years.length)return;
  const view=page.getViewport({scale:3});
  if(view.width!==2526||view.height!==1785||cells.length+years.length>120)throw Error(badLayout);
  const c=canvas(view.width,view.height);
  try{
   await page.render({canvasContext:c.getContext('2d'),viewport:view,annotationMode:0}).promise;
   for(const {y,str} of years){
    const fields=items.filter(v=>Math.abs(v.y-y)<2.5&&v.str.trim());
    const code=fields.find(v=>v.x>=108&&v.x<135)?.str.trim();
    const mark=fields.find(v=>v.x>247&&v.x<279)?.str.trim();
    if(!code||!mark||y<20||y>510||!fields.some(v=>v.x>=320&&v.x<375&&/^(교양|전필|전선|교직|일선)$/.test(v.str.trim())))throw Error(badLayout);
    const left=canvas(1200,68),right=canvas(160,68),top=Math.round(595-y-4)-10;
    const draw=(dest,x,end,offset)=>dest.getContext('2d').drawImage(c,3*x,3*top,3*(end-x),60,offset,3,3*(end-x),60);
    // Long codes are visibly clipped by the printed PDF grid. Restore the exact text-layer code only.
    if(/^[A-Z]\d{4}\.\d{6}$/.test(code)){
     const ctx=left.getContext('2d');ctx.font='23px monospace';ctx.fillStyle='#111';ctx.fillText(code,2,43,165);
     draw(left,165,247,176);
    }else draw(left,116,247,5);
    draw(left,322,378,450);draw(left,536,706,635);
    draw(right,247,280,30);cells.push({left,right,code,mark,year:str});
   }
  }finally{clear(c);}
 }
 async function screenshot(file){
  if(file.size>20*1024*1024||!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error(badLayout);
  const image=await createImageBitmap(file),cells=[];
  let c;
  try{
   if(image.width*image.height>24000000||image.width<320||image.height/image.width>5)throw Error(badLayout);
   c=canvas(1320,Math.round(image.height*1320/image.width));
   const ctx=c.getContext('2d');ctx.drawImage(image,0,0,c.width,c.height);
   const data=ctx.getImageData(0,0,c.width,c.height).data,S=root.ScreenshotImport;
   const bands=S.tableBands(data,c.width,c.height),rows=S.gradeRows(data,c.width,bands);
   if(rows.length>24||!rows.length)throw Error(badLayout);
   const max=Math.max(...rows.map(r=>r.height));
   if(max>360)throw Error(badLayout);
   for(const {top,height} of rows){
    // Require the SNU mark-column separator and keep both sides at uniform height.
    let border=0;
    for(let y=top;y<top+height;y++){
     for(let x=1023;x<=1032;x++){
      const k=(y*c.width+x)*4;
      if(data[k]>150&&data[k]<242&&data[k+2]>=data[k]){border++;break;}
     }
    }
    if(border<height*.75)throw Error(badLayout);
    const left=canvas(990,max+8),right=canvas(255,max+8);
    left.getContext('2d').drawImage(c,45,top,974,height,6,4,974,height);
    const rc=right.getContext('2d'),ink=ctx.getImageData(1036,top,234,height);
    for(let j=0;j<ink.data.length;j+=4){
     const d=ink.data;
     if(d[j]-Math.max(d[j+1],d[j+2])<=35)d[j]=d[j+1]=d[j+2]=255;
    }
    rc.putImageData(ink,10,Math.floor((max-height)/2)+4);
    cells.push({left,right});
   }
   return cells;
  }catch(e){dispose(cells);throw e;}finally{image.close();if(c)clear(c);}
 }
 function shuffle(n,derange=false){
  if(n<2)throw Error(badLayout);
  const a=Array.from({length:n},(_,i)=>i);
  do{
   const r=crypto.getRandomValues(new Uint32Array(n));
   for(let i=n-1;i>0;i--){const j=r[i]%(i+1);[a[i],a[j]]=[a[j],a[i]];}
  }while(derange&&a.some((x,i)=>x===i));
  return a;
 }
 function batches(cells,side){
  const ids=shuffle(cells.length),out=[];
  while(ids.length){
   const h=cells[0][side].height,limit=Math.min(12,Math.floor(3000/h));
   const group=ids.splice(0,Math.min(limit,Math.ceil(ids.length/Math.ceil(ids.length/limit))));
   const order=shuffle(group.length,true);
   function tile(indices){
    const c=canvas(cells[0][side].width,h*group.length),ctx=c.getContext('2d');
    indices.forEach((id,i)=>ctx.drawImage(cells[id][side],0,i*h));
    const image=c.toDataURL('image/png').split(',')[1];clear(c);return image;
   }
   const second=[];order.forEach((v,i)=>second[v]=group[i]);
   out.push({group,order,images:[tile(group),tile(second)]});
  }
  return out;
 }
 function decide(kind,left,right,original,term,catalog,existing){
  const courses=[],skipped=[],seen=new Map(),candidates=[];
  for(let i=0;i<left.length;i++){
   const row=left[i],old=original?.[i],mark=right[i],t=old?.term||term;
   const label=old?t+' · '+old.name:(i+1)+'번째 행'+(row?' · '+row[0]:'');
   if(!row||!mark){skipped.push(label+' — 두 판독이 다르거나 검증에 실패했어요.');continue;}
   const [name,code,sub,credits,type]=row,courseType=T.normalizeType(type);
   const grade=mark==='※'?'':mark;
   if(!T.grades.includes(grade)&&mark!=='※'||!['교양','전필','전선','교직','일선'].includes(type)||
    old&&(old.code!==code||normalize(old.name)!==normalize(name)||old.subtitle!==sub||old.credits!==credits||old.grade!==grade||old.courseType!==courseType)){
    skipped.push(label+' — 원문과 달라요.');continue;
   }
   const matches=(catalog.get(t)||[]).filter(c=>c.code===code&&normalize(c.name)===normalize(name)&&c.credits===credits&&(kind==='pdf'||c.section===sub));
   const key=t+'|'+code;
   if(!matches.length||kind==='shot'&&matches.length!==1){skipped.push(label+' — 수강편람과 대조하지 못했어요.');continue;}
   const prior=existing.filter(c=>c.term===t&&(c.code===code||!c.code&&normalize(c.name)===normalize(name)));
   if(prior.length>1||prior.some(c=>c.code!==code||normalize(c.name)!==normalize(name)||c.grade&&c.grade!==grade||c.credits!==credits)){
    skipped.push(label+' — 기존 기록과 달라요.');continue;
   }
   seen.set(key,(seen.get(key)||0)+1);
   candidates.push({label,key,course:old||{id:'screenshot-'+t+'-'+code+'-'+sub,term:t,code,name:matches[0].name,subtitle:sub,credits,courseType,category:T.category(courseType),grade,pending:!grade,transcriptKey:key+'|'+sub,provider:'unknown',assignments:[],englishTaught:null,ocrCatalogMatched:true}});
  }
  for(const {label,key,course} of candidates){
   if(seen.get(key)>1)skipped.push(label+' — 중복 과목이에요.');
   else courses.push(course);
  }
  return {courses,skipped};
 }
 function dialog(title,note,images,lines,ok,signal){
  return new Promise(resolve=>{
   const el=document.createElement('dialog');el.className='verify-dialog';el.setAttribute('aria-label',title);
   function add(tag,text){const node=document.createElement(tag);node.textContent=text;el.append(node);return node;}
   add('h2',title);add('p',note);
   for(const [caption,list] of images){
    add('h3',caption);
    for(const b of list){const pane=add('div','');pane.className='verify-image';const img=document.createElement('img');pane.append(img);img.alt=caption;img.src='data:image/png;base64,'+b.images[0];}
   }
   for(const line of lines)add('p',line);
   const stop=()=>el.close();
   const cancel=add('button',ok?'취소':'닫기');cancel.className='secondary-button';cancel.onclick=stop;
   if(ok){const next=add('button',ok);next.className='primary-button';next.onclick=()=>el.close('yes');}
   el.onclose=()=>{signal.removeEventListener('abort',stop);el.remove();resolve(el.returnValue==='yes'&&!signal.aborted);};
   document.body.append(el);el.showModal();signal.addEventListener('abort',stop,{once:true});
  });
 }
 async function run({kind,cells,original,term,existing}){
  const consent=document.getElementById('verify-grades');
  if(!consent?.checked)return null;
  const n=cells.length;
  if(n<3)throw Error('한두 과목은 성적을 추측하기 쉬워 외부 검증을 하지 않아요. 검증을 끄고 기기에서 읽어 주세요.');
  if(kind==='pdf'&&(n!==original.length||cells.some((v,i)=>v.code!==original[i].code||v.year!==original[i].term.slice(0,4)||v.mark!==(original[i].grade||'※'))))throw Error(badLayout);
  const control=new AbortController(),{signal}=control;active=control;
  const left=batches(cells,'left'),right=batches(cells,'right');dispose(cells);
  try{
   if(!await dialog('보낼 이미지 확인','이미지를 좌우로 밀어 확인하고 이름이나 학번이 보이면 취소하세요. 지학지니 검증 서버에서 로그인 상태를 확인하고, 아래 두 열을 따로 Cloudflare AI에 보냅니다. 각 열은 순서를 바꿔 한 번 더 읽어요. 학기와 두 열의 연결 정보는 기기에 남아요. PDF의 잘린 과목 코드는 문서 안의 글자로 표시해요.',[['과목 정보',left],['성적',right]],[],'동의하고 검증',signal))return null;
   const catalog=new Map();
   for(const t of new Set(original?.map(c=>c.term)||[term])){signal.throwIfAborted();catalog.set(t,await T.load(t).catch(()=>[]));}
   async function column(groups,type){
    const out=Array(n).fill(null);
    for(const {group,order,images} of groups){
     signal.throwIfAborted();
     await root.AccountService.refreshToken();
     signal.throwIfAborted();
     try{
     if(!consent.isConnected||!consent.checked)throw Error('동의가 해제되어 분석을 중단했어요.');
     const r=await fetch(endpoint,{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
      signal:AbortSignal.any([signal,AbortSignal.timeout(100000)]),headers:{'Content-Type':'application/json',Authorization:'Bearer '+root.AccountService.session.access_token},
      body:JSON.stringify({kind:type,order,images})});
     if(r.status===503)continue;
     if(!r.ok)throw Error('외부 검증을 완료하지 못했어요. 잠시 뒤 다시 시도하거나 검증을 끄고 기기에서 읽어 주세요.');
     const {rows}=await r.json();
     if(Array.isArray(rows)&&rows.length===group.length)group.forEach((id,i)=>out[id]=rows[i]);
     }catch(error){if(signal.aborted||error.name!=='TimeoutError')throw error;}
    }
    return out;
   }
   const a=await column(left,kind);
   const b=a.some(Boolean)?await column(right,'grade'):Array(n).fill(null);
   signal.throwIfAborted();
   const result=decide(kind,a,b,original,term,catalog,existing);
   const count=result.courses.length;
   if(!await dialog('일치 '+count+'과목 · 제외 '+result.skipped.length+'과목','제외한 과목은 기존 기록을 유지해요. 같은 오독이 반복될 수 있으니 원본과 비교해 주세요.',[],
    [...result.skipped,...result.courses.map(c=>'✓ '+c.term+' · '+c.name+' · '+c.credits+'학점 · '+(c.grade||'미확정'))],
    count?(kind==='pdf'?'일치한 과목만 반영':'일치한 과목 확인'):null,signal))return null;
   return result;
  }finally{if(active===control)active=null;left.length=right.length=0;}
 }
 root.GradeVerify={run,screenshot,pdfPage,dispose,decide,batches,cancel:()=>active?.abort()};
})(globalThis);

