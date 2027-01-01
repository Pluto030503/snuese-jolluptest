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
 const state={profile:{year:2022},grades:[{...row,id:'old',code:'999.124',name:'기존 과목'}],audit:{programs:[],semesters:[term]}};
 const events=[],file={removeAttribute(){},files:[{}],value:'',addEventListener(key,f){this[key]=f;}};
 const shot={...file,dataset:{screenshotInput:term}};
 global.document={getElementById:id=>({'verify-grades':{checked},'transcript-upload':file})[id]||null,
  querySelectorAll:s=>s==='[data-screenshot-input]'?[shot]:[],querySelector:()=>null};
 global.GradeVerify={dispose(){},cancel(){},screenshot:async()=>[],run:async()=>({courses:accepted,skipped:['<제외>']})};
 global.ProgramPdf={extract:async()=>({pages:[{text:'2025 1학기 999.123 001 3 S 교양 N 학기성적 가상 과목'}]})};
 S.read=async()=>({courses:accepted});
 ui.bind(state,{save(){events.push('save');return true;},render(){},notify(msg){events.push(msg);}});
 return {file,shot,state,events,html:()=>ui.grades(state,{heading:()=>'',stat:()=>'',icon:()=>''})};
}
for(const type of ['file','shot']){
 test(type+' verified rows save without another click and exclusions stay inline',async()=>{
  const x=setup(true,[{...row}]);
  await x[type].change({target:x[type]});
  assert.deepEqual(x.events,['save']);assert.equal(x.state.grades.length,2);
  assert.equal(x.state.grades[0].name,'기존 과목');
  assert.match(x.html(),/&lt;제외&gt;/);assert.doesNotMatch(x.html(),/screenshot-review-form/);
 });
 test(type+' zero matches does not update any records',async()=>{
  const x=setup(true,[]),before=JSON.stringify(x.state);
  await x[type].change({target:x[type]});
  assert.deepEqual(x.events,[]);assert.equal(JSON.stringify(x.state),before);
  assert.match(x.html(),/기존 기록은 그대로/);
 });
}
test('local import saves a clear match and leaves uncertain grades for review',async()=>{
 const x=setup(false,[{...row},{...row,id:'other',code:'999.122',grade:'',ocrGradeUnclear:true}]);
 await x.shot.change({target:x.shot});
 assert.deepEqual(x.events,['save']);assert.equal(x.state.grades.length,2);
 assert.match(x.html(),/screenshot-review-form/);
});

