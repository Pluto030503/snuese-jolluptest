(function(root){
 'use strict';
 const maxBytes=20*1024*1024;
 const base=typeof document!=='undefined'?new URL('.',document.currentScript.src):null;
 function candidates(pages){
  const rows=[];
  for(const page of pages){
   for(const raw of page.text.split('\n')){
    const line=raw.replace(/\s+/g,' ').trim();
    for(const match of line.matchAll(/(\d+(?:\.\d+)?)\s*학점/g))rows.push({kind:'credits',value:Number(match[1]),page:page.page,excerpt:line,reviewStatus:'pending'});
    for(const match of line.matchAll(/(?:평점\s*평균|평균\s*평점|GPA)[^\d\n]{0,15}(\d(?:\.\d+)?)/gi))rows.push({kind:'gpa',value:Number(match[1]),page:page.page,excerpt:line,reviewStatus:'pending'});
    if(/졸업\s*(?:논문|시험)|선수\s*과목|중복\s*인정|필수\s*과목/.test(line))rows.push({kind:'additional',page:page.page,excerpt:line,reviewStatus:'pending'});
   }
  }
  return rows;
 }
 async function validateFile(file){
  if(!file||!file.size)throw new Error('PDF 파일을 골라 주세요.');
  if(file.size>maxBytes)throw new Error('20MB 이하의 PDF를 골라 주세요.');
  const header=new TextDecoder().decode(await file.slice(0,1024).arrayBuffer());
  if(!header.includes('%PDF-'))throw new Error('PDF 형식의 파일을 골라 주세요.');
 }
 async function extract(file,onProgress=()=>{}){
  await validateFile(file);
  const bytes=new Uint8Array(await file.arrayBuffer());
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  const pdfjs=await import(new URL('vendor/pdfjs/build/pdf.mjs',base).href);
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('vendor/pdfjs/build/pdf.worker.mjs',base).href;
  let pdf,task,timedOut=false;
  const timeout=setTimeout(()=>{timedOut=true;if(task)task.destroy().catch(()=>{});},60000);
  try{
   task=pdfjs.getDocument({data:bytes,cMapUrl:new URL('vendor/pdfjs/cmaps/',base).href,cMapPacked:true,standardFontDataUrl:new URL('vendor/pdfjs/standard_fonts/',base).href,useWasm:false,isEvalSupported:false,disableFontFace:true});
   pdf=await task.promise;
   if(pdf.numPages>200)throw new Error('200쪽 이하의 PDF를 골라 주세요.');
   const pages=[];let textSize=0;
   for(let i=1;i<=pdf.numPages;i++){
    if(timedOut)throw new Error('파일 분석 시간이 초과됐어요.');
    const page=await pdf.getPage(i),content=await page.getTextContent();
    let text='',lastY;
    for(const item of content.items){
     if(typeof item.str!=='string')continue;
     textSize+=item.str.length;if(textSize>8000000)throw new Error('PDF의 텍스트가 너무 많아요. 필요한 페이지만 남긴 파일을 골라 주세요.');
     const y=item.transform?.[5];
     if(lastY!==undefined&&Math.abs(y-lastY)>3&&!text.endsWith('\n'))text+='\n';
     text+=item.str+(item.hasEOL?'\n':' ');lastY=y;
    }
    pages.push({page:i,text:text.trim(),items:content.items.filter(item=>typeof item.str==='string').map(item=>({str:item.str,x:item.transform?.[4],y:item.transform?.[5],width:item.width,height:item.height}))});page.cleanup();onProgress(i,pdf.numPages);
   }
   const needsOcr=pages.some(p=>p.text.replace(/\s/g,'').length<10);
   return {schemaVersion:1,status:needsOcr?'needs_ocr':'extracted',needsOcr,parser:'pdfjs-'+pdfjs.version,sha256,pageCount:pages.length,pages,requirementCandidates:candidates(pages),rulesVerified:false,processedAt:new Date().toISOString()};
  }catch(error){if(timedOut)throw new Error('파일을 읽는 시간이 길어지고 있어요. 잠시 후 다시 시도해 주세요.');throw error;}finally{
   clearTimeout(timeout);
   try{if(task)await task.destroy();}finally{try{bytes.fill(0);}catch{/* PDF.js may already have detached its input buffer. */}}
  }
 }
 function database(){
  return new Promise((resolve,reject)=>{
   const request=indexedDB.open('snu-orbit-documents',2);
   request.onupgradeneeded=()=>{
    const db=request.result;
    if(!db.objectStoreNames.contains('program-pdfs'))db.createObjectStore('program-pdfs',{keyPath:'id'});
    else{
     const cursor=request.transaction.objectStore('program-pdfs').openCursor();
     cursor.onsuccess=()=>{const row=cursor.result;if(!row)return;const record=row.value;delete record.file;record.originalDeleted=true;row.update(record);row.continue();};
    }
   };
   request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(new Error('PDF를 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.'));
  });
 }
 async function put(file,analysis){
  // Only derived data goes into the account's encrypted snapshot. Never read or retain file bytes here.
  return {id:crypto.randomUUID(),name:file.name,size:file.size,addedAt:new Date().toISOString(),
   analysis,status:analysis.status,pageCount:analysis.pageCount,
   candidateCount:analysis.requirementCandidates.length,sha256:analysis.sha256,originalDeleted:true};
 }
 async function get(reference){
  if(reference&&typeof reference==='object'&&reference.analysis){const {file,...record}=reference;return record;}
  const id=typeof reference==='string'?reference:reference?.id;
  if(!id)return null;
  const db=await database();
  try{return await new Promise((resolve,reject)=>{const request=db.transaction('program-pdfs').objectStore('program-pdfs').get(id);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(new Error('첨부 파일을 열지 못했어요.'));});}
  finally{db.close();}
 }
 async function purgeLegacyFiles(){const db=await database();db.close();}
 const api={extract,candidates,validateFile,put,get,purgeLegacyFiles,maxBytes};root.ProgramPdf=api;
 if(typeof indexedDB!=='undefined')purgeLegacyFiles().catch(()=>{});
 if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
