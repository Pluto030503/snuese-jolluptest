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
  let pdf,task;
  try{
   task=pdfjs.getDocument({data:bytes,cMapUrl:new URL('vendor/pdfjs/cmaps/',base).href,cMapPacked:true,standardFontDataUrl:new URL('vendor/pdfjs/standard_fonts/',base).href,useWasm:false,isEvalSupported:false,disableFontFace:true});
   pdf=await task.promise;
   if(pdf.numPages>200)throw new Error('200쪽 이하의 PDF를 골라 주세요.');
   const pages=[];
   for(let i=1;i<=pdf.numPages;i++){
    const page=await pdf.getPage(i),content=await page.getTextContent();
    let text='',lastY;
    for(const item of content.items){
     if(typeof item.str!=='string')continue;
     const y=item.transform?.[5];
     if(lastY!==undefined&&Math.abs(y-lastY)>3&&!text.endsWith('\n'))text+='\n';
     text+=item.str+(item.hasEOL?'\n':' ');lastY=y;
    }
    pages.push({page:i,text:text.trim(),items:content.items.filter(item=>typeof item.str==='string').map(item=>({str:item.str,x:item.transform?.[4],y:item.transform?.[5],width:item.width,height:item.height}))});page.cleanup();onProgress(i,pdf.numPages);
   }
   const needsOcr=pages.some(p=>p.text.replace(/\s/g,'').length<10);
   return {schemaVersion:1,status:needsOcr?'needs_ocr':'extracted',needsOcr,parser:'pdfjs-'+pdfjs.version,sha256,pageCount:pages.length,pages,requirementCandidates:candidates(pages),rulesVerified:false,processedAt:new Date().toISOString()};
  }finally{if(task)await task.destroy();}
 }
 function database(){
  return new Promise((resolve,reject)=>{
   const request=indexedDB.open('snu-orbit-documents',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('program-pdfs',{keyPath:'id'});
   request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(new Error('PDF를 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.'));
  });
 }
 async function put(file,analysis){
  if(root.AccountService?.session)return root.AccountService.putDocument(file,analysis);
  const db=await database(),record={id:crypto.randomUUID(),name:file.name,size:file.size,addedAt:new Date().toISOString(),file,analysis};
  try{await new Promise((resolve,reject)=>{const tx=db.transaction('program-pdfs','readwrite');tx.objectStore('program-pdfs').put(record);tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(new Error('PDF를 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.'));});}
  finally{db.close();}
  const {file:blob,analysis:details,...metadata}=record;
  return {...metadata,status:analysis.status,pageCount:analysis.pageCount,candidateCount:analysis.requirementCandidates.length,sha256:analysis.sha256};
 }
 async function get(id){
  if(root.AccountService?.session)return root.AccountService.getDocument(id);
  const db=await database();
  try{return await new Promise((resolve,reject)=>{const request=db.transaction('program-pdfs').objectStore('program-pdfs').get(id);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(new Error('첨부 파일을 열지 못했어요.'));});}
  finally{db.close();}
 }
 const api={extract,candidates,validateFile,put,get,maxBytes};root.ProgramPdf=api;
 if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
