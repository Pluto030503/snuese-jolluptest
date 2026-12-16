/* Local OCR only. No image upload, persistent file storage or remote inference. */
(function(root){
 'use strict';
 const T=root.Transcript||(typeof require==='function'?require('./transcript.js'):null);
 const base=typeof document!=='undefined'?new URL('.',document.currentScript.src):null;
 let libraryPromise=null,cancelActive=null;
 const clean=s=>String(s||'').normalize('NFKC').replace(/[−–—]/g,'-').replace(/\s+/g,' ').trim();
 function grade(raw){const value=clean(raw).replace(/\s/g,'').toUpperCase().replace(/([ABCD])[OＯ°]/,'$10');return T.grades.includes(value)?value:['※','미확정','미입력','-'].includes(value)?'':null;}
 function layoutLines(data){
  const words=[];
  for(const block of data.blocks||[])for(const paragraph of block.paragraphs||[])for(const line of paragraph.lines||[])for(const w of line.words||[])if(w.text?.trim()&&w.bbox)words.push(w);
  if(!words.length)return String(data.text||'').split('\n');
  const rows=[];
  for(const w of words.sort((a,b)=>(a.bbox.y0+a.bbox.y1)-(b.bbox.y0+b.bbox.y1)||a.bbox.x0-b.bbox.x0)){
   const y=(w.bbox.y0+w.bbox.y1)/2,h=w.bbox.y1-w.bbox.y0;
   let row=rows.find(r=>Math.abs(r.y-y)<Math.max(7,Math.min(r.height,h)*.65));
   if(!row){row={y,height:h,words:[]};rows.push(row);}row.words.push(w);
  }
  return rows.sort((a,b)=>a.y-b.y).map(r=>r.words.sort((a,b)=>a.bbox.x0-b.bbox.x0).map(w=>w.text).join(' '));
 }
 function readSummary(text){
  const summary={credits:Number(text.match(/취득\s*학점\s*[:：]?\s*(\d+(?:\.\d+)?)/)?.[1]),gpa:Number(text.match(/평점\s*평균\s*[:：]?\s*(\d(?:\.\d+)?)/)?.[1])};
  return summary;
 }
 function parse(data,term,{partial=false}={}){
  if(!/^20\d{2}-(1|2|summer|winter)$/.test(term))throw new Error('성적을 넣을 학기를 먼저 선택해 주세요.');
  const lines=layoutLines(data).map(clean).map(line=>line.replace(/^[|丨!\s]+/,'').replace(/^(전[\s]*[필선]|교[\s]*[양직]|일[\s]*선)\s*[([]?\s*(\d+(?:\.\d+)?)\s*학\s*[접점]/,'$1 ($2학점'));
  for(let i=0;i<lines.length-1;i++)if(/^(교\s*양|전\s*필|전\s*선|교\s*직|일\s*선)$/.test(lines[i])&&/^[(（]?\s*\d+(?:\.\d+)?\s*학/.test(lines[i+1]))lines.splice(i,2,lines[i]+' '+lines[i+1]);
  const text=lines.join('\n'),courses=[],seen=new Set();
  const expected=Number(text.match(/건\s*수\s*[:：]?\s*(\d+)/)?.[1])||null;
  const summary=readSummary(text);
  const starts=/^(교\s*양|전\s*필|전\s*선|교\s*직|일\s*선|일반\s*선택)\s*[(（]?\s*(\d+(?:\.\d+)?)\s*학\s*점\s*[)）]?\s*/;
  for(let i=0;i<lines.length;i++){
   let line=lines[i],prefix=line.match(starts);if(!prefix)continue;
   // Keep every wrapped line in this course's cell, even when the grade is
   // vertically centred beside the first line rather than after the code.
   const fragments=[line];
   for(let j=i+1;j<lines.length&&j<=i+12;j++){
    if(starts.test(lines[j])||/^(?:취득|평점|전공학점|건\s*수)/.test(lines[j]))break;
    fragments.push(lines[j]);
   }
   line=fragments.join(' ');
   const body=line.replace(starts,'')
    .replace(/[\[|](\d{4}\s*[.,]\s*\d{6})/g,'L$1')
    .replace(/([.,]\s*[\dA-Z]{3,7}\s*[.,]\s*)(\d)\s*(\d)\s*(\d)(?!\d)/gi,'$1$2$3$4'),rawCode=body.match(/([A-Z]?\d{2,4})\s*[.,]\s*([\dA-Z&]{3,8})\s*[.,]\s*(\d{3})/i),codeLike=body.match(/(?:^|\s)([A-Z0-9]{2,5})\s*[.,]\s*([A-Z0-9&]{2,8})\s*[.,]\s*(\d{3})(?=\s|$)/i),codeToken=rawCode||codeLike,code=rawCode&&/^\d{3,6}[A-Z]?$/i.test(rawCode[2])?rawCode:null;
   const marks=[...body.matchAll(/(?:^|\s)([ABCD]\s*[+0Oo°-]|F|S|U|※|미확정|미입력)(?=\s|$)/gi)],last=marks.at(-1); 
   const distinctMarks=[...new Set(marks.map(m=>grade(m[1])).filter(m=>m!==null))];
   const mark=distinctMarks.length===1?distinctMarks[0]:null,type=T.normalizeType(prefix[1]),credits=Number(prefix[2]);
   const name=clean(body.slice(0,codeToken?.index??body.length).replace(/(?:^|\s)([ABCD]\s*[+0Oo°-]|F|S|U|※|미확정|미입력)(?=\s|$)/gi,' '));
   if(!name||!Number.isFinite(credits)||credits<=0||credits>6)throw new Error('학점이나 과목명을 읽지 못한 행이 있어요. 수강목록 전체가 선명하게 보이도록 다시 캡처해 주세요.');
   const key=(code?code[1]+'.'+code[2]:'name:'+T.norm(name))+'|'+(codeToken?.[3]||'');
   if(seen.has(key))throw new Error('같은 과목이 여러 번 읽혔어요. 중복된 부분이 없는 스크린샷을 골라 주세요.');seen.add(key);
   const ocrCodes=[...body.matchAll(/([A-Z]?\d{2,4})\s*[.,·]?\s*([\dA-Z&]{2,8})\s*[.,·]\s*(\d{3})/gi)].map(m=>m[1]+'.'+m[2]);
   courses.push({id:'screenshot-'+term+'-'+key,name,code:code?code[1].toUpperCase()+'.'+code[2].toUpperCase():'',subtitle:codeToken?.[3]||'',term,credits,grade:mark??'',pending:mark===null||mark==='',courseType:type,category:T.category(type),provider:'unknown',assignments:[],englishTaught:null,transcriptKey:term+'|'+key,ocrGradeUnclear:mark===null,_ocrCodes:ocrCodes});
  }
  if(!courses.length)throw new Error('수강목록을 읽지 못했어요. ‘교양 (3학점) 과목명 … 성적’이 보이는 서울대 앱 화면을 골라 주세요.');
  if(!partial&&expected!==null&&expected!==courses.length)throw new Error(`${expected}과목 중 ${courses.length}과목만 읽혔어요. 수강목록 전체가 포함된 선명한 이미지를 다시 골라 주세요.`);
  return {courses,expected,summary};
 }
 function nearName(a,b){
  if(a.length<8||b.length<8||Math.abs(a.length-b.length)>2||(a.match(/\d+$/)?.[0]||'')!==(b.match(/\d+$/)?.[0]||''))return false;
  let previous=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,previous[j]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1));previous=next;}
  return previous[b.length]<=Math.min(2,Math.floor(Math.min(a.length,b.length)*.15));
 }
 function matchCatalog(course,rows){
  if(course.ocrIdentityConflict)return {...course,ocrCatalogMatched:false};
  const codes=new Set([course.code,...(course._ocrCodes||[])].filter(Boolean).map(T.norm));
  let options=codes.size?rows.filter(r=>codes.has(T.norm(r.code))):[];
  const exactName=rows.filter(r=>T.norm(r.name)===T.norm(course.name));
  if(options.length&&exactName.length&&!options.some(a=>exactName.some(b=>T.norm(a.code)===T.norm(b.code))))return {...course,code:'',ocrCatalogMatched:false,ocrIdentityConflict:true};
  if(options.length&&exactName.length)options=options.filter(r=>T.norm(r.name)===T.norm(course.name));
  // A different catalog numbering scheme can mean the wrong term was
  // selected. Keep the printed identifier for review in that case.
  if(!options.length&&course.code&&exactName.length&&exactName.every(r=>r.code.split('.')[0]!==course.code.split('.')[0])&&course._ocrCodes?.length)
   return {...course,ocrCatalogMatched:false,ocrIdentityConflict:true};
  if(!options.length){
   const name=T.norm(course.name),exact=exactName;
   if(exact.length)options=exact;
   else if(name.length>=6){
    // OCR commonly drops a terminal course-number (e.g. "...실험" for "...실험 2")
    // or attaches code digits to a title that itself ends in a number. Only infer
    // a 1–2 digit suffix and require one unique catalog course identity.
    const variants=rows.filter(r=>{const catalogName=T.norm(r.name);return (catalogName.startsWith(name)&&/^\d{1,2}$/.test(catalogName.slice(name.length)))||(name.startsWith(catalogName)&&/^\d{1,2}$/.test(name.slice(catalogName.length)));});
    const identities=new Set(variants.map(r=>T.norm(r.code)+'|'+T.norm(r.name)));
    if(identities.size===1)options=variants;
   }
  }
  let corrected=false;
  if(!options.length){const near=rows.filter(r=>nearName(T.norm(course.name),T.norm(r.name))&&(!r.credits||Number(r.credits)===course.credits));if(new Set(near.map(r=>T.norm(r.code))).size===1){options=near;corrected=true;}}
  const section=options.filter(r=>r.section===course.subtitle),selected=section.length===1?section[0]:options.length===1?options[0]:null;
  const names=[...new Map(options.map(r=>[T.norm(r.name),r.name])).values()];
  const match=options.length>0&&names.length===1;
  const result={...course,...(names.length===1?{name:names[0]}:{}),...(match&&options.length&&new Set(options.map(r=>T.norm(r.code))).size===1?{code:options[0].code}:{}),...(selected?{code:selected.code,offeringId:selected.id}:{}),ocrCatalogMatched:match,...(corrected?{ocrNeedsReview:true}:{})};
  if(selected)result.subtitle=selected.section;
  if(match&&result.code)result.transcriptKey=result.term+'|'+result.code+'|'+(selected?.section||course.subtitle||'');
  delete result._ocrCodes;return result;
 }
 function reconcile(results,term,catalog=[]){
  const parsed=[];
  for(const result of results){try{parsed.push(parse(result,term,{partial:true}));}catch{try{parsed.push(parse({text:result.text||''},term,{partial:true}));}catch{/* Another layout may recover this row. */}}}
  if(!parsed.length)throw new Error('수강목록을 읽지 못했어요. 과목 목록이 선명하게 보이는 이미지를 골라 주세요.');
  const counts=[...new Set(parsed.map(p=>p.expected).filter(Number.isInteger))];
  if(counts.length>1)throw new Error('과목 수가 서로 다르게 읽혔어요. 수강목록의 건수 부분을 확인해 주세요.');
  const expected=counts[0]||null,merged=new Map();
  for(const p of parsed)for(const raw of p.courses){
   const course=matchCatalog(raw,catalog),key=course.code||'name:'+T.norm(course.name),old=merged.get(key);
   if(!old){merged.set(key,course);continue;}
   if(old.credits!==course.credits||old.courseType!==course.courseType)throw new Error('같은 과목의 학점이나 교과구분이 다르게 읽혔어요. 선명한 이미지로 다시 시도해 주세요.');
   if(old.grade&&course.grade&&old.grade!==course.grade){old.grade='';old.pending=true;old.ocrGradeUnclear=true;old._gradeConflict=true;}else if(!old.grade&&course.grade&&!old._gradeConflict){old.grade=course.grade;old.pending=false;old.ocrGradeUnclear=false;}
   if(old.subtitle!==course.subtitle){const valid=catalog.filter(r=>T.norm(r.code)===T.norm(course.code));const a=valid.some(r=>r.section===old.subtitle),b=valid.some(r=>r.section===course.subtitle);if(!a&&b){old.subtitle=course.subtitle;old.offeringId=course.offeringId;}else if(a===b){old.subtitle='';delete old.offeringId;}}
   if(course.ocrCatalogMatched&&!old.ocrCatalogMatched){const conflict=old._gradeConflict;merged.set(key,{...course,...(conflict?{grade:'',pending:true,ocrGradeUnclear:true,_gradeConflict:true}:{})});}
  }
  const courses=[...merged.values()];
  if(expected!==null&&courses.length!==expected)throw new Error(`${expected}과목 중 ${courses.length}과목을 구분했어요. 잘못 합쳐지지 않도록 반영을 멈췄어요. 과목 목록을 확인해 주세요.`);
  for(const c of courses)delete c._gradeConflict;
  return {courses,expected,summary:parsed[0].summary};
 }
 function tableBands(pixels,width,height){
  const left=Math.floor(width*.04),right=Math.floor(width*.96),rules=[];
  for(let y=0;y<height;y++){
   let line=0;
   for(let x=left;x<right;x++){const i=(y*width+x)*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2];if(Math.max(r,g,b)-Math.min(r,g,b)<18&&r<238&&r>40)line++;}
   if(line/(right-left)>.78){if(!rules.length||y-rules.at(-1)>4)rules.push(y);}
  }
  const bands=[];
  for(let i=1;i<rules.length;i++){const top=rules[i-1]+3,bottom=rules[i]-2,h=bottom-top;if(h>=height*.018&&h<=height*.45)bands.push({top,height:h});}
  return bands.length>=2&&bands.length<=24?bands:[];
 }
 // The SNU app uses red ink only in the grade column. Require the
 // printed count as an independent check before skipping full-page passes.
 function gradeRows(data,width,bands){
  return bands.filter(({top,height})=>{
   let ink=0;
   for(let y=top;y<top+height;y++)for(let x=Math.floor(width*.79);x<width*.96;x++){
    const i=(y*width+x)*4;
    if(data[i]>150&&data[i]-Math.max(data[i+1],data[i+2])>65)ink++;
   }
   return ink>Math.max(6,width*width*.00005);
  });
 }
 async function readColumns(worker,canvas,crop,rows,term,catalog,progress,stopped){
  const w=canvas.width;
  async function region(left,right,top,height,mode,letters=''){
   if(stopped())throw new Error('이미지 분석을 중단했어요.');
   crop.width=Math.round(w*(right-left));crop.height=height;
   crop.getContext('2d').drawImage(canvas,-Math.round(w*left),-top);
   await worker.setParameters({tessedit_pageseg_mode:mode,tessedit_char_whitelist:letters});
   return (await worker.recognize(crop)).data.text.trim();
  }
  const header=await region(.02,.98,0,rows[0].top,'11');
  const count=Number(header.match(/건\s*수\s*[:：]?\s*(\d+)/)?.[1]);
  if(count!==rows.length)return null;
  const courses=[],seen=new Set();
  for(const {top,height} of rows){
   progress('과목과 성적을 확인하고 있어요. '+(courses.length+1)+'/'+count);
   const pad=Math.floor(height*.04);
   const text=await region(.045,.765,top+pad,height-2*pad,'6');
   let course;
   try{
    const parsed=parse({text},term);
    if(parsed.courses.length!==1)return null;
    course=matchCatalog(parsed.courses[0],catalog);
   }catch{return null;}
   if(!course.ocrCatalogMatched||!course.code||seen.has(course.code))return null;
   seen.add(course.code);
   const marks=new Set();
   for(const mode of ['7','8']){
    const raw=await region(.814,.928,top+pad,height-2*pad,mode,'ABCDFSU0+-85O');
    const candidate=grade(raw);
    if(candidate)marks.add(candidate);
   }
   const mark=marks.size===1?[...marks][0]:null;
   courses.push({...course,grade:mark||'',pending:!mark,ocrGradeUnclear:!mark});
  }
  const summary=readSummary(header);
  return {courses,expected:count,summary};
 }
 function library(){
  if(root.Tesseract)return Promise.resolve(root.Tesseract);
  if(!libraryPromise)libraryPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL('vendor/tesseract/tesseract.min.js',base).href;script.onload=()=>resolve(root.Tesseract);script.onerror=()=>{script.remove();libraryPromise=null;reject(new Error('이미지 인식 도구를 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.'));};document.head.append(script);});
  return libraryPromise;
 }
 async function read(file,term,onProgress=()=>{},catalog=[]){
  if(!file||!file.size||file.size>20*1024*1024)throw new Error('20MB 이하의 스크린샷을 골라 주세요.');
  const header=new Uint8Array(await file.slice(0,16).arrayBuffer());
  const png=header[0]===137&&header[1]===80&&header[2]===78&&header[3]===71,jpeg=header[0]===255&&header[1]===216,webp=String.fromCharCode(...header.slice(0,4))==='RIFF'&&String.fromCharCode(...header.slice(8,12))==='WEBP';
  if(!png&&!jpeg&&!webp)throw new Error('PNG·JPG·WEBP 형식의 스크린샷을 골라 주세요.');
  let bitmap,canvas,crop,worker,creation,timer,cancelled=false,rejectCancel;
  const cancelPromise=new Promise((_,reject)=>{rejectCancel=reject;});
  const stop=()=>{cancelled=true;rejectCancel(new Error('이미지 분석을 중단했어요. 다시 시도해 주세요.'));};cancelActive=stop;
  async function analyze(){
   onProgress('이미지를 읽고 있어요.');bitmap=await createImageBitmap(file);if(cancelled){bitmap.close();bitmap=null;throw new Error('이미지 분석을 중단했어요.');}
   if(bitmap.width*bitmap.height>24000000||bitmap.width<200||bitmap.height<200)throw new Error('이미지 크기를 확인해 주세요. 2,400만 화소 이하의 스크린샷을 골라 주세요.');
   const scale=Math.min(2,1320/bitmap.width,7000/bitmap.height,Math.sqrt(12000000/(bitmap.width*bitmap.height)));canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
   const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   bitmap.close();bitmap=null;
   // Convert text colors to luminance without sending pixels anywhere.
   const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
   const rules=tableBands(pixels.data,canvas.width,canvas.height);
   const coloredRows=gradeRows(pixels.data,canvas.width,rules);
   for(let i=0;i<pixels.data.length;i+=4){const v=.299*pixels.data[i]+.587*pixels.data[i+1]+.114*pixels.data[i+2];pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;}
   let brightness=0,samples=0;for(let i=0;i<pixels.data.length;i+=64){brightness+=pixels.data[i];samples++;}
   if(brightness/Math.max(1,samples)<115)for(let i=0;i<pixels.data.length;i+=4)pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=255-pixels.data[i];
   const bands=rules.length?rules:tableBands(pixels.data,canvas.width,canvas.height);
   ctx.putImageData(pixels,0,0);pixels.data.fill(0);
   const api=await library();if(cancelled)throw new Error('이미지 분석을 중단했어요.');
   onProgress('글자를 읽을 준비를 하고 있어요. 처음에는 조금 걸릴 수 있어요.');
   creation=api.createWorker('kor+eng',1,{workerPath:new URL('vendor/tesseract/safe-worker.js',base).href,corePath:new URL('vendor/tesseract/',base).href,langPath:new URL('vendor/tesseract/',base).href,workerBlobURL:false,cacheMethod:'none',gzip:true,logger:message=>{if(message.status==='recognizing text')onProgress(`성적을 읽고 있어요. ${Math.round((message.progress||0)*100)}%`);},errorHandler:()=>{}});
   worker=await creation;if(cancelled){await worker.terminate();throw new Error('이미지 분석을 중단했어요.');}
   if(coloredRows.length&&catalog.length){
    crop=document.createElement('canvas');
    const fast=await readColumns(worker,canvas,crop,coloredRows,term,catalog,onProgress,()=>cancelled);
    crop.width=0;crop.height=0;crop=null;
    if(fast)return fast;
    await worker.setParameters({tessedit_char_whitelist:''});
   }
   const results=[];
   for(const mode of ['11','6']){
    if(cancelled)throw new Error('이미지 분석을 중단했어요.');
    onProgress(mode==='11'?'수강목록을 읽고 있어요.':'빠진 과목과 과목번호를 다시 확인하고 있어요.');
    await worker.setParameters({tessedit_pageseg_mode:mode,preserve_interword_spaces:'1'});
    const result=await worker.recognize(canvas,{}, {text:true,blocks:true});results.push(result.data);
   }
   // Read bordered cells separately so adjacent wrapped names cannot mix.
   if(bands.length){
    crop=document.createElement('canvas');crop.width=canvas.width;
    const cellResults=[];
    await worker.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'});
    for(let i=0;i<bands.length;i++){
     if(cancelled)throw new Error('이미지 분석을 중단했어요.');
     onProgress(`표의 칸을 확인하고 있어요. ${i+1}/${bands.length}`);
     const band=bands[i];crop.height=band.height;crop.getContext('2d').drawImage(canvas,0,band.top,canvas.width,band.height,0,0,canvas.width,band.height);
     const cell=await worker.recognize(crop,{}, {text:true,blocks:true});cellResults.push(cell.data);
    }
    // Retain full-image count metadata and treat each cell as its own row.
    for(const cell of cellResults)results.push(cell);
    crop.width=0;crop.height=0;crop=null;
   }
   // A stronger contrast pass helps thin gray text and colored grades.
   const contrast=ctx.getImageData(0,0,canvas.width,canvas.height);
   for(let i=0;i<contrast.data.length;i+=4){const v=contrast.data[i]<185?0:255;contrast.data[i]=contrast.data[i+1]=contrast.data[i+2]=v;}
   ctx.putImageData(contrast,0,0);contrast.data.fill(0);
   await worker.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'1'});
   const extra=await worker.recognize(canvas,{}, {text:true,blocks:true});results.push(extra.data);
   onProgress('수강편람과 인식 결과를 대조하고 있어요.');
   try{return reconcile(results,term,catalog);}finally{results.length=0;}
  }
  timer=setTimeout(stop,300000);
  try{return await Promise.race([analyze(),cancelPromise]);}
  finally{clearTimeout(timer);cancelled=true;if(cancelActive===stop)cancelActive=null;bitmap?.close();if(canvas){canvas.width=0;canvas.height=0;}if(crop){crop.width=0;crop.height=0;}if(worker)await worker.terminate().catch(()=>{});else creation?.then(w=>w.terminate()).catch(()=>{});file=null;}
 }
 const api={gradeRows,parse,layoutLines,grade,matchCatalog,reconcile,tableBands,read,cancel:()=>cancelActive?.()};root.ScreenshotImport=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
