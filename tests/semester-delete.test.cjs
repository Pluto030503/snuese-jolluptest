const {test}=require('node:test');
const assert=require('node:assert/strict');
global.EarthGraduation=require('../web/graduation-engine.js');
require('../web/academic-calendar.js');
require('../web/transcript.js');
require('../web/graduation-ui.js');
const ui=global.GraduationUI;
function setup(t){
 const state={profile:{year:2022},audit:{programs:[],semesters:['2023-1','2023-summer']},
  grades:['2023-1','2023년 1학기','2023-2',''].map((term,i)=>({term,id:'c'+i,name:'과목 '+i,category:'교양',credits:2,grade:'A0'}))};
 const undo={},buttons=['2023-1','2023-summer','2023-2','unspecified'].map(term=>({dataset:{deleteSemester:term},addEventListener(k,f){this[k]=f;}}));
 const events=[],h={heading:()=>'',icon:()=>'',stat:()=>''};
 global.document={getElementById:id=>id==='undo-semester'?{addEventListener(k,f){undo[k]=f;}}:null,
  querySelectorAll:s=>s==='[data-delete-semester]'?buttons:[],querySelector:()=>null};
 global.confirm=msg=>{events.push(msg);return true;};
 ui.bind(state,{save:()=>{events.push('save');return true;},render(){},notify(){}});
 t.after(()=>{delete global.document;delete global.confirm;ui.resetSession();});
 return {state,events,buttons,undo,html:()=>ui.grades(state,h)};
}
test('cancel, delete only the selected term, and restore all its courses',t=>{
 const {state,events,buttons,undo,html}=setup(t);
 assert.equal(html().match(/data-delete-semester=/g).length,4);
 const original=JSON.stringify(state),confirm=global.confirm;
 global.confirm=()=>false;buttons[0].click();assert.equal(JSON.stringify(state),original);
 global.confirm=confirm;buttons[0].click();assert.match(events[0],/2과목/);
 assert.deepEqual(state.grades.map(r=>r.id),['c2','c3']);assert.doesNotMatch(html(),/data-semester="2023-1"/);
 assert.match(html(),/id="undo-semester"/);
 undo.click();assert.deepEqual(state.grades.map(r=>r.id).sort(),['c0','c1','c2','c3']);
 assert.equal(events.filter(x=>x==='save').length,2);
});
test('empty seasonal term can be deleted without losing any courses',t=>{
 const {state,buttons,undo,html}=setup(t);
 buttons[1].click();assert.equal(state.grades.length,4);
 assert.doesNotMatch(html(),/data-semester="2023-summer"/);
 undo.click();assert.match(html(),/data-semester="2023-summer"/);
});
test('undo cannot reinsert an earlier account’s grades',t=>{
 const {state,buttons,undo}=setup(t);
 buttons[0].click();ui.resetSession();undo.click();assert.equal(state.grades.length,2);
});
