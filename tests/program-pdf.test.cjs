const {test}=require('node:test');
const assert=require('node:assert/strict');
const pdf=require('../web/program-pdf.js');

test('이수요건 후보에는 원문과 쪽수를 보존하고 승인을 부여하지 않는다',()=>{
 const rows=pdf.candidates([{page:3,text:'전공필수 15학점 및 전공선택 24학점\n평점평균 2.0 이상\n졸업논문 제출'}]);
 assert.deepEqual(rows.filter(r=>r.kind==='credits').map(r=>r.value),[15,24]);
 assert.equal(rows.find(r=>r.kind==='gpa').value,2);
 assert.ok(rows.every(r=>r.page===3&&r.reviewStatus==='pending'&&r.excerpt));
});
test('확장자만 바꾼 파일, 빈 파일과 과도한 크기는 받지 않는다',async()=>{
 await assert.rejects(pdf.validateFile(new Blob(['not a pdf'],{type:'application/pdf'})),/PDF 형식/);
 await assert.rejects(pdf.validateFile(new Blob([])),/골라/);
 await assert.rejects(pdf.validateFile({size:pdf.maxBytes+1}),/20MB/);
 await pdf.validateFile(new Blob(['%PDF-1.7\n']));
});

test('분석 결과만 남기고 원본 파일과 바이트를 저장하지 않는다',async()=>{
 const file={name:'rules.pdf',size:123,arrayBuffer(){throw Error('raw bytes must not be read for storage');}};
 const analysis={status:'extracted',pageCount:1,requirementCandidates:[],sha256:'abc',pages:[{page:1,text:'필수 12학점'}]};
 const record=await pdf.put(file,analysis);
 assert.equal(record.originalDeleted,true);assert.ok(!('file' in record));
 const restored=await pdf.get(JSON.parse(JSON.stringify(record)));
 assert.deepEqual(restored.analysis,analysis);assert.ok(!('file' in restored));
 assert.ok(!('file' in await pdf.get({...record,file:new Blob(['legacy PDF'])})));
});
