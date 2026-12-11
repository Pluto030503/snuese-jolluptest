const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../web/transcript.js');
const E=require('../web/graduation-engine.js');

test('GPA display truncates to two decimal places under SNU Article 10',()=>{
 assert.equal(E.formatGpa(51.7/15),'3.44');assert.equal(E.formatGpa(53.5/15),'3.56');
 assert.equal(E.formatGpa(4.3),'4.30');assert.equal(E.formatGpa(null),'—');
});

test('transcript parser reads terms, course codes, categories, grades and pending rows without subtotal rows',()=>{
 const result=T.parse([{page:1,text:'년도 학기 교과목번호\n2022 1학기 034.001 000 3 B0 교양 N 학기성적 예시 교과목\n소계 이수학점 3\n2026 여름학기T2184.001300 000 1 S 교직 N 학기성적 교육과목\n2026 2학기 M3500.003400 000 3 ※ 일선 N 학기성적 진행과목'}]);
 assert.equal(result.courses.length,3);assert.equal(result.pending,1);
 assert.deepEqual(result.semesters,['2022-1','2026-summer','2026-2']);
 assert.equal(result.courses[0].code,'034.001');assert.equal(result.courses[1].courseType,'교직');assert.equal(result.courses[2].grade,'');
});

test('malformed candidate rows fail the entire import instead of dropping courses',()=>{
 assert.throws(()=>T.parse([{page:1,text:'2022 1학기 034.001 000 3 A0 교양 N 학기성적 정상과목\n2022 1학기 읽지 못한 행'}]),/1개 행/);
});

test('positioned PDF items are ordered into rows despite original text item ordering',()=>{
 const items=[{str:'학기성적 과목',x:300,y:400},{str:'000 3 A+ 교양 N',x:150,y:400},{str:'2024 1학기 034.001',x:20,y:400}];
 assert.equal(T.parse([{page:1,items}]).courses[0].name,'과목');
});

test('pending grades do not earn credits or lower GPA and finalizing them updates both',()=>{
 const a={id:'a',name:'과목가',credits:3,grade:'A0',category:'일반선택',term:'2024-1'},b={id:'b',name:'과목나',credits:3,grade:'',pending:true,category:'일반선택',term:'2024-2'};
 let r=E.evaluate({profile:{year:2024},courses:[a,b]});assert.equal(r.summary.earnedCredits,3);assert.equal(r.summary.overallGpa,4);
 r=E.evaluate({profile:{year:2024},courses:[a,{...b,grade:'F',pending:false}]});assert.equal(r.summary.earnedCredits,3);assert.equal(r.summary.overallGpa,2);
});

test('repeated imports merge by course identity, preserve explicit corrections, and leave other courses intact',()=>{
 const row={id:'new',transcriptKey:'2024-1|034.001|000',term:'2024-1',code:'034.001',name:'과목',credits:3,grade:'B0',pending:false};
 const old={...row,id:'old',grade:'A+',transcriptOverrides:{grade:true}};
 const other={id:'other',name:'다른 과목',credits:1,grade:'S'};
 const result=T.merge([old,other],[row]);assert.equal(result.courses.length,2);assert.equal(result.courses[0].id,'old');assert.equal(result.courses[0].grade,'A+');
 assert.equal(T.merge(result.courses,[row]).courses.length,2);
});

test('professor and language follow the selected actual section and mixed sections stay undecided',()=>{
 const c={category:'교양',offerings:[{id:'a',professor:'교수 가',section:'001',language:'한국어'},{id:'b',professor:'교수 나',section:'002',language:'영어'}]};
 assert.equal(T.applyOffering(c,'').englishTaught,null);
 assert.equal(T.applyOffering(c,'b').englishTaught,true);assert.equal(T.applyOffering(c,'b').professor,'교수 나');
});

test('course autocomplete returns every prefix match while combining sections of the same course',()=>{
 const rows=[{name:'지구과학',code:'a',section:'001'},{name:'지구과학',code:'a',section:'002'},{name:'지구과학교육론',code:'b'},{name:'해양지구과학',code:'c'},{name:'지구과학',code:'d'}];
 const found=T.search(rows,'지구');assert.equal(found.length,3);assert.ok(found.every(c=>c.name.startsWith('지구')));
 assert.equal(T.search(rows,'').length,0);
 assert.equal(T.search(Array.from({length:150},(_,i)=>({name:'수학 '+i,code:String(i)})),'수학').length,150);
});

test('semester panels contain per-term credit and GPA boxes without the old summary footnotes',()=>{
 globalThis.EarthGraduation=E;require('../web/academic-calendar.js');require('../web/graduation-ui.js');
 const state={profile:{year:2022},grades:[{id:'a',name:'과목',term:'2022-1',category:'일반선택',credits:3,grade:'A0'}],audit:{programs:[],semesters:['2022-1']}};
 const html=GraduationUI.grades(state,{heading:(t,e='')=>t+e,stat:(t,v,u,foot)=>`<div>${t}${v}${u}${foot}</div>`,icon:()=>''});
 assert.equal((html.match(/class="semester-summary-card"/g)||[]).length,2);
 assert.match(html,/4\.00<small>\/ 4\.3/);
 assert.doesNotMatch(html,/이수한 과목을 합산|F 포함|지금까지 입력한 수업/);
});
