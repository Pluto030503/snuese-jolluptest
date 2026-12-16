const {test}=require('node:test'),assert=require('node:assert/strict'),O=require('../web/screenshot-import.js');
for(const count of [2,3,4,7])test(`wrapped course in ${count} lines keeps numeric title, code and grade in one course`,()=>{
 const pieces=Array.from({length:count},(_,i)=>'긴이름'+i);const text='건수: 2\n전필 (3학점) '+pieces[0]+' A-\n'+pieces.slice(1).join('\n')+' 2\n721.222.001\n교양 (3학점) 다음 과목 099.001.001 B+';
 const r=O.parse({text},'2024-2');assert.equal(r.courses.length,2);assert.equal(r.courses[0].name,pieces.join(' ')+' 2');assert.equal(r.courses[0].code,'721.222');assert.equal(r.courses[0].grade,'A-');assert.equal(r.courses[1].name,'다음 과목');
});
test('wrapped category, credit label, name and code can occupy separate lines',()=>{const r=O.parse({text:'전필\n(3학점)\n긴 과목명\n실험 2\n721.222.\n001\nA0'},'2024-2');assert.equal(r.courses[0].name,'긴 과목명 실험 2');assert.equal(r.courses[0].code,'721.222');assert.equal(r.courses[0].subtitle,'001');});
test('horizontal table borders define unequal row heights at different pixel scales',()=>{
 for(const scale of [1,2,3]){const width=100*scale,height=400*scale,pixels=new Uint8ClampedArray(width*height*4).fill(255);for(const y of [20,90,210,280].map(y=>y*scale))for(let x=0;x<width;x++){const i=(y*width+x)*4;pixels[i]=pixels[i+1]=pixels[i+2]=180;}const r=O.tableBands(pixels,width,height);assert.equal(r.length,3);assert.ok(r[1].height>r[0].height);}
});
test('close name correction stays unique and never changes a terminal course number',()=>{
 const rows=[{id:'a',code:'721.222',section:'001',credits:3,name:'고체지구물리학 및 실험 2'}];
 const c={name:'고제지구물리학 및 실험 2',credits:3,term:'2024-2',subtitle:'001',code:''};const r=O.matchCatalog(c,rows);assert.equal(r.name,rows[0].name);assert.equal(r.ocrNeedsReview,true);
 assert.equal(O.matchCatalog({...c,name:'고체지구물리학 및 실험 1'},rows).ocrCatalogMatched,false);
 assert.equal(O.matchCatalog(c,[...rows,{...rows[0],id:'b',code:'999.222',name:'고제지구물리학 및 실험 2'}]).code,'999.222');
 const ambiguous=O.matchCatalog({...c,name:'고체지구물리학 및 실엄 2'},[...rows,{...rows[0],id:'b',code:'999.222',name:'고체지구물리학 및 실연 2'}]);assert.equal(ambiguous.ocrCatalogMatched,false);
});
test('app section digits can wrap inside the section without consuming the numeric title',()=>{
 for(const split of ['0\n17','01\n7','0 1 7']){
  const [c]=O.parse({text:'교직 (2학점) 가상 교육 2 T9999.000300.'+split+' B0'},'2024-1').courses;
  assert.deepEqual([c.name,c.code,c.subtitle,c.grade],['가상 교육 2','T9999.000300','017','B0']);
 }
});
test('grade ink must be in the grade column and in the correct band',()=>{
 const data=new Uint8ClampedArray(100*100*4).fill(255);
 for(const [x,y] of [[10,15],[85,55]])for(let i=0;i<10;i++)data.fill(30,4*(y*100+x+i)+1,4*(y*100+x+i)+3);
 const rows=[{top:10,height:20},{top:50,height:30}];
 assert.deepEqual(O.gradeRows(data,100,rows),[rows[1]]);
});
test('printed code survives when a different semester has a renumbered subject',()=>{
 const [c]=O.parse({text:'교양 (3학점) 예시 2 099.123.007 AO'},'2024-1').courses;
 const result=O.matchCatalog(c,[{name:'예시 2',code:'C10.321',section:'001'}]);
 assert.equal(result.ocrIdentityConflict,true);assert.equal(result.code,'099.123');assert.equal(result.subtitle,'007');
});
