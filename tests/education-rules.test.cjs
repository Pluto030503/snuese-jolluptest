const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../web/program-rules.js');
function program(type='double'){const item=P.data.items.find(p=>p.major==='교육학과');return P.hydrate({id:'edu',catalogId:item.id,major:item.major,department:item.department,type,approved:true,approvalTerm:'2026-1'},{year:2022});}
function c(code,name,credits=3){return {id:code,code,name,credits,grade:'A0',category:'전공',courseType:'전공필수',provider:'edu'};}
test('Education separates the 52-credit double curriculum and nine elective subject-education credits from the 21-credit minor',()=>{
 const p=program(),minor=program('minor');assert.equal(p.autoRule.minimumCredits,52);assert.equal(p.autoRule.minimumRequiredCredits,6);assert.equal(p.autoRule.minimumElectiveCredits,46);
 assert.equal(minor.autoRule.minimumCredits,21);assert.equal(minor.autoRule.minimumElectiveCredits,15);assert.equal(minor.autoRule.groups.length,1);
 const rows=[c('700.109','교육학개론'),c('701.411A','교육사'),c('701.323A','교육학교과 논리 및 논술'),c('701.321A','교육학교과교재 및 연구법'),c('701.427A','교육학교과교육론')];
 const progress=P.progress(p,rows);assert.equal(progress.required.current,6);assert.equal(progress.elective.current,9);assert.ok(progress.groups.every(g=>!g.missing.length));
});
test('The two-credit teaching introduction cannot silently satisfy the three-credit Education major introduction',()=>{
 const p=program(),rows=[c('701.101A','교육학개론',2),c('701.411A','교육사')];
 assert.deepEqual(P.progress(p,rows).groups[0].missing,['교육학개론']);
});
test('Social Education keeps cohort-specific required credits, a foreign-major three-credit condition and its 30-credit minor distinct',()=>{
 const item=P.data.items.find(p=>p.major==='사회교육과');
 const hydrate=(type,year)=>P.hydrate({id:'social',catalogId:item.id,major:item.major,department:item.department,type,approved:true,approvalTerm:'2026-1'},{year});
 const old=hydrate('double',2022),recent=hydrate('double',2025),minor=hydrate('minor',2022);
 assert.equal(old.autoRule.minimumCredits,52);assert.equal(Number.isFinite(old.autoRule.minimumRequiredCredits),false);
 assert.equal(recent.autoRule.minimumRequiredCredits,39);assert.equal(recent.autoRule.requiredClassificationComplete,false);
 assert.equal(minor.autoRule.minimumCredits,30);assert.equal(minor.autoRule.minimumRequiredCredits,30);assert.deepEqual(minor.autoRule.milestones,[]);
 const foreign=c('foreign','외국어진행',3);foreign.provider='social';foreign.lectureLanguage='독일어';
 const status=rows=>P.checks(recent,rows,rows).find(c=>c.id==='program:social:milestone:own-foreign').status;
 assert.equal(status([foreign]),'met');assert.equal(status([{...foreign,credits:2}]),'unknown');assert.equal(status([{...foreign,provider:'other'}]),'unknown');
 assert.ok(P.progress(recent,[c('wrong','사회과 논리 및 논술',2)]).groups[0].missing.length);
});
test('English Education separates twelve core subjects (33 credits) from its extra mandatory elective reading course',()=>{
 const item=P.data.items.find(p=>p.major==='영어교육과'),p=P.hydrate({id:'engedu',catalogId:item.id,major:item.major,department:item.department,type:'double',approved:true,approvalTerm:'2026-1'},{year:2022});
 const core=p.autoRule.groups[0].courses;assert.equal(core.length,12);assert.equal(core.reduce((sum,c)=>sum+c.credits,0),33);
 assert.equal(p.autoRule.minimumCredits,52);assert.equal(p.autoRule.minimumElectiveCredits,19);assert.equal(p.autoRule.minimumGpa,2);
 const rows=core.map(c=>({...c,id:c.code,grade:'A0',provider:'engedu',courseType:'전공필수'}));let progress=P.progress(p,rows);
 assert.equal(progress.required.current,33);assert.ok(progress.groups[1].missing.length);
 rows.push({id:'reading',name:'영어독해',code:'M1848.000500',credits:3,grade:'A0',provider:'engedu',courseType:'전공선택'});progress=P.progress(p,rows);
 assert.equal(progress.groups[1].missing.length,0);assert.equal(progress.elective.current,3);
});
test('English Education minor uses fifteen required and six elective credits without copying the double thesis and twelve-course list',()=>{
 const item=P.data.items.find(p=>p.major==='영어교육과'),p=P.hydrate({id:'engedu',catalogId:item.id,type:'minor',approved:true,approvalTerm:'2026-1'},{year:2022});
 assert.equal(p.autoRule.minimumCredits,21);assert.equal(p.autoRule.minimumRequiredCredits,15);assert.equal(p.autoRule.minimumElectiveCredits,6);
 assert.deepEqual(p.autoRule.groups,[]);assert.deepEqual(p.autoRule.milestones,[]);assert.equal(p.autoRule.requiredClassificationComplete,false);
});

