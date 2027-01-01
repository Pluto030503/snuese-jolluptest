const {test}=require('node:test');
const assert=require('node:assert/strict');
global.EarthGraduation=require('../web/graduation-engine.js');
require('../web/academic-calendar.js');
const T=require('../web/transcript.js');
const S=require('../web/screenshot-import.js');
require('../web/graduation-ui.js');
const ui=GraduationUI,term='2025-1';
const row={id:'test',term,name:'가상 과목',code:'999.123',subtitle:'001',credits:3,grade:'S',courseType:'교양',category:'교양'};
const catalog=[{...row,section:'001'}];
T.load=async()=>catalog;
T.enrich=async rows=>rows;
function setup(checked,accepted){
 ui.resetSession();
 const state={profile:{year:2022},grades:[{...row,id:'old',code:'999.124',name:'기존 과목'}],audit:{programs:[],semesters:[term],cloudflareGradeConsent:checked}};
 const events=[],file={removeAttribute(){},files:[{}],value:'',addEventListener(key,f){this[key]=f;}};
 const shot={...file,dataset:{screenshotInput:term}};
 const toggle={checked,addEventListener(k,f){this[k]=f;}};
 global.document={getElementById:id=>({'verify-grades':toggle,'transcript-upload':file})[id]||null,
  querySelectorAll:s=>s==='[data-screenshot-input]'?[shot]:[],querySelector:()=>null};
 global.GradeVerify={dispose(){},cancel(){},screenshot:async()=>[],run:async()=>({courses:accepted,skipped:['<제외>']})};
 global.ProgramPdf={extract:async()=>({pages:[{text:'2025 1학기 999.123 001 3 S 교양 N 학기성적 가상 과목'}]})};
 S.read=async()=>({courses:accepted});
 ui.bind(state,{save(){events.push('save');return true;},render(){},notify(msg){events.push(msg);}});
 return {file,shot,state,events,toggle,html:()=>ui.grades(state,{heading:()=>'',stat:()=>'',icon:()=>''})};
}
for(const type of ['file','shot']){
 test(type+' verified rows save without another click and no excluded rows appear',async()=>{
  const x=setup(true,[{...row}]);
  await x[type].change({target:x[type]});
  assert.deepEqual(x.events,['save']);assert.equal(x.state.grades.length,2);
  assert.equal(x.state.grades[0].name,'기존 과목');
  if(type==='shot')assert.doesNotMatch(x.html(),/class="import-report"|과목을 반영했어요/);
  else assert.match(x.html(),/1과목을 반영했어요/);
  assert.doesNotMatch(x.html(),/제외한|&lt;제외&gt;|<제외>/);assert.doesNotMatch(x.html(),/screenshot-review-form/);
 });
 test(type+' zero matches does not update any records',async()=>{
  const x=setup(true,[]),before=JSON.stringify(x.state);
  await x[type].change({target:x[type]});
  assert.deepEqual(x.events,[]);assert.equal(JSON.stringify(x.state),before);
  assert.match(x.html(),/반영할 과목이 없어요/);
 });
}
test('local import saves a clear match and skips uncertain grades',async()=>{
 const x=setup(false,[{...row},{...row,id:'other',code:'999.122',grade:'',ocrGradeUnclear:true}]);
 await x.shot.change({target:x.shot});
 assert.deepEqual(x.events,['save']);assert.equal(x.state.grades.length,2);
 assert.doesNotMatch(x.html(),/screenshot-review-form/);
});


test('consent is saved immediately, isolated by account, and can be revoked',()=>{
 const x=setup(false,[]);
 const enabled=/id="verify-grades" checked/;
 assert.doesNotMatch(x.html(),enabled);
 x.toggle.checked=true;x.toggle.change({currentTarget:x.toggle});
 assert.deepEqual(x.events,['save']);
 assert.match(x.html(),enabled);
 const record=JSON.stringify(x.state);
 const y=setup(false,[]);
 assert.doesNotMatch(y.html(),enabled);
 Object.assign(y.state,JSON.parse(record));
 assert.match(y.html(),enabled);
 const z=setup(true,[]);
 z.toggle.checked=false;z.toggle.change({currentTarget:z.toggle});
 assert.deepEqual(z.events,['save']);
 assert.equal(z.state.audit.cloudflareGradeConsent,false);
 assert.doesNotMatch(z.html(),enabled);
 z.state.audit.cloudflareGradeConsent='true';
 assert.doesNotMatch(z.html(),enabled);
});
