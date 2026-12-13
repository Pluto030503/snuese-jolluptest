const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../web/program-rules.js');
const E=require('../web/graduation-engine.js');
function program(major,type='double'){
 const item=P.data.items.find(p=>p.major===major);
 return P.hydrate({id:'p',catalogId:item.id,major,name:item.name,college:item.college,department:item.department,type,approved:true,approvalTerm:'2026-1'},{year:2022});
}
function course(code,name,department='노어노문학과',extra={}){
 const id='offering:'+code;
 return {id:code,code,name,credits:3,grade:'A0',term:'2024-1',category:'전공',courseType:'전공선택',provider:'other',assignments:[],assignmentMode:'automatic',offeringDepartment:department,offeringId:id,catalogIdentity:{code,name,department,category:'전공선택'},offerings:[{id,code,name,department,college:'인문대학',category:'전선'}],...extra};
}
function checks(p,rows,all=rows){return P.checks(p,rows,rows,{allPassed:all});}
function milestone(p,rows,id,all=rows){return checks(p,rows,all).find(c=>c.id==='program:p:milestone:'+id);}

test('Religion minor requires one of two core subjects without imposing double-major foreign or thesis obligations',()=>{
 const p=program('종교학과','minor');
 assert.equal(p.autoRule.minimumCredits,21);assert.equal(p.autoRule.minimumRequiredCredits,3);
 const rows=[course('114.322','한국종교','종교학과',{provider:'p',assignments:['p']})];
 assert.equal(P.progress(p,rows).groups[0].missing.length,0);
 assert.ok(!p.autoRule.milestones.length);assert.equal(p.autoRule.minimumForeignLanguageCourses,undefined);
});

test('Religion second foreign language requires three credits and C-minus; two credits or S do not prove the threshold',()=>{
 const p=program('종교학과');
 const foreign=course('language','중급독일어 1','독어독문학과',{category:'교양',generalArea:'외국어',grade:'C-'});
 assert.equal(milestone(p,[],'second-language',[foreign]).status,'met');
 assert.equal(milestone(p,[],'second-language',[{...foreign,credits:2}]).status,'unknown');
 assert.equal(milestone(p,[],'second-language',[{...foreign,grade:'S'}]).status,'unknown');
 const own=course('114.322','한국종교','종교학과',{provider:'p',assignments:['p'],lectureLanguage:'영어'});
 assert.equal(milestone(p,[own],'religion-foreign').status,'met');
 assert.equal(milestone(p,[{...own,credits:2}],'religion-foreign').status,'unknown');
});

test('Russian language course alternative requires two distinct courses, six credits and at least B-minus',()=>{
 const p=program('러시아학','linked');
 const language=[course('lang1','중급러시아어 1','노어노문학과',{category:'교양',grade:'B-'}),course('lang2','중급러시아어 2','노어노문학과',{category:'교양',grade:'B-'})];
 assert.equal(milestone(p,[],'russian-language',language).status,'met');
 assert.equal(milestone(p,[],'russian-language',[language[0],{...language[1],grade:'C+'}]).status,'unknown');
 assert.equal(milestone(p,[],'russian-language',[language[0],{...language[1],grade:'S'}]).status,'unknown');
 assert.equal(milestone(p,[],'russian-language',language.map(c=>({...c,credits:2}))).status,'unknown');
 assert.equal(milestone(p,[],'russian-language',language.map((c,i)=>({...c,name:'초급러시아어 '+(i+1)}))).status,'unknown');
 p.milestoneRuleKey=p.autoRule.variantId;p.completedMilestones={'russian-language':true};
 assert.equal(milestone(p,[],'russian-language',[]).status,'met');
});

test('Russian area groups inspect credits allocated to that degree rather than every passed course',()=>{
 const p=program('러시아학','linked');
 const linked=[course('1061.301','노문사적강독'),course('1061.302','유라시아 대륙의 탈공산주의 이행')];
 assert.equal(milestone(p,[],'russian-linked',linked).status,'unknown');
 assert.equal(milestone(p,linked,'russian-linked',linked).status,'met');
 const rows=[course('100.166','러시아학입문'),...linked,course('100.121','세계속의 러시아어'),course('106.243','러시아인의 세계와 언어'),course('206.211','민속학','인류학과'),course('200.104','국제정치학개론','정치외교학부')];
 const result=E.evaluate({profile:{year:2022},programs:[p],courses:rows});
 assert.equal(result.summary.programGpas.find(p=>p.id==='p').earnedCredits,21);
 for(const id of ['linked','humanities','social'])assert.equal(result.checks.find(c=>c.id==='program:p:milestone:russian-'+id).status,'met');
});

test('Only explicitly identical Russian courses share a retake identity, even before the linked degree is added',()=>{
 const old=course('100.124','러시아예술과 문화'),recent=course('M1242.002900','이콘과 차르와 혁명으로 본 러시아문화');
 assert.equal(P.equivalenceKey(old),P.equivalenceKey(recent));assert.ok(P.equivalenceKey(old));
 let result=E.evaluate({profile:{year:2022},courses:[old,recent]});
 assert.equal(result.summary.totalCredits,0);assert.ok(result.checks.some(c=>c.id.startsWith('repeat:')));
 result=E.evaluate({profile:{year:2022},courses:[old,{...recent,counted:true}]});
 assert.equal(result.summary.totalCredits,3);assert.equal(recent.counted,undefined);
 const separate=[course('100.122A','러시아문학과 사상의 흐름'),course('M1242.000400','동유럽 문학과 사회')];
 assert.equal(P.equivalenceKey(separate[0]),null);assert.equal(P.equivalenceKey(separate[1]),null);
 assert.equal(E.evaluate({profile:{year:2022},courses:separate}).summary.totalCredits,6);
});

test('Anthropology accepts verified external undergraduate majors with a nine-credit cap and never takes home-major courses automatically',()=>{
 const p=program('인류학과');
 const outside=Array.from({length:4},(_,i)=>{const c=course('outside'+i,'타과 전공과목 '+i,'철학과');return {...c,offerings:c.offerings.map(o=>({...o,academicCareer:'학사'}))};});
 let result=E.evaluate({profile:{year:2022},programs:[p],courses:outside.slice(0,3)});
 assert.equal(result.summary.programGpas.find(p=>p.id==='p').earnedCredits,9);
 assert.equal(result.checks.find(c=>c.id==='program:p:externalLimit').status,'met');
 result=E.evaluate({profile:{year:2022},programs:[p],courses:outside});
 assert.equal(result.checks.find(c=>c.id==='program:p:externalLimit').status,'deficit');
 assert.equal(result.checks.find(c=>c.id==='program:p:ownCredits').target,30);
 const home=course('earth','지학과 개설 전공','지구과학교육과');
 assert.deepEqual(P.linkCourse(home,[p]).assignments,['home']);
 const graduate={...outside[0],offerings:outside[0].offerings.map(o=>({...o,category:'전공'}))};
 assert.deepEqual(P.linkCourse(graduate,[p]).assignments,[]);
});
