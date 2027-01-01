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
 // Reassemble wrapped text inside a single SNU table cell. Whitespace between
 // glyphs is preserved, but line breaks within section numbers disappear.
 function courseStrip(ctx,top,height){
  const x=58,w=947,data=ctx.getImageData(x,top,w,height).data;
  const lines=[];
  for(let y=0;y<height;y++){
   let lo=w,hi=-1;
   for(let j=0;j<w;j++){
    const i=(y*w+j)*4;
    if(data[i]<172&&data[i+1]<172&&data[i+2]<172){lo=Math.min(lo,j);hi=j;}
   }
   if(hi<0)continue;
   let line=lines.at(-1);
   if(!line||y-line.end>6){line={lo,hi,start:y,end:y};lines.push(line);}
   line.lo=Math.min(line.lo,lo);line.hi=Math.max(line.hi,hi);line.end=y;
  }
  if(!lines.length||lines.length>5||lines.some(l=>l.end-l.start<10||l.end-l.start>70))throw Error(badLayout);
  const textWidth=lines.reduce((sum,l)=>sum+l.hi-l.lo+7,0);
  const c=canvas(1210,92),dst=c.getContext('2d');
  const scale=Math.min(1.25,1170/textWidth,72/Math.max(...lines.map(l=>l.end-l.start+5)));
  let offset=18;
  for(const l of lines){
   const width=l.hi-l.lo+5,h=l.end-l.start+5;
   dst.drawImage(ctx.canvas,x+l.lo-2,top+l.start-2,width,h,offset,Math.round((92-h*scale)/2),width*scale,h*scale);
   offset+=Math.round((width+2)*scale);
  }
  return c;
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
   // Only the uninterrupted grade table following the four summary fields.
   const start=bands.indexOf(rows[0]);
   if(start<4||!rows.every((r,i)=>r===bands[start+i]))throw Error(badLayout);
   for(const b of bands.slice(start-4,start)){
    const mid=Math.floor(b.top+b.height/2);
    let separator=false;
    for(let x=346;x<358;x++){
     const j=(mid*c.width+x)*4;
     if(data[j]>150&&data[j]<235&&data[j+2]>=data[j])separator=true;
    }
    if(!separator)throw Error(badLayout);
   }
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
    const left=courseStrip(ctx,top,height),right=canvas(255,max+8);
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
 function batches(cells,side,selected=null,cap=6){
  const source=selected||cells.map((_,i)=>i);
  const ids=shuffle(source.length).map(i=>source[i]),out=[];
  while(ids.length){
   const h=cells[0][side].height,limit=Math.min(cap,Math.floor(3000/h));
   const group=ids.splice(0,Math.min(limit,Math.ceil(ids.length/Math.ceil(ids.length/limit))));
   const order=shuffle(group.length,true);
   function tile(indices){
    const c=canvas(cells[0][side].width,h*group.length),ctx=c.getContext('2d');
    indices.forEach((id,i)=>{
     ctx.drawImage(cells[id][side],0,i*h);
     ctx.fillStyle='#a0a0a0';ctx.fillRect(0,(i+1)*h-2,c.width,2);
    });
    const image=c.toDataURL('image/png').split(',')[1];clear(c);return image;
   }
   const second=[];order.forEach((v,i)=>second[v]=group[i]);
   out.push({group,order,images:[tile(group),tile(second)]});
  }
  return out;
 }
 function decide(kind,left,right,original,term,catalog,existing,issues={}){
  const courses=[],skipped=[],seen=new Map(),candidates=[];
  for(let i=0;i<left.length;i++){
   const row=left[i],old=original?.[i],mark=right[i],t=old?.term||term;
   const label=old?t+' · '+old.name:(i+1)+'번째 행'+(row?' · '+row[0]:'');
   if(!row||!mark){
    const column=!row?'과목 정보':'성적',reason=(!row?issues.left:issues.right)?.[i];
    const message={count:'행 수가 맞지 않아요.',format:'글자를 읽지 못했어요.',disagree:'두 번 읽은 값이 달라요.',timeout:'응답 시간이 초과됐어요.',server:'서버에서 응답을 받지 못했어요.'};
    skipped.push(label+' — '+column+' · '+(message[reason]||'확인하지 못했어요.'));continue;
   }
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
 function dialog(title,note,lines,ok,signal){
  return new Promise(resolve=>{
   const el=document.createElement('dialog');el.className='verify-dialog';el.setAttribute('aria-label',title);
   function add(tag,text){const node=document.createElement(tag);node.textContent=text;el.append(node);return node;}
   add('h2',title);add('p',note);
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
  try{
   const catalog=new Map();
   for(const t of new Set(original?.map(c=>c.term)||[term])){
    signal.throwIfAborted();catalog.set(t,await T.load(t).catch(()=>[]));
   }
   if(![...catalog.values()].some(rows=>rows.length))throw Error('수강편람을 불러오지 못했어요. 학기를 확인하고 다시 시도해 주세요.');
   let requests=0;
   const issues={left:[],right:[]};
   async function column(side,type){
    const out=Array(n).fill(null),errors=issues[side];
    async function send(batch){
     signal.throwIfAborted();
     await root.AccountService.refreshToken();
     signal.throwIfAborted();
     if(!consent.isConnected||!consent.checked)throw Error('동의가 해제되어 분석을 중단했어요.');
     const {group,order,images}=batch;
     const fail=reason=>group.forEach(id=>errors[id]=reason);
     requests++;
     try{
      const r=await fetch(endpoint,{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
       signal:AbortSignal.any([signal,AbortSignal.timeout(100000)]),headers:{'Content-Type':'application/json',Authorization:'Bearer '+root.AccountService.session.access_token},
       body:JSON.stringify({kind:type,order,images})});
      if(r.status===429)throw Error('분석 요청이 많아요. 1분 뒤 다시 시도해 주세요.');
      if(r.status===401)throw Error('로그인 상태를 확인하고 다시 시도해 주세요.');
      if(!r.ok)return fail('server');
      const {rows,issues:details,reason}=await r.json();
      if(!Array.isArray(rows)||rows.length!==group.length)return fail('count');
      group.forEach((id,i)=>{
       out[id]=rows[i];
       errors[id]=rows[i]?null:reason||details?.[i]||'format';
      });
     }catch(error){
      if(signal.aborted||!['TimeoutError','TypeError','SyntaxError'].includes(error.name))throw error;
      fail(error.name==='TimeoutError'?'timeout':'server');
     }finally{images.length=0;}
    }
    for(const batch of batches(cells,side,null,kind==='shot'?5:12))await send(batch);
    // Re-read unresolved slots in another order, without replacing accepted values.
    const missing=out.flatMap((v,i)=>v||errors[i]==='disagree'?[]:[i]);
    if(missing.length&&requests<22){
     const retry=missing.slice();
     for(const id of shuffle(n)){
      if(retry.length>=3)break;
      if(!retry.includes(id))retry.push(id);
     }
     const accepted=out.slice(),previousErrors=errors.slice();
     for(const batch of batches(cells,side,retry,kind==='shot'?3:6)){
      if(requests>=22)break;
      await send(batch);
     }
     accepted.forEach((v,i)=>{if(v||previousErrors[i]==='disagree'){out[i]=v;errors[i]=previousErrors[i];}});
    }
    return out;
   }
   const a=await column('left',kind);
   const b=a.some(Boolean)?await column('right','grade'):Array(n).fill(null);
   signal.throwIfAborted();
   dispose(cells);
   const result=decide(kind,a,b,original,term,catalog,existing,issues);
   const count=result.courses.length;
   if(!await dialog('일치 '+count+'과목 · 제외 '+result.skipped.length+'과목','제외한 과목은 기존 기록을 유지해요. 같은 오독이 반복될 수 있으니 원본과 비교해 주세요.',
    [...result.skipped,...result.courses.map(c=>'✓ '+c.term+' · '+c.name+' · '+c.credits+'학점 · '+(c.grade||'미확정'))],
    count?(kind==='pdf'?'일치한 과목만 반영':'일치한 과목 확인'):null,signal))return null;
   return result;
  }finally{if(active===control)active=null;dispose(cells);}
 }
 root.GradeVerify={run,screenshot,pdfPage,dispose,decide,batches,cancel:()=>active?.abort()};
})(globalThis);


