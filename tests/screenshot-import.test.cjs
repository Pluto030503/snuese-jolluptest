const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const O=require('../web/screenshot-import.js'),T=require('../web/transcript.js');
// Synthetic rows only. Never publish a real screenshot or student transcript fixture.
const sample='수강목록 [건수: 3]\n취득학점 9\n평점평균 3.66\n교양 (3학점) 예시 교양 099.001.002 A+\n전필 (3학점) 예시 필수 M9999.001000.001 B+\n일선 (3학점) 예시 선택 999.123A.003 AO';
test('screenshot rows use the selected term, preserve category, code, section, credit and every grade',()=>{
 const result=O.parse({text:sample},'2024-2');assert.equal(result.courses.length,3);
 assert.deepEqual(result.courses.map(c=>c.grade),['A+','B+','A0']);assert.deepEqual(result.courses.map(c=>c.courseType),['교양','전공필수','일반선택']);
 assert.equal(result.courses[1].code,'M9999.001000');assert.equal(result.courses[2].code,'999.123A');assert.ok(result.courses.every(c=>c.term==='2024-2'));
 assert.equal(result.courses[0].subtitle,'002');assert.equal(result.summary.credits,9);
 for(const g of T.grades)assert.equal(O.grade(g),g);
 assert.equal(O.grade('A'),null);assert.equal(O.grade('B-'),'B-');
});
test('partial, duplicate and unrelated screenshots cannot silently replace a semester',()=>{
 assert.throws(()=>O.parse({text:sample.replace('건수: 3','건수: 4')},'2024-2'),/4과목 중 3과목/);
 assert.throws(()=>O.parse({text:sample+'\n교양 (3학점) 예시 교양 099.001.002 A+'},'2024-2'),/같은 과목/);
 assert.throws(()=>O.parse({text:'취득학점 12 평점평균 4.0'},'2024-2'),/읽지 못/);
 assert.throws(()=>O.parse({text:sample},'2024-3'),/학기/);
 assert.throws(()=>O.parse({text:'교양 (90학점) 과목 099.001.001 A+'},'2024-2'),/학점/);
});
test('malformed OCR code is removed from the name and recovered only from an exact catalog subject',()=>{
 const c=O.parse({text:'전필 (3학점) 예시 전공 999.1234&.001 A0'},'2024-2').courses[0];
 assert.equal(c.name,'예시 전공');assert.equal(c.code,'');
 const catalog=[{id:'x',code:'999.123A',name:'예시 전공',section:'001'}];
 const fixed=O.matchCatalog(c,catalog);assert.equal(fixed.code,'999.123A');assert.equal(fixed.offeringId,'x');
 const other=O.matchCatalog({...c,code:'999.456'},catalog);assert.equal(other.code,'999.123A');assert.equal(other.ocrCatalogMatched,true);
});
test('numeric suffixes in course names are retained and corrected against an exact semester catalog identity',()=>{
 const catalog=[{id:'721.222-001',code:'721.222',section:'001',name:'고체지구물리학 및 실험 2'}];
 const full=O.parse({text:'전필 (3학점) 고체지구물리학 및 실험 2 721.222.001 A-'},'2024-2').courses[0];
 assert.equal(full.name,'고체지구물리학 및 실험 2');assert.equal(O.matchCatalog(full,catalog).name,'고체지구물리학 및 실험 2');
 const clipped=O.parse({text:'전필 (3학점) 고체지구물리학 및 실험 721.222.001 A-'},'2024-2').courses[0];
 const repaired=O.matchCatalog(clipped,catalog);assert.equal(repaired.name,'고체지구물리학 및 실험 2');assert.equal(repaired.code,'721.222');assert.equal(repaired.offeringId,'721.222-001');assert.equal(repaired.ocrCatalogMatched,true);assert.equal(repaired.transcriptKey,'2024-2|721.222|001');
 const noisy=O.parse({text:'전필 (3학점) 고체지구물리학 및 실험 72I.222.001 A-'},'2024-2').courses[0];
 const repairedNoisy=O.matchCatalog(noisy,catalog);assert.equal(repairedNoisy.name,'고체지구물리학 및 실험 2');assert.equal(repairedNoisy.code,'721.222');assert.equal(repairedNoisy.offeringId,'721.222-001');
});
test('screen geometry joins grades in a separate right-hand OCR block by vertical position',()=>{
 const w=(text,x,y)=>({text,bbox:{x0:x,y0:y,x1:x+50,y1:y+20}});
 const data={blocks:[{paragraphs:[{lines:[{words:[w('교양 (3학점) 예시 099.001.001',20,100)]}]}]},{paragraphs:[{lines:[{words:[w('A+',900,101)]}]}]}]};
 assert.equal(O.parse(data,'2024-2').courses[0].grade,'A+');
});
test('screenshot reimport is idempotent and merging keyless manual rows never collapses unrelated subjects',()=>{
 const fresh=O.parse({text:sample},'2024-2').courses,once=T.merge([],fresh).courses;
 assert.equal(T.merge(once,fresh).courses.length,3);
 assert.equal(T.merge([{id:'a',name:'기존',term:'2024-2'}],[{id:'b',name:'추가',term:'2024-2'}]).courses.length,2);
 const pdf={...fresh[0],id:'pdf',subtitle:'000',transcriptKey:'2024-2|099.001|000'};
 const merged=T.merge([pdf],[fresh[0]]);assert.equal(merged.courses.length,1);assert.equal(merged.courses[0].id,'pdf');
 const distinct={...fresh[0],id:'other',subtitle:'003',name:'다른 과목',transcriptKey:'2024-2|099.001|003'};
 assert.equal(T.merge([],[fresh[0],distinct]).courses.length,2);
 assert.equal(T.merge([{...pdf,name:'다른 제목'}],[fresh[0]]).courses.length,2);
});
test('OCR is self hosted, lazy loaded, bounded, and clears image resources and worker',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../web/screenshot-import.js'),'utf8');
 assert.match(source,/cacheMethod:'none'/);assert.match(source,/worker\.terminate/);assert.match(source,/bitmap\.close/);assert.match(source,/canvas\.width=0/);
 assert.doesNotMatch(source,/https?:\/\/|localStorage|indexedDB|createObjectURL|fetch\(/);
 const folder=path.join(__dirname,'../web/vendor/tesseract'),meta=JSON.parse(fs.readFileSync(path.join(folder,'version.json'),'utf8'));
 for(const item of meta.files)assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(folder,item.file))).digest('hex'),item.sha256,item.file);
});
