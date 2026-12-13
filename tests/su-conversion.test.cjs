const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../web/program-rules.js');
const E=require('../web/graduation-engine.js');
const T=require('../web/transcript.js');
globalThis.EarthGraduation=E;globalThis.ProgramRules=P;
require('../web/academic-calendar.js');require('../web/graduation-ui.js');
function program(){const item=P.data.items.find(p=>p.major==='종교학과');return P.hydrate({id:'p',catalogId:item.id,major:item.major,department:item.department,type:'double',approved:true,approvalTerm:'2026-1'},{year:2022});}
function course(extra={}){return {id:'su',code:'114.322',name:'한국종교',credits:3,grade:'S',term:'2024-1',category:'일반선택',provider:'other',assignments:[],assignmentMode:'automatic',offeringDepartment:'종교학과',offeringId:'o',catalogIdentity:{code:'114.322',name:'한국종교',department:'종교학과',category:'전공필수'},offerings:[{id:'o',code:'114.322',name:'한국종교',department:'종교학과',category:'전필'}],...extra};}
function evaluate(c){return E.evaluate({profile:{year:2022},programs:[program()],courses:[c]});}
function earned(r){return r.summary.programGpas.find(p=>p.id==='p').earnedCredits;}

test('the university S/U conversion policy starts with summer 2022, including seasonal terms',()=>{
 for(const term of ['2020-1','2022-1'])assert.equal(P.suConversionStatus(program(),{term}),false);
 for(const term of ['2022-summer','2022-2','2022-winter','2026-1'])assert.equal(P.suConversionStatus(program(),{term}),true);
 assert.equal(P.suConversionStatus(program(),{term:''}),null);
});
test('a general S needs its grading method before automatic major conversion, while total earned credits remain',()=>{
 const r=evaluate(course());assert.equal(earned(r),0);assert.equal(r.summary.earnedCredits,3);
 assert.ok(r.checks.some(c=>c.id==='suMethod:su:p'&&c.status==='unknown'));
 const native=evaluate(course({gradingMethod:'native-su'}));assert.equal(earned(native),3);
 assert.ok(!native.checks.some(c=>c.id.startsWith('suMethod:')));
 const converted=evaluate(course({gradingMethod:'converted-su'}));assert.equal(earned(converted),0);
 assert.ok(!converted.checks.some(c=>c.id.startsWith('suMethod:')));
});
test('existing major S grades and pre-policy general S remain eligible; forced converted S does not',()=>{
 assert.equal(earned(evaluate(course({category:'전공',courseType:'전공필수'}))),3);
 assert.equal(earned(evaluate(course({term:'2022-1'}))),3);
 const r=evaluate(course({category:'전공',courseType:'전공필수',gradingMethod:'converted-su'}));
 assert.equal(earned(r),0);assert.ok(r.checks.some(c=>c.id==='suConverted:su:p'&&c.status==='deficit'));
 assert.ok(!evaluate(course({preMajorRecognitionDisabled:true})).checks.some(c=>c.id.startsWith('suMethod:')));
});
test('S/U grading choice survives reimport and credit edits but is cleared for a different subject, term or section',()=>{
 const c=course({gradingMethod:'native-su',englishTaughtOverride:'yes',transcriptKey:'2024-1|114.322',transcriptOverrides:{gradingMethod:true}});
 assert.equal(T.merge([c],[course({transcriptKey:c.transcriptKey})]).courses[0].gradingMethod,'native-su');
 assert.equal(GraduationUI.updateCourse(c,{credits:2}).gradingMethod,'native-su');
 for(const change of [{code:'other'},{name:'다른 과목'},{term:'2025-1'},{offeringId:'new'}]){
  const next=GraduationUI.updateCourse(c,change);assert.equal(next.gradingMethod,undefined);assert.equal(next.transcriptOverrides.gradingMethod,undefined);
 }
 assert.equal(GraduationUI.updateCourse(c,{offeringId:'new'}).englishTaughtOverride,'yes');
 const html=GraduationUI.gradingMethodSelect(course({name:'<과목>'}),{suConversionReviewProgramId:'p'});
 assert.match(html,/원래 S\/U/);assert.match(html,/A–F→S\/U/);assert.doesNotMatch(html,/<과목>/);
 assert.equal(GraduationUI.gradingMethodSelect(course({grade:'A0'})), '');
});
