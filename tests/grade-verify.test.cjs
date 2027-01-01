const test=require('node:test'),assert=require('node:assert/strict');
require('../web/transcript.js');
require('../web/grade-verify.js');
const term='2025-1',row=['테스트 2','999.123','007',3,'전선'];
const catalog=new Map([[term,[{name:row[0],code:row[1],section:row[2],credits:3}]]]);
const decide=(l,r,prior=[])=>GradeVerify.decide('shot',l,r,null,term,catalog,prior);
test('a rejected row never shifts subsequent marks',()=>{
 const v=decide([null,row],['F','S']);
 assert.equal(v.courses.length,1);assert.equal(v.courses[0].grade,'S');
 assert.equal(v.courses[0].courseType,'전공선택');assert.equal(v.skipped.length,1);
});
test('conflicts and duplicate records are not accepted',()=>{
 const prior=decide([row],['B0']).courses;
 assert.equal(decide([row],['F'],prior).courses.length,0);
 assert.equal(prior[0].grade,'B0');
 assert.equal(decide([row,row],['F','F']).courses.length,0);
 for(const [i,v] of [[0,'테스트 1'],[1,'999.124'],[2,'001'],[3,2],[4,'기타']]){
  const copy=row.slice();copy[i]=v;assert.equal(decide([copy],['A+']).courses.length,0);
 }
});
test('PDF mark must also match text layer',()=>{
 const src=decide([row],['B0']).courses;
 assert.equal(GradeVerify.decide('pdf',[row],['B-'],src,null,catalog,[]).courses.length,0);
 assert.equal(GradeVerify.decide('pdf',[row],['B0'],src,null,catalog,[]).courses.length,1);
});
test('worker compares reordered slots and validates output',async()=>{
 const {agree,clean,default:worker}=await import('../scripts/cloudflare/worker.mjs');
 assert.deepEqual(agree(['A0','F','S'],['S','A0','B-'],[1,2,0]),['A0',null,'S']);
 assert.equal(clean('O','grade'),null);assert.deepEqual(clean(row,'shot'),row);
 const req=new Request('https://example.org/verify',{method:'POST',body:'{}',headers:{Origin:'https://pluto030503.github.io','Content-Length':'2','Content-Type':'application/json'}});
 assert.equal((await worker.fetch(req,{})).status,401);
});
test('consent is optional, above the upload panel and independent of the details dialog',async()=>{
 globalThis.EarthGraduation=require('../web/graduation-engine.js');
 require('../web/academic-calendar.js');require('../web/graduation-ui.js');
 const html=GraduationUI.grades({profile:{year:2022},grades:[],audit:{programs:[],semesters:[]}},{heading:()=>'',stat:()=>'',icon:()=>''});
 const pos=html.indexOf('id="verify-grades"');
 assert.ok(pos>=0&&pos<html.indexOf('class="panel transcript-upload"'));
 assert.match(html,/id="verify-grades"><span>PDF와 스크린샷을 Cloudflare로 분석하는 것에 동의합니다\.<\/span><\/label>\s*<button[^>]+aria-controls="verify-info">자세히 보기/);
 assert.match(html,/<dialog[^>]+id="verify-info"/);
 global.document={getElementById:()=>({checked:false})};
 try{for(const kind of ['pdf','shot'])assert.equal(await GradeVerify.run({kind}),null);}
 finally{delete global.document;}
});
test('repeated section numbers are removed only if both readings agree',async()=>{
 const {clean,agree}=await import('../scripts/cloudflare/worker.mjs');
 const full=['테스트 2 999.123.007','999.123.007','007','3','전선'];
 assert.deepEqual(clean(full,'shot'),row);
 assert.deepEqual(clean([row[0],'999.123.007',7,3,'전선'],'shot'),row);
 assert.equal(clean([row[0],'999.123.008','007',3,'전선'],'shot'),null);
 assert.equal(clean(full,'pdf'),null);
 const rows=Array.from({length:9},()=>clean(full,'shot'));
 assert.deepEqual(agree(rows,Array(9).fill(row),[1,2,3,4,5,6,7,8,0]),Array(9).fill(row));
});
test('no confirmation dialogs, retry failed batch, retain row pairing and dispose images',async t=>{
 const original={document:global.document,fetch:global.fetch,load:Transcript.load,account:global.AccountService};
 t.after(()=>{global.document=original.document;global.fetch=original.fetch;Transcript.load=original.load;global.AccountService=original.account;});
 const consent={checked:true,isConnected:true};
 let calls=0,dialogs=0;
 global.document={getElementById:()=>consent,body:{append(){}},createElement:()=>({
  getContext(){const ids=[];this.toDataURL=()=>'image/png,'+ids.join('-');return {fillRect(){},drawImage:c=>ids.push(c.id)};},
  setAttribute(){},append(){},remove(){},showModal(){assert.ok(calls>0);dialogs++;queueMicrotask(()=>this.close('yes'));},
  close(v){this.returnValue=v;this.onclose();}
 })};
 global.AccountService={session:{},refreshToken:async()=>{}};
 const items=Array.from({length:9},(_,i)=>({code:'999.10'+i,name:'연습 '+i,section:'007',credits:3}));
 Transcript.load=async()=>items;
 const cells=items.map((_,id)=>({left:{width:100,height:100,id},right:{width:100,height:100,id}}));
 global.fetch=async(_,o)=>{
  const {images,kind,order}=JSON.parse(o.body);
  if(kind==='grade')assert.equal(order.length,9);
  else assert.ok(order.length<=5);
  if(++calls===1)return Response.json({reason:'count',rows:order.map(()=>null)});
  return Response.json({rows:images[0].split('-').map(i=>kind==='grade'?Transcript.grades[i]:[items[i].name,items[i].code,'007',3,'전선'])});
 };
 const result=await GradeVerify.run({kind:'shot',term,cells,existing:[]});
 assert.equal(dialogs,0);assert.equal(cells.length,0);
 assert.deepEqual(result.courses.map(c=>c.grade),Transcript.grades.slice(0,9));
});
