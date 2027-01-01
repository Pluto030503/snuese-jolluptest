(function(root){
 'use strict';
 const E=root.EarthGraduation,R=E.rules;
 const T=root.Transcript||(typeof require==='function'?require('./transcript.js'):null);
 const P=root.ProgramRules||(typeof require==='function'?require('./program-rules.js'):null);
 const yearFormatter=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric'});
 let editId=null,programEditId=null,filter='all',entryYearContext=2020;
 let semesterFormOpen=false,courseEditorTerm=null;
 const openSemesters=new Set();
 let removedSemester=null;
 let importReport=null;
 let transcriptStatus='',transcriptBusy=false,professorLookupSequence=0,screenshotPreview=null,sessionVersion=0;
 function importLoading(active,label='성적을 불러오는 중'){const el=document.getElementById('transcript-loading');if(el){el.setAttribute('aria-label',label);if(active){el.oncancel=e=>e.preventDefault();if(!el.open)el.showModal();}else if(el.open)el.close();}const main=document.getElementById('main');if(active)main?.setAttribute('aria-busy','true');else main?.removeAttribute('aria-busy');if(!active&&!transcriptBusy)document.getElementById('transcript-upload')?.removeAttribute('disabled');}
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const programTypes={...R.programTypes,commonScience:'통합과학 교직연합전공'};
 const labels={met:'충족',deficit:'부족',unknown:'확인 필요'};
 const areas=['','외국어','체육',...R.legacyGeneralAreas,...R.newGeneralAreas,'베리타스','컴퓨팅 기초','컴퓨팅 핵심','컴퓨팅 응용'];
 const defaultAudit=()=>({programs:[],semesters:[],confirmations:{},events:{aptitudeTerms:[],firstAidTerms:[],genderEducationTerms:[]},overlapPolicy:'review'});
 function audit(state){if(!state.audit||typeof state.audit!=='object')state.audit=defaultAudit();for(const [k,v] of Object.entries(defaultAudit()))if(state.audit[k]===undefined)state.audit[k]=v;return state.audit;}
 function payload(state){const a=audit(state);return {schemaVersion:1,profile:{...state.profile,semester:root.AcademicCalendar.currentTerm().label,sampleData:state.isSampleData===true},courses:state.grades,programs:a.programs,confirmations:a.confirmations,events:a.events,overlapPolicy:a.overlapPolicy};}
 function result(state){return E.evaluate(payload(state));}
 function field(name,title,value='',extra=''){return `<label class="field">${title}<input name="${name}" value="${esc(value)}" ${extra}></label>`;}
 function select(name,title,items,value,extra=''){return `<label class="field">${title}<select name="${name}" ${extra}>${items.map(i=>{const [v,n]=Array.isArray(i)?i:[i,i];return `<option value="${esc(v)}" ${String(value??'')===String(v)?'selected':''}>${esc(n)}</option>`;}).join('')}</select></label>`;}
 function yearOptions(entryYear,now=new Date()){
  const first=entryYear==null||entryYear===''||Number(entryYear)===0?2020:Number(entryYear),last=Number(yearFormatter.format(now))+1;
  return Number.isInteger(first)&&first>=2020&&first<=last?Array.from({length:last-first+1},(_,i)=>[String(first+i),`${first+i}년`]):[];
 }
 function years(){return yearOptions(entryYearContext);}
 function graduationYears(entryYear){const first=Number(entryYear);return Number.isInteger(first)&&first>=2020&&first<=9979?Array.from({length:21},(_,i)=>[String(first+i),`${first+i}년`]):[];}
 function refreshYearChoices(state){
  const options=yearOptions(state.profile.year);
  document.querySelectorAll('select[name="year"],select[name$="Year"]').forEach(el=>{
   const placeholder=el.options[0]?.value===''?el.options[0].textContent:null;
   const choices=el.name==='year'?yearOptions(2020):el.name==='graduationYear'?graduationYears(document.querySelector('#profile-form select[name="year"]')?.value||state.profile.year):options;
   const values=[...(placeholder?[['',placeholder]]:[]),...choices];
   if(Array.from(el.options,o=>o.value).join('|')===values.map(([value])=>value).join('|'))return;
   const selected=el.value;
   el.innerHTML=values.map(([value,title])=>`<option value="${value}">${esc(title)}</option>`).join('');
   el.value=values.some(([value])=>value===selected)?selected:'';
  });
 }

 function splitTerm(value){const s=String(value||'');let m=s.match(/^(\d{4})-(1|2|summer|winter)$/);if(m)return {year:m[1],semester:m[2]};m=s.match(/^(\d{4})(?:학년도|년)?\s*(1학기|2학기|여름학기|겨울학기)$/);return m?{year:m[1],semester:({'1학기':'1','2학기':'2','여름학기':'summer','겨울학기':'winter'})[m[2]]}:{year:'',semester:''};}
 function joinTerm(year,semester,profileFormat=false){if(!year||!semester)return '';return profileFormat?`${year}학년도 ${{'1':'1학기','2':'2학기',summer:'여름학기',winter:'겨울학기'}[semester]}`:`${year}-${semester}`;}
 function termText(value){const t=splitTerm(value);return t.year?`${t.year}년 ${{'1':'1학기','2':'2학기',summer:'여름학기',winter:'겨울학기'}[t.semester]}`:'선택 전';}
 function approvalYears(entryYear,now=new Date()){return yearOptions(entryYear,now);}

 function validateApprovalTerm(term,entryYear,now=new Date()){
  if(!term)return term;
  const parsed=splitTerm(term);
  if(!['1','2'].includes(parsed.semester)||!approvalYears(entryYear,now).some(([year])=>year===parsed.year))throw new Error('선발 학기는 입학연도부터 현재 연도 다음 해까지 골라 주세요.');
  return term;
 }
 function termPicker(prefix,title,value='',regularOnly=false,yearOptions){const t=splitTerm(value),options=yearOptions??(prefix==='graduation'?graduationYears(entryYearContext):years(t.year)),valid=options.some(([year])=>year===t.year),terms=regularOnly?[['1','1학기'],['2','2학기']]:[['1','1학기'],['summer','여름학기'],['2','2학기'],['winter','겨울학기']];return `<fieldset class="term-picker"><legend>${title}</legend><div class="term-selects">${select(prefix+'Year',prefix==='approval'?'':'연도',[['','연도 선택'],...options],valid?t.year:'',`aria-label="${title} 연도"`)}${select(prefix+'Semester',prefix==='approval'?'':'학기',[['','학기 선택'],...terms],valid?t.semester:'',`aria-label="${title.replace(/\s*학기$/,'')} 학기"`)}</div></fieldset>`;}
 function currentTermDisplay(){const t=root.AcademicCalendar.currentTerm();return `<fieldset class="term-picker"><legend>현재 학기</legend><div class="term-selects"><label class="field">연도<input data-current-year aria-label="현재 학기 연도" value="${t.year}학년도" readonly></label><label class="field">학기<input data-current-semester aria-label="현재 학기" value="${t.semesterLabel}" readonly></label></div></fieldset>`;}
 function readTerm(f,prefix,profileFormat=false,entryYear=entryYearContext){const year=f.get(prefix+'Year'),semester=f.get(prefix+'Semester');if(Boolean(year)!==Boolean(semester))throw new Error('연도와 학기를 함께 골라 주세요.');if(year&&!(prefix==='graduation'?graduationYears(entryYear):yearOptions(entryYear)).some(([value])=>value===year))throw new Error(prefix==='graduation'?'입학연도부터 입학연도 20년 후까지 골라 주세요.':'입학연도부터 현재 연도 다음 해까지 골라 주세요.');return joinTerm(year,semester,profileFormat);}
 function programOptions(program={}){
  const items=[...(root.SNUProgramCatalog?.items||[])];
  if(program.name&&!items.some(p=>p.name===program.name))items.push({college:program.college||'기존 전공',department:program.department||program.name,major:program.major||program.name,name:program.name});
  return items.filter(p=>{
   const rule=p.selectable===false?P?.lookup({catalogId:p.id}):null;
   const existingSelection=rule?.closedToNewApprovalsFrom&&Number(entryYearContext)<=Number(rule.closedToNewApprovalsFrom.slice(0,4));
   return (p.selectable!==false||p.name===program.name||existingSelection)&&p.major!=='지구과학교육과';
  });
 }
 function programSelection(program={}){
  return programOptions(program).find(p=>p.college===program.college&&p.department===program.department&&p.major===program.major)||programOptions(program).find(p=>p.name===program.name)||program;
 }
 function directProgramType(type){return ['combined','linked','designed','commonScience'].includes(type);}
 function programsForType(type,program={}){
  if(type==='designed')return program.name?[{college:'',department:'',major:program.major||program.name,name:program.major||program.name}]:[];
  return programOptions(program).filter(p=>type==='combined'?p.college==='연합전공':type==='linked'?p.college==='연계전공':type==='commonScience'?p.name==='공통과학':!['연합전공','연계전공'].includes(p.college)&&p.name!=='공통과학');
 }
 function programPickers(program={}){
  if(program.manualEntry)return `<div class="program-hierarchy">${field('college','단과대학',program.college||'','required maxlength="80"')}${field('department','학과',program.department||'','required maxlength="80"')}${field('major','전공',program.major||program.name||'','required maxlength="80"')}</div>`;
  const type=program.type||'double',direct=directProgramType(type),items=programsForType(type,program),p=programSelection(program),unique=rows=>[...new Set(rows)];
  const majorField=type==='designed'?field('major','전공',program.major||program.name||'','required maxlength="80" placeholder="설계한 전공명 입력"'):select('major','전공',[['','전공 선택'],...unique(items.filter(x=>direct||(x.college===p.college&&x.department===p.department)).map(x=>x.major))],p.major,`required ${direct||p.department?'':'disabled'}`);
  return `<div class="program-hierarchy">${select('college','단과대학',[['',direct?'해당 없음':'단과대학 선택'],...(!direct?unique(items.map(x=>x.college)):[])],direct?'':p.college,direct?'disabled':'required')}${select('department','학과',[['',direct?'해당 없음':'학과 선택'],...(!direct?unique(items.filter(x=>x.college===p.college).map(x=>x.department)):[])],direct?'':p.department,`required ${!direct&&p.college?'':'disabled'}`)}${majorField}</div>`;
 }
 function refreshProgramChoices(state){
  const form=document.getElementById('audit-program-form');
  if(!form||form.elements.manualEntry?.checked||form.elements.type.value==='designed')return;
  const type=form.elements.type.value,direct=directProgramType(type),previous=audit(state).programs.find(p=>p.id===programEditId)||{},items=programsForType(type,previous);
  const college=form.elements.college,department=form.elements.department,major=form.elements.major;
  const fill=(el,placeholder,values)=>{
   const value=el.value,options=[...new Set(values)];
   if(value&&!options.includes(value))options.push(value);
   el.innerHTML=`<option value="">${placeholder}</option>`+options.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');
   el.value=value;
  };
  if(!direct){
   fill(college,'단과대학 선택',items.map(p=>p.college));
   fill(department,'학과 선택',items.filter(p=>p.college===college.value).map(p=>p.department));
  }
  fill(major,'전공 선택',items.filter(p=>direct||(p.college===college.value&&p.department===department.value)).map(p=>p.major));
 }

 function friendlyDetail(c){
  if(c.manual)return c.status==='met'?'확인한 내용이 저장돼 있어요.':'이 항목은 학과에 확인이 필요해요.';
  if(c.id==='sampleData')return '예시 성적이에요. 내 성적으로 바꾸면 이수 현황을 볼 수 있어요.';
  if(c.status==='unknown'){
   if(/^(provider:)/.test(c.id))return '이 과목을 어느 학과에서 들었는지 확인해 주세요.';
   if(/^(term:|lab:|practice:|math1|practicumTerm|tripTerms)/.test(c.id))return '과목을 들은 학기를 확인해 주세요.';
   if(c.id==='teps')return '입학할 때 받은 New TEPS 점수를 알려주세요.';
   if(/^program:.*:rules$/.test(c.id))return Array.isArray(c.reviewItems)?c.reviewItems.join('\n'):c.detail;
   if(/승인|근거|매핑|규정/.test(c.detail))return '이수한 과목이 인정되는지는 학과에 확인이 필요해요.';
  }
  return String(c.detail).replace(/PDF(?:의)?\s*/g,'').replace(/본문·각주/g,'기준').replace(/본문|각주/g,'기준').replace(/표기(?:된)?/g,'안내').replace(/붙임\s*[12]/g,'지정').replace(/원문/g,'기준').replace(/자동 판정/g,'이수요건 확인').replace(/자동 적용/g,'적용').replace(/자동 인정/g,'인정').replace(/수기 확인/g,'학과 확인').replace(/사용자 확인:/g,'확인 내용:').replace(/근거가 필요합니다\./g,'학과에 확인해 주세요.').replace(/입력하세요\./g,'입력해 주세요.').replace(/확인하세요\./g,'확인해 주세요.').replace(/필요합니다\./g,'필요해요.').replace(/입니다\./g,'이에요.').replace(/않습니다\./g,'않아요.');
 }
 function deficitDetails(c){
  if(c.status!=='deficit')return '';
  if(Number.isFinite(c.current)&&Number.isFinite(c.target))return `<p>${/평점/.test(c.label)?E.formatGpa(c.current):esc(c.current)} / ${esc(c.target)}</p>`;
  const detail=friendlyDetail(c),missing=detail.match(/^미이수:\s*([\s\S]*)$/);
  const list=items=>`<ul class="audit-missing-courses">${items.map(name=>`<li>${esc(name)}</li>`).join('')}</ul>`;
  if(missing){
   const choices=c.courseChoices;
   if(choices)return `<p>아래 과목 중 선택 · ${esc(choices.requirement)}</p>${choices.courses.length?list(choices.courses):''}`;
   return list(missing[1].split(/,\s*/).filter(Boolean));
  }
  const ratio=detail.match(/(\d+(?:\.\d+)?)\s*(?:학점|과목|개|회)?\s*\/\s*(?:필요\s*)?(\d+(?:\.\d+)?)/);
  if(ratio)return `<p>${esc(ratio[1])} / ${esc(ratio[2])}</p>`;
  const short={math1:'수학 1·연습 또는 고급수학 1·연습을 같은 학기에 이수',writing2:'대학 글쓰기 2 또는 과학논리 및 논술 이수',englishSequence:'기초영어 → 대학영어 1 순서로 이수',aptitude:'연속하지 않는 정규학기에 2회 이수',firstAid:'연속하지 않는 정규학기에 2회 이수',duplicatePrograms:'같은 전공은 한 번만 등록',practicumTerm:'교육봉사와 학교현장실습은 서로 다른 학기에 이수',tripTerms:'야외답사는 서로 다른 학기에 이수'};
  return `<p>${esc(short[c.id]||detail.split(/[.!?](?:\s|$)/)[0])}</p>`;
 }
 function checkHTML(c){
  let title=c.label.replace(/본문·각주 충돌 확인/g,'적용 기준 확인').replace(/붙임\s*[12]/g,'지정');
  const missing=Array.isArray(c.missingCourses)?c.missingCourses.map(key=>E.catalog.find(row=>row.key===key)?.name||key):String(c.detail||'').startsWith('미이수:')?String(c.detail).slice(4).split(/,\s*/).filter(Boolean):[];
  const singleNamedCourse=c.status==='deficit'&&missing.length===1&&P.norm(title.replace(/\s*필수$/,''))===P.norm(missing[0]);
  if(singleNamedCourse)title=missing[0]+' 미이수';
  return `<article class="audit-check ${c.status}"><span class="audit-status">${labels[c.status]}</span><div><h3>${esc(title)}</h3>${singleNamedCourse?'':c.status==='unknown'&&Array.isArray(c.reviewItems)?`<ul class="audit-review-items">${c.reviewItems.map(item=>`<li>${esc(friendlyDetail({status:'detail',detail:item}))}</li>`).join('')}</ul>`:deficitDetails(c)}</div></article>`;
 }
 function progressItem(name,current,target){
  const known=Number.isFinite(current)&&Number.isFinite(target),percentage=known?(target===0?100:Math.max(0,Math.min(100,current/target*100))):0;
  return `<div class="credit-progress-item"><div class="progress-summary"><span>${esc(name)}</span><strong>${Number.isFinite(current)?current:'—'} / ${Number.isFinite(target)?target:'—'}학점</strong></div><div class="progress-track" ${known?`role="progressbar" aria-label="${esc(name)}" aria-valuenow="${Math.round(percentage)}" aria-valuemin="0" aria-valuemax="100"`:`aria-label="${esc(name)} 기준 확인 필요"`}><div class="progress-fill" style="width:${percentage}%"></div></div></div>`;
 }
 function simulation(state,H){const r=result(state),s=r.summary;
 r.checks=r.checks.filter(c=>!['majorContentCredits','majorEducationCredits'].includes(c.id));
 const grade=E.formatGpa;
 const programGpas=s.programGpas||[{id:'home',name:'지구과학교육과',gpa:s.majorGpa??null}];
 const majorCard=`<article class="stat-card major-gpa-card"><div class="stat-card-head"><span>전공평점</span><span class="stat-icon">${H.icon('majorGrade')}</span></div>${programGpas.length===1?`<div class="stat-value">${grade(programGpas[0].gpa)}<small>/ 4.3</small></div>`:`<div class="program-gpa-list">${programGpas.map(p=>`<div class="program-gpa-row"><span>${esc(p.name)}</span><strong>${grade(p.gpa)}<small>/ 4.3</small></strong></div>`).join('')}</div>`}</article>`;
 const total=s.totalTarget??R.common.totalCredits,targetPending=s.totalTargetComplete===false;
 return H.heading('졸업 시뮬레이션',`<a class="secondary-button" href="./sources/earth-2026.pdf" target="_blank" rel="noopener">${H.icon('book')}지학과 이수규정 보기</a>`)+
 `<div class="stats-grid simulation-stats">${H.stat('취득학점',String(s.earnedCredits??s.totalCredits),`/ ${total}${targetPending?'+':''}`,'','earnedCredits')}${H.stat('교직평점',grade(s.teachingGpa),'/ 4.3','','teachingGrade')}${H.stat('전체평점',grade(s.overallGpa),'/ 4.3','','overallGrade')}${majorCard}</div>`+
 `<section class="panel audit-overview"><div class="panel-head"><h2>영역별 이수 현황</h2></div><div class="panel-body"><div class="audit-progress-grid">${[['교양',s.generalCredits,s.generalTarget],['전공필수',s.homeRequired?.current,s.homeRequired?.target],['전공선택',s.homeElective?.current,s.homeElective?.target],['교직',s.teachingCredits,s.teachingTarget]].map(([name,current,target])=>progressItem(name,current,target)).join('')}</div>${(s.programProgress||[]).map(p=>`<section class="program-credit-section" aria-label="${esc(p.name)} 이수 현황"><div class="program-progress-heading"><h3>${esc(p.name)}</h3><strong>${Number.isFinite(p.total?.current)?esc(p.total.current):'—'} / ${Number.isFinite(p.total?.target)?esc(p.total.target):'—'}학점</strong></div><div class="audit-progress-grid">${progressItem('다전공 전공필수',p.required.current,p.required.target)}${progressItem('다전공 전공선택',p.elective.current,p.elective.target)}</div></section>`).join('')}</div></section>`+
 `<section class="panel audit-results"><div class="panel-head"><h2>자세히 보기</h2></div><div class="audit-filters" role="group" aria-label="이수 현황 필터">${[['all','전체'],['deficit','부족'],['unknown','확인 필요'],['met','충족']].map(([id,n])=>`<button data-audit-filter="${id}" class="${filter===id?'selected':''}" aria-pressed="${filter===id}">${n} ${id==='all'?r.checks.length:r.checks.filter(c=>c.status===id).length}</button>`).join('')}</div><div class="audit-checks">${r.checks.filter(c=>filter==='all'||c.status===filter).map(checkHTML).join('')||'<p class="empty-state">해당하는 항목이 없어요.</p>'}</div></section>`;
 }
 function eventDefinitions(state){return [{key:'aptitudeTerms',title:'교직 적성·인성검사',count:2},{key:'firstAidTerms',title:'응급처치 교육',count:2},{key:'genderEducationTerms',title:'성인지교육',count:E.genderEducationCount(state.profile)}];}
 function programRuleOptions(program,year,part='all'){
  if(!P||!program.name)return '';
  const r=P.resolve(program,{year}),out=[],standard=[];
  if(r.requiresStandardYear)standard.push(select('curriculumYear','졸업기준 연도',[['','기준 연도 선택'],...P.standards(program,{year}).map(y=>[String(y),`${y}년 기준`])],program.curriculumYear||''));
  if(r.regulationOptions?.length)standard.push(select('regulationChoice','이수규정 선택',[['','선발 당시 기준'],...r.regulationOptions.map(option=>[option.value,option.label])],program.regulationChoice||''));
  if(program.major==='통계학과'&&program.type==='double'&&Number(year)===2020)standard.push(select('regulationChoice','경과조치',[['','입학·선발 당시 기준'],['adopt2021','선택권에 따라 2021 규정 적용']],program.regulationChoice||''));
  for(const m of r.milestones||[])out.push(`<label class="audit-checkbox"><input type="checkbox" name="milestone" value="${esc(m.id)}" ${program.milestoneRuleKey===r.variantId&&program.completedMilestones?.[m.id]?'checked':''}>${esc(m.label)} 완료</label>`);
  if(r.automatic)out.push(`<p class="program-rule-status" role="status">${esc(r.status==='resolved'?'확인된 요건을 반영해요. 추가 확인이 필요한 항목은 이수 현황에 표시돼요.':r.message||'세부요건을 확인하고 있어요.')}</p>`);
  return (part==='standard'?standard:part==='extras'?out:[...standard,...out]).join('');
 }
 function courseTemplates(state){
  const templates=E.catalog.filter(c=>!c.isAreaPlaceholder).map(c=>({...c,value:c.key,label:c.name,home:true}));
  if(!P)return templates;
  for(const p of audit(state).programs){
   const r=P.resolve(p,state.profile),seen=new Set();
   for(const g of r.groups||[])for(const s of [...g.courses,...(g.alternativeBundles||[]).flat()]){
    const key=P.norm(s.code||s.name);if(seen.has(key))continue;seen.add(key);
    templates.push({...s,value:`program:${p.id}:${templates.length}`,label:`${p.name} · ${s.name}`,programId:p.id,crossDepartment:!!g.crossDepartment});
   }
  }
  return templates;
 }
 function courseAcknowledgements(c,programs){
  const ids=Array.isArray(c.assignments)?[...new Set(c.assignments)]:[],out=[];
  function checkbox(name,id,label,checked){out.push(`<label class="audit-checkbox"><input type="checkbox" name="${name}" value="${esc(id)}" ${checked?'checked':''}>${esc(label)}</label>`);}
  for(const p of programs.filter(p=>ids.includes(p.id))){
   if(c.provider!==p.id)checkbox('recognizedProgram',p.id,`${p.name}의 타 학과 과목으로 인정받음`,c.recognizedProgramIds?.includes(p.id));
   if(c.grade==='S'&&!E.isMajorCreditCourse(c))checkbox('suApprovedProgram',p.id,`${p.name}의 S/U 과목으로 인정받음`,c.suApprovedProgramIds?.includes(p.id));
   if(c.category==='교양')checkbox('generalToMajorApprovedProgram',p.id,`${p.name}의 교양·전공 동시 인정을 받음`,c.generalToMajorApprovedProgramIds?.includes(p.id));
   if(c.category==='교직')checkbox('teachingToMajorApprovedProgram',p.id,`${p.name}의 교직·전공 동시 인정을 받음`,c.teachingToMajorApprovedProgramIds?.includes(p.id));
  }
  for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
   const key=[ids[i],ids[j]].sort().join('|'),name=id=>id==='home'?'지구과학교육과':programs.find(p=>p.id===id)?.name||id;
   const types=[ids[i],ids[j]].map(id=>id==='home'?'home':programs.find(p=>p.id===id)?.type);
   if((types.includes('home')&&types.includes('combined'))||!types.every(t=>['home','double','combined'].includes(t))&&!(types.includes('home')&&types.includes('commonScience'))){out.push(`<p class="program-rule-status">${esc(name(ids[i]))} · ${esc(name(ids[j]))}: 이 조합은 일반 중복인정 대상이 아니에요. 한 전공에 배분해 주세요.</p>`);continue;}
   checkbox('overlapPair',key,`${name(ids[i])} ↔ ${name(ids[j])} 중복인정 승인받음`,c.overlapApprovals?.[key]===true||!!(c.overlapApproval?.status==='confirmed'&&c.overlapApproval?.evidence));
  }
  return out.length?`<fieldset class="audit-fieldset"><legend>과목 인정</legend>${out.join('')}</fieldset>`:'';
 }
 function programDraft(f,profile,previous={}){
  const type=f.get('type'),manualEntry=f.get('manualEntry')==='on',direct=directProgramType(type);
  const selected=manualEntry?{college:f.get('college')?.trim()||'',department:f.get('department')?.trim()||'',major:f.get('major')?.trim()||'',name:f.get('major')?.trim()||''}:type==='designed'?{college:'',department:'',major:f.get('major')?.trim()||'',name:f.get('major')?.trim()||''}:programsForType(type,previous).find(p=>p.major===f.get('major')&&(direct||(p.college===f.get('college')&&p.department===f.get('department'))));
  if(!selected)return {type,manualEntry,name:'',college:f.get('college')||'',department:f.get('department')||'',major:f.get('major')||''};
  return {...previous,id:previous.id||'draft',type,manualEntry,name:selected.name,college:selected.college,department:selected.department,major:selected.major,catalogId:selected.id,approvalTerm:joinTerm(f.get('approvalYear'),f.get('approvalSemester')),curriculumYear:f.get('curriculumYear')?Number(f.get('curriculumYear')):null,regulationChoice:f.get('regulationChoice')||'',completedMilestones:Object.fromEntries(f.getAll('milestone').map(id=>[id,true]))};
 }
 function profile(state,H){entryYearContext=Number(state.profile.year);const a=audit(state),p=state.profile,program=a.programs.find(p=>p.id===programEditId)||{};
 return H.heading('나의 정보')+`<section class="panel"><div class="panel-head"><h2>기본 정보</h2></div><form id="profile-form" class="panel-body"><div class="form-grid">${field('name','이름',p.name,'required maxlength="24" autocomplete="off"')}${select('year','입학연도',[['','입학연도 선택'],...yearOptions(2020)],p.year,'required')}${Number(p.year)===2020?select('completedTwoTermsBy2020','2020학년도까지 정규학기 2개 이상 이수',[['','선택'],['yes','예'],['no','아니요']],typeof p.completedTwoTermsBy2020==='boolean'?(p.completedTwoTermsBy2020?'yes':'no'):''):''}${currentTermDisplay()}${termPicker('graduation','졸업 예정 학기',p.graduation)}${field('newTeps','입학 당시 New TEPS 점수',p.newTeps??'','type="text" inputmode="numeric" pattern="[0-9]*" placeholder="점수를 알고 있다면 입력해 주세요"')}</div><div class="form-actions simple-form-actions"><p>기록은 암호화되어 저장돼요.</p><button class="primary-button" type="submit">저장</button></div></form></section>`+
 `<section class="panel audit-settings"><div class="panel-head"><h2>나의 다전공</h2></div><div class="panel-body">${a.programs.map(p=>`<article class="audit-program"><div class="program-heading"><strong>${esc(p.name)}</strong><div class="program-actions"><button class="text-button" data-edit-program="${esc(p.id)}">수정</button><button class="text-button" data-remove-program="${esc(p.id)}">삭제</button></div></div><div class="program-meta-row"><p>${esc(programTypes[p.type]||p.type)}${p.approvalTerm?' · '+esc(termText(p.approvalTerm)):''}${p.curriculumYear?' · '+esc(p.curriculumYear)+'년 기준':''}</p>${p.requirementsPdf?`<button type="button" class="text-button" data-program-pdf-data="${esc(p.id)}">읽은 데이터</button>`:''}</div></article>`).join('')||'<p class="empty-copy">다전공을 하고 있다면 추가해 주세요.</p>'}${a.programs.some(p=>['double','combined'].includes(p.type))?select('overlapPolicy','중복인정 기준',[['review','적용 기준 선택'],['new2026','2026학년도 기준 · 최대 3과목'],['legacy','종전 기준 · 경과조치 대상자']],a.overlapPolicy,'id="program-overlap-policy"'):''}<details class="audit-details" id="program-editor" ${programEditId?'open':''}><summary>${programEditId?'다전공 수정':'다전공 추가'}</summary><form id="audit-program-form"><div class="program-mode-bar"><label class="audit-checkbox"><input id="program-manual-entry" name="manualEntry" type="checkbox" ${program.manualEntry?'checked':''} aria-controls="program-pdf-box">직접 작성</label></div><div class="program-details-row program-type-row">${select('type','이수 유형',Object.entries(programTypes),program.type||'double')}<div id="program-standard-options">${programRuleOptions(program,p.year,'standard')}</div></div>${programPickers(program)}<div class="program-details-row program-approval-row">${termPicker('approval','선발 학기',program.approvalTerm||'',true,approvalYears(p.year))}</div><div id="program-rule-options" class="program-rule-options">${programRuleOptions(program,p.year,'extras')}</div><div id="program-pdf-box" class="program-pdf-box" ${program.manualEntry?'':'hidden'}><label class="field">다전공 졸업요건 PDF<input id="program-requirements-pdf" type="file" accept=".pdf,application/pdf"><small>20MB 이하 · 분석 후 원본은 보관하지 않아요.</small></label><p id="program-pdf-status" role="status" aria-live="polite">${program.requirementsPdf?esc(program.requirementsPdf.name)+' · 분석 결과가 있어요.':'PDF를 올리면 내용을 읽어 이수요건 후보로 정리해요.'}</p>${program.requirementsPdf?`<button type="button" class="text-button" data-program-pdf-data="${esc(program.id)}">읽은 데이터</button>`:''}</div><div class="inline-buttons simple-form-actions"><button class="primary-button" type="submit">저장</button>${programEditId?'<button class="secondary-button" type="button" id="clear-program-form">취소</button>':''}</div></form></details></div></section>`+
 `<section class="panel audit-settings"><div class="panel-head"><h2>교직 검사와 교육</h2></div><form id="audit-events-form" class="panel-body">${eventDefinitions(state).map(({key,title,count})=>`<div class="event-term-group"><h3>${title}${key==='genderEducationTerms'?` <span class="event-count">${count}회 이수</span>`:''}</h3>${key==='genderEducationTerms'?'<p class="audit-explanation">인권·성평등교육과 성인지교육 특강을 모두 마친 학기를 기록해 주세요. 연 1회씩 인정돼요.</p>':''}<div class="form-grid">${Array.from({length:Math.max(count,a.events[key]?.length||0)},(_,i)=>termPicker(`${key}${i}`,`${title} ${i+1}차`,a.events[key]?.[i]||'',true)).join('')}</div></div>`).join('')}<button class="primary-button" type="submit">저장</button></form></section>`+
 `<section class="panel audit-settings graduation-procedures"><div class="panel-head"><h2>졸업 절차 확인</h2></div><div class="panel-body"><p class="graduation-procedures-guide">완료한 항목은 오른쪽에 체크해 주세요. 체크하면 바로 저장돼요.</p><div class="graduation-procedure-list">${E.graduationProcedures.filter(([id])=>id!=='multiMajorAuditRequest'||a.programs.some(p=>p.approved)).map(([id,label])=>`<label class="graduation-procedure-row"><span>${esc(label)}</span><input type="checkbox" data-graduation-procedure="${id}" ${E.procedureCompleted(a.confirmations[id])?'checked':''}></label>`).join('')}</div></div></section>`;
 }
 function courseSemester(value){const term=splitTerm(value);return term.year?joinTerm(term.year,term.semester):'unspecified';}
 function semesterGroups(state){
  const a=audit(state),groups=new Map();
  for(const value of Array.isArray(a.semesters)?a.semesters:[]){const term=courseSemester(value);if(term!=='unspecified')groups.set(term,[]);}
  for(const row of state.grades){const term=courseSemester(row.term);if(!groups.has(term))groups.set(term,[]);groups.get(term).push(row);}
  return [...groups].sort(([a],[b])=>a==='unspecified'?1:b==='unspecified'?-1:E.termIndex(b)-E.termIndex(a)).map(([term,courses])=>({term,courses,label:term==='unspecified'?'학기 미지정':termText(term)}));
 }
 const majorType=type=>['전공필수','전공선택'].includes(type);
 function majorChoices(programs,ids,type,row=null){
  if(row&&!majorType(type))return '';
  const choices=[['home','지구과학교육과'],...programs.map(p=>[p.id,p.name])];
  return `<fieldset class="audit-fieldset major-choices" ${row?'data-major-row="'+esc(row.id)+'"':'id="course-major-choices"'} ${majorType(type)?'':'hidden disabled'}><legend>학점을 반영할 전공</legend>${choices.map(([id,label])=>`<label class="audit-checkbox"><input type="checkbox" ${row?'data-major-choice':'name="assignment"'} value="${esc(id)}" ${ids.includes(id)?'checked':''}>${esc(label)}</label>`).join('')}</fieldset>`;
 }
 function changeType(previous,type,programs){
  const category=T.category(type),major=majorType(type);
  const next=updateCourse(previous,{courseType:type,category,preMajorRecognitionDisabled:!major,
   assignments:major?previous.assignments||[]:[],
   assignmentMode:major&&previous.assignments?.length?(previous.assignmentMode||'manual'):'automatic'});
  return P?P.linkCourse(next,programs):next;
 }
 function semesterCourseForm(state,term){entryYearContext=Number(state.profile.year);const a=audit(state),stored=state.grades.find(c=>c.id===editId)||{name:'',credits:3,grade:'A0',term:term==='unspecified'?'':term,category:'전공',provider:'unknown',assignments:['home']};const linked=P?P.linkCourse(stored,a.programs):stored;const c=linked.preMajorCourseType?{...linked,category:'전공',courseType:linked.preMajorCourseType}:linked;const assignments=c.assignments||(c.category==='전공'?['home']:[]);
 return `<section class="semester-course-editor"><div class="panel-head"><h2>${editId?'과목 수정':'과목 추가'}</h2><button type="button" class="text-button" id="audit-cancel-edit">취소</button></div><form id="audit-course-form" class="panel-body"><div class="form-grid"><div class="field course-autocomplete"><label for="course-name-search">과목명</label><input id="course-name-search" name="name" value="${esc(c.name)}" required maxlength="100" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="course-search-results"><div id="course-search-results" class="course-search-results" role="listbox" aria-label="수강편람 과목 검색 결과" hidden></div></div>${field('code','교과목번호',c.code||'','readonly placeholder="수업 선택 시 자동 입력"')}<div id="course-professor-options">${professorSelect(c,false)}</div>${field('credits','학점',c.credits,'required type="number" min="0.5" max="6" step="0.5"')}${select('grade','성적',[['','미확정'],...T.grades],c.grade)}${select('courseType','교과구분',T.types,T.courseType(c))}<input type="hidden" name="category" value="${esc(c.category)}">${field('departmentDisplay','개설 학과',c.offeringDepartment||(c.provider==='earth'?'지구과학교육과':''),'readonly placeholder="수업 선택 시 자동 입력"')}<input type="hidden" name="provider" value="${esc(c.provider||'unknown')}"><div id="course-general-area" ${c.category==='교양'?'':'hidden'}>${select('generalArea','교양 영역',areas,c.generalArea||'')}</div>${field('languageDisplay','영어강의',c.englishTaught===true?'영어':c.englishTaught===false?'한국어':'','readonly placeholder="수업·분반 선택 시 자동 입력"')}<input type="hidden" name="englishTaught" value="${c.englishTaught===true?'yes':c.englishTaught===false?'no':'unknown'}">${select('counted','재수강',[['auto','해당 없음'],['yes','최종 성적으로 반영'],['no','이전 성적이라 제외']],c.counted===true?'yes':c.counted===false?'no':'auto')}</div>${majorChoices(a.programs,assignments,T.courseType(c))}<div id="course-acknowledgements">${courseAcknowledgements({...c,assignments},a.programs)}</div><button class="primary-button simple-form-actions" type="submit">${editId?'저장':'추가'}</button></form></section>`;
 }
 function professorSelect(c,inline=true){const options=c.offerings||[],control=`<select ${inline?`data-course-inline="offeringId" data-course-id="${esc(c.id)}"`:'name="offeringId"'} aria-label="${esc(c.name||'과목')} 교수이름"><option value="">${options.length?'교수 선택':'교수 정보 없음'}</option>${options.map(o=>`<option value="${esc(o.id)}" ${o.id===c.offeringId?'selected':''}>${esc(o.professor||'미정')} · ${esc(o.section)}분반</option>`).join('')}</select>`;return inline?control:`<label class="field">교수이름${control}</label>`;}
 function englishSelect(course){return `<select data-course-inline="englishTaught" data-course-id="${esc(course.id)}" aria-label="${esc(course.name)} 영어강의"><option value="" ${course.englishTaught!==true?'selected':''}></option><option value="yes" ${course.englishTaught===true?'selected':''}>ⓔ</option></select>`;}
 function gradingMethodSelect(course,derived=course){
  if(course.grade!=='S'||!derived.suConversionReviewProgramId&&!course.gradingMethod)return '';
  return `<select class="su-method-select" data-course-inline="gradingMethod" data-course-id="${esc(course.id)}" aria-label="${esc(course.name)} S/U 평가방식">${[['','평가방식'],['native-su','원래 S/U'],['converted-su','A–F→S/U']].map(([value,label])=>`<option value="${value}" ${(course.gradingMethod||'')===value?'selected':''}>${label}</option>`).join('')}</select>`;
 }
 function clearGradingMethod(course){const next={...course};delete next.gradingMethod;if(next.transcriptOverrides?.gradingMethod){next.transcriptOverrides={...next.transcriptOverrides};delete next.transcriptOverrides.gradingMethod;}return next;}
 function semesterTable(courses,programs=[],profile={}){const linked=programs.map(p=>P?P.hydrate(p,profile):p);return `<div class="table-scroll"><table class="grades-table audit-table semester-grades-table"><thead><tr><th>교과목</th><th>교수이름</th><th>학점</th><th>성적</th><th>교과구분</th><th title="영어강의">영강</th></tr></thead><tbody>${courses.map(row=>{const derived=P?P.linkCourse(row,linked):row,type=derived.preMajorCourseType||T.courseType(row);return `<tr><td><span>${esc(row.name)}</span><div class="course-row-actions"><button type="button" class="text-button" data-edit-course="${esc(row.id)}">상세 수정</button><button type="button" class="text-button" data-audit-delete="${esc(row.id)}">삭제</button></div>${majorChoices(programs,derived.assignments||[],type,row)}</td><td>${professorSelect(row)}</td><td><input type="number" min="0.5" max="6" step="0.5" inputmode="decimal" value="${esc(row.credits)}" data-course-inline="credits" data-course-id="${esc(row.id)}" aria-label="${esc(row.name)} 학점" required></td><td><select data-course-inline="grade" data-course-id="${esc(row.id)}" aria-label="${esc(row.name)} 성적">${[['','미확정'],...T.grades.map(g=>[g,g])].map(([v,label])=>`<option value="${v}" ${row.grade===v?'selected':''}>${label}</option>`).join('')}</select>${gradingMethodSelect(row,derived)}</td><td><select data-course-inline="courseType" data-course-id="${esc(row.id)}" aria-label="${esc(row.name)} 교과구분">${T.types.map(t=>`<option ${type===t?'selected':''}>${esc(t)}</option>`).join('')}</select></td><td>${englishSelect(row)}</td></tr>`;}).join('')}</tbody></table>${courses.length?'':'<p class="empty-state">아직 등록한 과목이 없어요.</p>'}</div>`;}

 function reportHtml(term){
  if(!importReport||importReport.term!==term)return '';
  const {count,skipped}=importReport;
  const message=count?count+'과목을 반영했어요.':'기존 기록은 그대로예요.';
  return '<div class="import-report" role="status">'+(skipped.length?
   '<details><summary>'+message+' 제외한 '+skipped.length+'과목 보기</summary><ul>'+skipped.map(reason=>'<li>'+esc(reason)+'</li>').join('')+'</ul></details>':message)+'</div>';
 }
 function screenshotReview(term){
  if(!screenshotPreview||screenshotPreview.term!==term)return '';
  const rows=screenshotPreview.courses;
  return `<section class="screenshot-review"><div class="panel-head"><h3>확인이 필요한 과목</h3><button type="button" class="text-button" id="screenshot-review-cancel">취소</button></div><p>${rows.length}과목을 읽었어요. 과목·학점·성적을 확인한 뒤 반영해 주세요. 이미지는 보관하지 않아요.</p><form id="screenshot-review-form"><div class="screenshot-review-list">${rows.map((c,i)=>`<article>${field('ocrName'+i,'과목명',c.name,'required maxlength="100"')}${field('ocrCode'+i,'교과목번호',c.code,'maxlength="30"')}${field('ocrCredits'+i,'학점',c.credits,'required type="number" min="0.5" max="6" step="0.5"')}${select('ocrGrade'+i,'성적',[['','미확정 / 확인 필요'],...T.grades.map(g=>[g,g])],c.grade)}${select('ocrType'+i,'교과구분',T.types,c.courseType)}${c.ocrNeedsReview?'<p class="screenshot-row-warning">과목명 철자를 수강편람으로 보정했어요. 과목을 확인해 주세요.</p>':''}${!c.ocrCatalogMatched?'<p class="screenshot-row-warning">수강편람에서 찾지 못했어요. 선택한 학기와 과목 정보를 확인해 주세요.</p>':''}</article>`).join('')}</div><div class="simple-form-actions"><button type="submit" class="primary-button">이 학기에 반영</button></div></form></section>`;
 }
 function grades(state,H){entryYearContext=Number(state.profile.year);const s=result(state).summary,groups=semesterGroups(state),now=root.AcademicCalendar.currentTerm();
 return H.heading('나의 학기','<button type="button" class="primary-button" id="add-semester">학기 추가</button>')+
 (semesterFormOpen?`<section class="panel semester-add-panel"><div class="panel-head"><h2>학기 추가</h2><button type="button" class="text-button" id="cancel-add-semester">취소</button></div><form id="add-semester-form" class="panel-body">${termPicker('newSemester','학기',joinTerm(String(now.year),now.semester))}<div class="simple-form-actions"><button type="submit" class="primary-button">추가</button></div></form></section>`:'')+
 `<div class="stats-grid grade-stats">${H.stat('취득학점',String(s.totalCredits),'학점','','book')}${H.stat('평점평균',s.overallGpa==null?'—':E.formatGpa(s.overallGpa),'/ 4.3','','chart','green')}</div>`+
 `<div class="verify-consent">
   <label class="verify-toggle"><input type="checkbox" autocomplete="off" id="verify-grades"><span>PDF와 스크린샷을 Cloudflare로 분석하는 것에 동의합니다.</span></label>
   <button class="verify-more" id="verify-more" type="button" aria-haspopup="dialog" aria-controls="verify-info">자세히 보기</button>
  </div>
  <dialog class="verify-dialog verify-info" id="verify-info" aria-labelledby="verify-info-title">
   <h2 id="verify-info-title">Cloudflare로 성적을 어떻게 읽나요?</h2>
   <p>동의하지 않아도 PDF와 스크린샷을 불러올 수 있어요. 이때는 지금 쓰는 기기에서만 파일을 읽어요.</p>
   <h3>어떤 정보가 전송되나요?</h3>
   <p>체크만 해서는 아무것도 보내지 않아요. 파일을 고르면 과목 정보와 성적을 따로 잘라 각각 순서를 섞어요. 원본 파일과 과목별 성적을 연결하는 정보는 기기에 남아요.</p>
   <p>동의한 상태에서 파일을 고르면 바로 분석을 시작해요. 지학지니 검증 서버가 로그인을 확인한 뒤 과목 정보와 성적 이미지를 따로 Cloudflare AI에 보내요. 이름이나 학번이 표 안에 적힌 파일은 체크를 해제하고 기기에서만 읽어 주세요.</p>
   <h3>어떤 과목이 반영되나요?</h3>
   <p>순서를 바꿔 두 번 읽어요. 제대로 읽지 못한 칸은 한 번 더 확인해요. 그다음 과목명과 코드, 학점을 해당 학기 수강편람과 비교해요. PDF는 문서에 적힌 성적과도 대조해요. 결과가 다르거나 확인하기 어려운 과목은 따로 표시하고 기존 기록은 그대로 둬요.</p>
   <p>일치한 과목은 바로 반영돼요. 같은 글자를 두 번 다 잘못 읽을 수도 있으니, 반영된 성적은 원본과 비교해 주세요.</p>
   <p>한두 과목만 있으면 순서를 섞어도 성적을 짐작하기 쉬워요. 이때는 체크를 해제하고 기기에서 읽어 주세요.</p>
   <button type="button" class="secondary-button" id="verify-close">닫기</button>
  </dialog>
  <section class="panel transcript-upload"><div class="panel-head"><h2>성적증명서 불러오기 <span class="transcript-optional">(선택)</span></h2></div><div class="panel-body"><label class="transcript-dropzone"><span>성적증명서 PDF 업로드</span><input id="transcript-upload" type="file" accept=".pdf,application/pdf" ${transcriptBusy?'disabled':''}></label><p id="transcript-status" role="status" aria-live="polite">${esc(transcriptStatus)}</p>${reportHtml(null)}</div></section>`+
 `<div class="semester-list">${groups.map(group=>{const semester=E.evaluate({profile:state.profile,courses:group.courses,programs:audit(state).programs,overlapPolicy:audit(state).overlapPolicy}).summary;return `<div class="semester-entry"><details class="panel audit-details semester-card" data-semester="${esc(group.term)}" ${openSemesters.has(group.term)||courseEditorTerm===group.term?'open':''}><summary>${esc(group.label)}</summary><div class="semester-content"><div class="semester-summary"><div class="semester-summary-card"><span>취득학점</span><strong>${esc(semester.earnedCredits??0)}<small>학점</small></strong></div><div class="semester-summary-card"><span>평점평균</span><strong>${Number.isFinite(semester.overallGpa)?E.formatGpa(semester.overallGpa):'—'}<small>/ 4.3</small></strong></div></div><div class="semester-toolbar"><span>${group.courses.length}과목</span>${group.term==='unspecified'?'':'<div class="semester-import-actions"><button type="button" class="secondary-button" data-add-semester-course="'+esc(group.term)+'">과목 추가</button><button type="button" class="secondary-button" data-import-screenshot="'+esc(group.term)+'">스크린샷 불러오기</button><input type="file" data-screenshot-input="'+esc(group.term)+'" accept="image/png,image/jpeg,image/webp" hidden></div>'}</div>${reportHtml(group.term)}${screenshotReview(group.term)}${courseEditorTerm===group.term?semesterCourseForm(state,group.term):''}${semesterTable(group.courses,audit(state).programs,state.profile)}</div></details><button type="button" class="text-button semester-delete" data-delete-semester="${esc(group.term)}" aria-label="${esc(group.label)} 삭제">삭제</button></div>`;}).join('')||'<section class="panel"><p class="empty-state">학기를 추가해 주세요.</p></section>'}</div>`+
 (removedSemester&&removedSemester.state===state?`<div class="semester-undo"><button type="button" class="text-button" id="undo-semester">${esc(removedSemester.label)} 삭제 되돌리기</button></div>`:'')+
 (audit(state).lastDeletedCourse?'<div class="semester-undo"><button type="button" class="text-button" id="audit-undo-course">과목 삭제 되돌리기</button></div>':'');
 }
 function programIdentity(p){return P?.lookup(p)?.id||[p.college,p.department,p.major||p.name].map(x=>P?P.norm(x):String(x||'')).join('|');}
 function reconcileProgramCourses(courses,previous,next){
  if(!previous?.id)return courses;
  const identityChanged=!next||programIdentity(previous)!==programIdentity(next),criteriaChanged=identityChanged||['type','approvalTerm','curriculumYear','regulationChoice'].some(k=>String(previous[k]??'')!==String(next[k]??''));
  if(!criteriaChanged)return courses;
  return courses.map(row=>{
   if(!row.assignments?.includes(previous.id)&&row.provider!==previous.id&&!['recognizedProgramIds','suApprovedProgramIds','generalToMajorApprovedProgramIds','teachingToMajorApprovedProgramIds'].some(k=>Array.isArray(row[k])&&row[k].includes(previous.id))&&!Object.keys(row.overlapApprovals||{}).some(k=>k.split('|').includes(previous.id)))return row;
   const c={...row};delete c.overlapApproval;
   c.overlapApprovals=Object.fromEntries(Object.entries(c.overlapApprovals||{}).filter(([key])=>!key.split('|').includes(previous.id)));
   if(identityChanged){
    c.assignments=(c.assignments||[]).filter(id=>id!==previous.id);
    if(c.provider===previous.id){c.provider='other';c.offeringDepartment=previous.department||previous.name;}
    for(const k of ['recognizedProgramIds','suApprovedProgramIds','generalToMajorApprovedProgramIds','teachingToMajorApprovedProgramIds'])if(Array.isArray(c[k]))c[k]=c[k].filter(id=>id!==previous.id);
   }
   return c;
  });
 }
 function updateProgram(previous,changes){const next={...previous,...changes};if(previous.id&&['name','type','college','department','major','approvalTerm','curriculumYear','regulationChoice'].some(k=>String(previous[k]??'')!==String(next[k]??''))){next.rulesVerified=false;next.previousRuleDraft={minimumCredits:previous.minimumCredits,minimumRequiredCredits:previous.minimumRequiredCredits,minimumElectiveCredits:previous.minimumElectiveCredits,requiredCourses:previous.requiredCourses,ruleSource:previous.ruleSource,approvalTerm:previous.approvalTerm,curriculumYear:previous.curriculumYear};for(const k of ['minimumCredits','minimumRequiredCredits','minimumElectiveCredits','minimumTotalCredits','additionalGraduationCredits','totalCreditRuleVerified','requiredCourses','requiredCourseCredits','noRequiredCoursesConfirmed'])if(!(k in changes))delete next[k];}return next;}
 function updateCourse(previous,changes){const next={...previous,...changes};if(previous.id&&['name','code','term'].some(k=>previous[k]!==next[k])){delete next.englishTaughtOverride;if(next.transcriptOverrides?.englishTaught){next.transcriptOverrides={...next.transcriptOverrides};delete next.transcriptOverrides.englishTaught;}}if(previous.id&&(['name','code','credits','provider','category','term'].some(k=>previous[k]!==next[k])||E.identify(previous)!==E.identify(next))){for(const key of ['majorApproval','majorSUApproval','overlapApproval','generalToMajorApproval','recommendedApproval','basicMappingApproval','creditOverride','areaApproval','equivalenceApproval','basicFields'])delete next[key];for(const key of ['recognizedProgramIds','suApprovedProgramIds','generalToMajorApprovedProgramIds','teachingToMajorApprovedProgramIds','overlapApprovals'])if(!(key in changes))delete next[key];}if(previous.id&&[...(previous.assignments||[])].sort().join('|')!==[...(next.assignments||[])].sort().join('|')){delete next.overlapApproval;if(!('overlapApprovals' in changes))next.overlapApprovals=Object.fromEntries(Object.entries(previous.overlapApprovals||{}).filter(([pair])=>pair.split('|').every(id=>next.assignments?.includes(id))));}if(previous.id&&['name','code','term','offeringId'].some(key=>previous[key]!==next[key]))return clearGradingMethod(next);return next;}
 function download(name,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function bind(state,{save,render,notify}){
  entryYearContext=Number(state.profile.year);
  const a=audit(state),on=(id,event,fn)=>document.getElementById(id)?.addEventListener(event,fn);const saved=message=>{const pending=save();render();Promise.resolve(pending).then(ok=>{if(ok&&message)notify(message);}).catch(error=>notify(error.message));};
  const submit=(id,fn)=>on(id,'submit',async event=>{event.preventDefault();const button=event.target.querySelector('[type=submit]');if(button?.disabled)return;if(button)button.disabled=true;try{await fn(new FormData(event.target));}catch(error){notify(error.message);}finally{if(button?.isConnected)button.disabled=false;}});
  on('program-overlap-policy','change',event=>{a.overlapPolicy=event.target.value;saved('중복인정 기준을 저장했어요.');});
  document.querySelectorAll('[data-graduation-procedure]').forEach(input=>input.addEventListener('change',()=>{
   const id=input.dataset.graduationProcedure;
   if(!E.graduationProcedures.some(([key])=>key===id))return;
   a.confirmations[id]={completed:input.checked};
   Promise.resolve(save()).then(ok=>{if(ok)notify('저장했어요.');}).catch(error=>notify(error.message));
  }));
  document.querySelectorAll('[data-audit-filter]').forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.auditFilter;render();}));
  document.querySelector('#profile-form select[name="year"]')?.addEventListener('change',()=>refreshYearChoices(state));
  const tepsInput=document.querySelector('input[name="newTeps"]');
  if(tepsInput)tepsInput.addEventListener('input',()=>{
   tepsInput.value=tepsInput.value.replace(/[^0-9]/g,'');
   tepsInput.setCustomValidity(Number(tepsInput.value)>600?'0~600 사이의 점수를 입력해 주세요.':'');
  });
  submit('profile-form',f=>{const rawTeps=String(f.get('newTeps')??'');if(rawTeps!==''&&(!/^[0-9]+$/.test(rawTeps)||Number(rawTeps)>600))throw new Error('0~600 사이의 점수를 입력해 주세요.');const semester=root.AcademicCalendar.currentTerm().label,graduation=readTerm(f,'graduation',true,Number(f.get('year')));state.profile={...state.profile,name:f.get('name').trim()||'나',year:Number(f.get('year')),semester,graduation,newTeps:rawTeps===''?null:Number(rawTeps),completedTwoTermsBy2020:f.get('completedTwoTermsBy2020')==='yes'?true:f.get('completedTwoTermsBy2020')==='no'?false:undefined};saved('저장했어요.');});
  let pendingPdf=null,pdfBusy=false,pdfSequence=0;
  const modeDrafts={};
  on('program-manual-entry','change',event=>{
   const form=event.target.form,manual=event.target.checked;
   modeDrafts[manual?'catalog':'manual']={college:form.elements.college.value,department:form.elements.department.value,major:form.elements.major.value,name:form.elements.major.value};
   form.querySelector('.program-hierarchy').outerHTML=programPickers({...modeDrafts[manual?'manual':'catalog'],type:form.elements.type.value,manualEntry:manual});
   document.getElementById('program-pdf-box').hidden=!manual;
  });
  on('program-requirements-pdf','change',async event=>{
   let file=event.target.files[0];const sequence=++pdfSequence,status=document.getElementById('program-pdf-status'),form=event.target.form;
   pendingPdf=null;if(!file){pdfBusy=false;status.textContent='PDF를 골라 주세요.';return;}
   pdfBusy=true;status.textContent=`${file.name} · 내용을 읽고 있어요.`;
   try{
    const analysis=await root.ProgramPdf.extract(file,(page,total)=>{if(sequence===pdfSequence&&status.isConnected)status.textContent=`${file.name} · ${page} / ${total}쪽 읽는 중`;});
    if(sequence!==pdfSequence||!form.isConnected)return;
    pendingPdf={source:{name:file.name,size:file.size},analysis};
    status.textContent=analysis.needsOcr?`${file.name} · ${analysis.pageCount}쪽. 이미지로 된 쪽은 추가 인식이 필요해요.`:`${file.name} · ${analysis.pageCount}쪽 읽었어요. 이수요건 후보 ${analysis.requirementCandidates.length}개를 정리했어요.`;
   }catch(error){if(sequence===pdfSequence&&status.isConnected){status.textContent=error.name==='PasswordException'?'암호를 해제한 PDF를 올려 주세요.':error.message||'PDF를 읽지 못했어요. 다른 PDF로 다시 올려 주세요.';event.target.value='';}}
   finally{file=null;event.target.value='';if(sequence===pdfSequence)pdfBusy=false;}
  });
  document.querySelectorAll('[data-program-pdf-data]').forEach(button=>button.addEventListener('click',async()=>{
   try{
    const id=button.dataset.programPdfData,program=a.programs.find(p=>p.id===id),record=await root.ProgramPdf.get(program?.requirementsPdf);
    if(!record)throw new Error('분석 결과가 없어요. 파일을 다시 골라 주세요.');
    download(record.name.replace(/\.pdf$/i,'')+'-읽은데이터.json',record.analysis);
   }catch(error){notify(error.message);}
  }));
  on('audit-program-form','change',event=>{
   if(!['type','college','department'].includes(event.target.name)||event.currentTarget.elements.manualEntry.checked)return;
   const form=event.currentTarget,previous=a.programs.find(p=>p.id===programEditId)||{},items=programsForType(form.elements.type.value,previous);
   if(event.target.name==='type'){
    const container=form.querySelector('.program-hierarchy');
    container.outerHTML=programPickers({type:form.elements.type.value,college:form.elements.college.value,department:form.elements.department.value,major:form.elements.major.value,name:form.elements.major.value});
    return;
   }
   const college=form.elements.college.value,department=form.elements.department;
   const fill=(el,placeholder,values)=>{el.innerHTML=`<option value="">${placeholder}</option>`+[...new Set(values)].map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');};
   if(event.target.name==='college'){
    fill(department,'학과 선택',items.filter(p=>p.college===college).map(p=>p.department));department.disabled=!college;
   }
   const major=form.elements.major;
   fill(major,'전공 선택',items.filter(p=>p.college===college&&p.department===department.value).map(p=>p.major));major.disabled=!department.value;
  });
  on('audit-program-form','change',event=>{
   if(!['type','college','department','major','approvalYear','approvalSemester','curriculumYear','regulationChoice','manualEntry'].includes(event.target.name))return;
   const form=event.currentTarget,previous=a.programs.find(p=>p.id===programEditId)||{},draft=programDraft(new FormData(form),state.profile,previous);
   if(['type','college','department','major','manualEntry'].includes(event.target.name)){draft.curriculumYear=null;draft.regulationChoice='';}
   draft.completedMilestones={};
   form.querySelector('#program-rule-options').innerHTML=programRuleOptions(draft,state.profile.year,'extras');
   form.querySelector('#program-standard-options').innerHTML=programRuleOptions(draft,state.profile.year,'standard');
  });
  submit('audit-program-form',async f=>{
   if(pdfBusy)throw new Error('PDF를 읽고 있어요. 잠시 뒤 저장해 주세요.');
   const approvalTerm=validateApprovalTerm(readTerm(f,'approval'),state.profile.year),previous=a.programs.find(p=>p.id===programEditId)||{},draft=programDraft(f,state.profile,previous);
   if(!draft.name||(draft.manualEntry&&![draft.college,draft.department,draft.major].every(Boolean)))throw new Error('이수 유형과 전공을 모두 선택해 주세요.');
   if(a.programs.some(p=>p.id!==programEditId&&((p.catalogId&&p.catalogId===draft.catalogId)||(!draft.manualEntry&&p.name===draft.name))))throw new Error('이미 등록한 전공이에요. 기존 전공을 수정해 주세요.');
   const resolution=P?.resolve({...draft,approvalTerm},state.profile);
   if(resolution?.eligibleForApproval===false)throw new Error(resolution.message);
   if(resolution?.requiresStandardYear&&!P.standards(draft,state.profile).includes(draft.curriculumYear))throw new Error('적용할 졸업기준 연도를 선택해 주세요.');
   let requirementsPdf=previous.requirementsPdf;
   if(draft.manualEntry&&pendingPdf)requirementsPdf=await root.ProgramPdf.put(pendingPdf.source,pendingPdf.analysis);
   const program=updateProgram(previous,{...draft,id:programEditId||crypto.randomUUID(),requirementsPdf,approved:Boolean(approvalTerm),approvalTerm,milestoneRuleKey:resolution?.variantId,...(draft.manualEntry&&pendingPdf?{rulesVerified:false}:{})});
   state.grades=reconcileProgramCourses(state.grades,previous,program);
   a.programs=programEditId?a.programs.map(p=>p.id===program.id?program:p):[...a.programs,program];
   const currentGrades=state.grades,version=sessionVersion;importLoading(true,'다전공 과목을 확인하는 중');
   try{const refreshedGrades=await T.refreshProgramCourses(currentGrades,state.profile.year,a.programs);if(version!==sessionVersion)return;if(state.grades===currentGrades)state.grades=refreshedGrades;}finally{if(version===sessionVersion)importLoading(false);}
   programEditId=null;saved('다전공을 저장했어요.');
  });
  document.querySelectorAll('[data-edit-program]').forEach(b=>b.addEventListener('click',()=>{programEditId=b.dataset.editProgram;render();document.getElementById('program-editor').scrollIntoView({block:'start'});}));
  document.querySelectorAll('[data-remove-program]').forEach(b=>b.addEventListener('click',()=>{a.lastRemovedProgram=a.programs.find(p=>p.id===b.dataset.removeProgram);a.programs=a.programs.filter(p=>p.id!==b.dataset.removeProgram);for(const c of state.grades)if(c.assignments)c.assignments=c.assignments.filter(id=>id!==b.dataset.removeProgram);state.grades=reconcileProgramCourses(state.grades,a.lastRemovedProgram,null);if(programEditId===b.dataset.removeProgram)programEditId=null;saved('다전공을 삭제했어요.');}));
  on('clear-program-form','click',()=>{programEditId=null;render();});
  submit('audit-events-form',f=>{const changes={};for(const {key,count} of eventDefinitions(state))changes[key]=Array.from({length:Math.max(count,a.events[key]?.length||0)},(_,i)=>readTerm(f,`${key}${i}`)).filter(Boolean);a.events={...a.events,...changes};saved('저장했어요.');});
  on('verify-more','click',()=>document.getElementById('verify-info').showModal());
  on('verify-close','click',()=>document.getElementById('verify-info').close());
  on('transcript-upload','change',async event=>{
   let file=event.target.files[0];if(!file||transcriptBusy)return;
   importReport=null;transcriptBusy=true;event.target.disabled=true;
   const version=sessionVersion,loading=document.getElementById('transcript-loading'),cells=[],verify=document.getElementById('verify-grades')?.checked;
   if(loading){loading.oncancel=event=>event.preventDefault();if(!loading.open)loading.showModal();}
   document.getElementById('main')?.setAttribute('aria-busy','true');
   const status=document.getElementById('transcript-status'),show=message=>{transcriptStatus=message;if(status?.isConnected)status.textContent=message;};
   try{
    show('성적증명서를 읽고 있어요.');
    const pdf=await root.ProgramPdf.extract(file,(page,total)=>show(`성적증명서를 읽고 있어요. ${page} / ${total}`),verify?(p,items)=>root.GradeVerify.pdfPage(p,items,cells):null);
    if(version!==sessionVersion)return;
    if(pdf.needsOcr)throw new Error('이미지로 된 PDF는 아직 읽을 수 없어요. 텍스트가 포함된 성적증명서를 올려 주세요.');
    const parsed=T.parse(pdf.pages);
    let skipped=[];
    if(verify){
     const result=await root.GradeVerify.run({kind:'pdf',cells,original:parsed.courses,existing:state.grades});
     if(version!==sessionVersion)return;
     if(!result){show('저장한 성적은 그대로예요.');return;}
     skipped=result.skipped;
     if(!result.courses.length){
      importReport={term:null,count:0,skipped};show('');transcriptBusy=false;render();return;
     }
     parsed.courses=result.courses;parsed.semesters=[...new Set(result.courses.map(c=>c.term))];
     parsed.pending=result.courses.filter(c=>c.pending).length;
    }
    show('수강편람에서 교수와 과목 정보를 찾고 있어요.');
    const courses=await T.enrich(parsed.courses,state.profile.year,a.programs);if(version!==sessionVersion)return;const merged=T.merge(state.grades,courses);
    state.grades=merged.courses;state.isSampleData=false;
    a.semesters=[...new Set([...(Array.isArray(a.semesters)?a.semesters:[]),...parsed.semesters])];
    a.transcriptImport={sha256:pdf.sha256,importedAt:new Date().toISOString(),courseCount:courses.length,pendingCount:parsed.pending};
    parsed.semesters.forEach(t=>openSemesters.add(t));
    importReport={term:null,count:courses.length,skipped};
    show(parsed.pending?'성적 미확정 '+parsed.pending+'과목은 취득학점과 평점에서 제외돼요.':'');
    editId=null;courseEditorTerm=null;transcriptBusy=false;saved();
   }catch(error){if(version===sessionVersion)show(error.message||'성적증명서를 읽지 못했어요.');}
   finally{root.GradeVerify?.dispose(cells);file=null;event.target.value='';if(version===sessionVersion){transcriptBusy=false;if(loading?.open)loading.close();document.getElementById('main')?.removeAttribute('aria-busy');if(event.target.isConnected){event.target.disabled=false;event.target.value='';}}}
  });
  document.querySelectorAll('[data-import-screenshot]').forEach(button=>button.addEventListener('click',()=>{
   if(transcriptBusy)return;
   Array.from(document.querySelectorAll('[data-screenshot-input]')).find(input=>input.dataset.screenshotInput===button.dataset.importScreenshot)?.click();
  }));
  document.querySelectorAll('[data-screenshot-input]').forEach(input=>input.addEventListener('change',async event=>{
   let file=event.target.files[0];event.target.value='';if(!file||transcriptBusy)return;
   const term=input.dataset.screenshotInput,version=sessionVersion,verify=document.getElementById('verify-grades')?.checked;transcriptBusy=true;importLoading(true,'스크린샷 성적을 읽는 중');
   try{
    screenshotPreview=null;importReport=null;
    const catalog=await T.load(term);
    if(version!==sessionVersion)return;
    let analysis;
    if(verify){
     if(!document.getElementById('verify-grades')?.checked)return;
     const cells=await root.GradeVerify.screenshot(file);file=null;
     try{
      if(version!==sessionVersion)return;
      analysis=await root.GradeVerify.run({kind:'shot',cells,term,existing:state.grades});
      if(!analysis)return;
     }finally{root.GradeVerify.dispose(cells);}
    }else analysis=await root.ScreenshotImport.read(file,term,message=>{document.getElementById('transcript-loading')?.setAttribute('aria-label',message);},catalog);file=null;
    if(version!==sessionVersion)return;
    const accepted=[],review=[];
    for(const raw of analysis.courses){
     const row=root.ScreenshotImport.matchCatalog(raw,catalog);
     if(!verify){
      const exact=catalog.filter(c=>c.code===raw.code&&T.norm(c.name)===T.norm(raw.name)&&c.section===raw.subtitle&&c.credits===raw.credits);
      const conflict=state.grades.some(c=>courseSemester(c.term)===term&&(c.code===raw.code||T.norm(c.name)===T.norm(raw.name)));
      if(!raw.grade||raw.ocrGradeUnclear||raw.ocrNeedsReview||raw.ocrIdentityConflict||exact.length!==1||conflict){
       review.push(row);continue;
      }
     }
     delete row.ocrGradeUnclear;delete row.ocrCatalogMatched;
     accepted.push(row);
    }
    const courses=accepted.length?await T.enrich(accepted,state.profile.year,a.programs):[];
    if(version!==sessionVersion)return;
    if(courses.length){
     state.grades=T.merge(state.grades,courses).courses;state.isSampleData=false;
     a.semesters=[...new Set([...(a.semesters||[]),term])];
    }
    importReport={term,count:courses.length,skipped:analysis.skipped||[]};
    screenshotPreview=review.length?{term,courses:review}:null;
    openSemesters.add(term);editId=null;courseEditorTerm=null;transcriptBusy=false;
    if(courses.length)saved();else render();
   }catch(error){if(version===sessionVersion){transcriptBusy=false;screenshotPreview=null;render();notify(error.message||'스크린샷을 읽지 못했어요.');}}
   finally{file=null;event.target.value='';if(version===sessionVersion){transcriptBusy=false;importLoading(false);}}
  }));
  on('screenshot-review-cancel','click',()=>{screenshotPreview=null;render();});
  submit('screenshot-review-form',async f=>{
   if(!screenshotPreview||transcriptBusy)return;
   const preview=screenshotPreview,version=sessionVersion,rows=preview.courses.map((previous,i)=>{
    const name=String(f.get('ocrName'+i)||'').trim(),code=String(f.get('ocrCode'+i)||'').trim(),credits=Number(f.get('ocrCredits'+i)),grade=f.get('ocrGrade'+i),courseType=f.get('ocrType'+i);
    if(!name||name.length>100||!Number.isFinite(credits)||credits<=0||credits>6||(!T.grades.includes(grade)&&grade!=='')||!T.types.includes(courseType)||code&&!/^[A-Z]?\d{2,4}\.\d{3,6}[A-Z]?$/i.test(code))throw new Error('과목명·교과목번호·학점·성적을 확인해 주세요.');
    const key=preview.term+'|'+(code||'name:'+T.norm(name))+'|'+(previous.subtitle||'');
    const row={...previous,name,code,credits,grade,pending:grade==='',courseType,category:T.category(courseType),transcriptKey:key};delete row.ocrGradeUnclear;delete row.ocrCatalogMatched;
    if(code!==previous.code||name!==previous.name){delete row.offeringId;delete row.catalogIdentity;row.offerings=[];}
    return row;
   });
   if(new Set(rows.map(c=>T.norm(c.code)||'name:'+T.norm(c.name))).size!==rows.length)throw new Error('중복된 과목이 있어요. 교과목번호를 확인해 주세요.');
   transcriptBusy=true;importLoading(true,'과목 정보를 확인하는 중');
   try{
    const courses=await T.enrich(rows,state.profile.year,a.programs);if(version!==sessionVersion)return;
    const merged=T.merge(state.grades,courses);state.grades=merged.courses;state.isSampleData=false;
    a.semesters=[...new Set([...(a.semesters||[]),preview.term])];screenshotPreview=null;importReport=null;openSemesters.add(preview.term);
    saved(`${merged.added}과목 추가 · ${merged.updated}과목 업데이트했어요.`);
   }finally{if(version===sessionVersion){transcriptBusy=false;importLoading(false);}}
  });
  document.querySelectorAll('[data-major-row]').forEach(box=>box.addEventListener('change',()=>{
   const previous=state.grades.find(c=>c.id===box.dataset.majorRow);if(!previous)return;
   const linked=P?P.linkCourse(previous,a.programs):previous;
   const assignments=Array.from(box.querySelectorAll('[data-major-choice]:checked'),input=>input.value);
   const course=updateCourse(previous,{assignments,assignmentMode:'manual',category:'전공',courseType:linked.preMajorCourseType||T.courseType(previous)});
   if(previous.transcriptKey)course.transcriptOverrides={...course.transcriptOverrides,courseType:true,category:true};
   state.grades=state.grades.map(c=>c.id===course.id?course:c);saved('저장했어요.');
  }));
  document.querySelectorAll('[data-course-inline]').forEach(control=>control.addEventListener('change',()=>{
   const previous=state.grades.find(c=>c.id===control.dataset.courseId);if(!previous)return;
   const field=control.dataset.courseInline;let course;
   if(field==='credits'){
    if(!control.checkValidity()||!Number.isFinite(Number(control.value))||Number(control.value)<=0){control.reportValidity();control.value=previous.credits;return;}
    course=updateCourse(previous,{credits:Number(control.value)});
   }else if(field==='grade')course={...previous,grade:control.value,pending:control.value===''};
   else if(field==='offeringId'){course=T.applyOffering(previous,control.value,a.programs);if(previous.offeringId!==course.offeringId)course=clearGradingMethod(course);}
   else if(field==='englishTaught')course=T.setEnglishTaught(previous,control.value);
   else if(field==='gradingMethod'){if(!['','native-su','converted-su'].includes(control.value))return;course={...previous,gradingMethod:control.value||undefined};}
   else if(field==='courseType'){
    course=changeType(previous,control.value,a.programs);
    if(control.value==='교양(권장과목)')course.recommendedApproval={status:'confirmed',evidence:'교양 권장과목으로 직접 선택'};else delete course.recommendedApproval;
   }else return;
   if(P&&field!=='courseType')course=P.linkCourse(course,a.programs);
   if(previous.transcriptKey){course.transcriptOverrides={...course.transcriptOverrides,[field]:true};if(field==='grade')course.transcriptOverrides.pending=true;if(field==='courseType'){course.transcriptOverrides.category=true;course.transcriptOverrides.recommendedApproval=true;}}
   state.grades=state.grades.map(c=>c.id===course.id?course:c);
   saved(field==='courseType'&&majorType(control.value)&&!course.assignments?.length?'학점을 반영할 전공을 선택해 주세요.':'저장했어요.');
  }));
  on('add-semester','click',()=>{semesterFormOpen=!semesterFormOpen;render();document.getElementById('add-semester-form')?.scrollIntoView({block:'center'});});
  on('cancel-add-semester','click',()=>{semesterFormOpen=false;render();});
  submit('add-semester-form',f=>{
   const term=readTerm(f,'newSemester');if(!term)throw new Error('추가할 학기를 골라 주세요.');
   if(semesterGroups(state).some(g=>g.term===term))throw new Error('이미 추가한 학기예요.');
   a.semesters=[...(Array.isArray(a.semesters)?a.semesters:[]),term];
   semesterFormOpen=false;openSemesters.add(term);saved('학기를 추가했어요.');
  });
  document.querySelectorAll('[data-delete-semester]').forEach(button=>button.addEventListener('click',()=>{
   if(transcriptBusy)return;
   const term=button.dataset.deleteSemester,group=semesterGroups(state).find(g=>g.term===term);
   if(!group)return;
   const count=group.courses.length;
   if(!root.confirm(count?group.label+'에 등록한 '+count+'과목과 성적을 모두 삭제할까요?':group.label+'을 삭제할까요?'))return;
   removedSemester={state,term,label:group.label,courses:group.courses};
   state.grades=state.grades.filter(c=>courseSemester(c.term)!==term);
   a.semesters=semesterGroups(state).map(g=>g.term).filter(t=>t!==term&&t!=='unspecified');
   if(a.lastDeletedCourse&&courseSemester(a.lastDeletedCourse.term)===term)delete a.lastDeletedCourse;
   if(courseEditorTerm===term){editId=null;courseEditorTerm=null;}
   if(screenshotPreview?.term===term)screenshotPreview=null;
   openSemesters.delete(term);transcriptStatus='';importReport=null;
   saved('삭제했어요.');
  }));
  on('undo-semester','click',()=>{
   if(transcriptBusy||removedSemester?.state!==state)return;
   const {term,courses}=removedSemester;
   if(state.grades.some(c=>courseSemester(c.term)===term||courses.some(old=>old.id&&old.id===c.id))){
    notify('새로 입력한 과목이 있어 되돌릴 수 없어요.');return;
   }
   if(term!=='unspecified')a.semesters=[...new Set([...(a.semesters||[]),term])];
   state.grades.push(...courses);openSemesters.add(term);removedSemester=null;
   saved('삭제 전으로 되돌렸어요.');
  });
  document.querySelectorAll('[data-semester]').forEach(details=>details.addEventListener('toggle',()=>{if(details.isConnected){if(details.open)openSemesters.add(details.dataset.semester);else openSemesters.delete(details.dataset.semester);}}));
  document.querySelectorAll('[data-add-semester-course]').forEach(button=>button.addEventListener('click',()=>{editId=null;courseEditorTerm=button.dataset.addSemesterCourse;openSemesters.add(courseEditorTerm);render();document.getElementById('audit-course-form')?.scrollIntoView({block:'center'});}));
  const courseForm=document.getElementById('audit-course-form');
  let selectedCourse=P?P.linkCourse(state.grades.find(c=>c.id===editId)||{},a.programs):state.grades.find(c=>c.id===editId)||{},courseMatches=[],lookupSequence=0;
  const fixedCourseTerm=courseEditorTerm==='unspecified'?'':courseEditorTerm;
  const syncMajorChoices=()=>{
   const box=document.getElementById('course-major-choices');
   const major=majorType(courseForm.elements.courseType.value);
   box.hidden=box.disabled=!major;
   if(major&&selectedCourse.assignmentMode!=='manual'){
    const next=changeType(selectedCourse,courseForm.elements.courseType.value,a.programs);
    box.querySelectorAll('input').forEach(input=>input.checked=next.assignments?.includes(input.value));
   }
  };
  const refreshAcknowledgements=()=>{
   if(!courseForm)return;
   const f=new FormData(courseForm),previous=state.grades.find(c=>c.id===editId)||{};
   const draft={...previous,...selectedCourse,category:f.get('category'),provider:f.get('provider'),grade:f.get('grade'),assignments:f.getAll('assignment'),recognizedProgramIds:f.getAll('recognizedProgram'),suApprovedProgramIds:f.getAll('suApprovedProgram'),generalToMajorApprovedProgramIds:f.getAll('generalToMajorApprovedProgram'),teachingToMajorApprovedProgramIds:f.getAll('teachingToMajorApprovedProgram'),overlapApprovals:Object.fromEntries(f.getAll('overlapPair').map(key=>[key,true]))};
   delete draft.overlapApproval;
   document.getElementById('course-acknowledgements').innerHTML=courseAcknowledgements(draft,a.programs);
  };
  const syncCourseSource=()=>{
   if(!courseForm)return;
   courseForm.elements.provider.value=selectedCourse.provider||'unknown';
   courseForm.elements.departmentDisplay.value=selectedCourse.offeringDepartment||'';
   courseForm.elements.englishTaught.value=selectedCourse.englishTaught===true?'yes':selectedCourse.englishTaught===false?'no':'unknown';
   courseForm.elements.languageDisplay.value=selectedCourse.englishTaught===true?'영어':selectedCourse.englishTaught===false?'한국어':'';
  };
  const closeCourseSearch=()=>{const list=document.getElementById('course-search-results');if(list)list.hidden=true;courseForm?.elements.namedItem('name').setAttribute('aria-expanded','false');};
  const chooseCatalogCourse=async index=>{
   const row=courseMatches[index];if(!row||!courseForm)return;
   const sequence=++lookupSequence;closeCourseSearch();
   const type=T.normalizeType(row.category);
   const next=await T.enrichOne({name:row.name,code:row.code,term:fixedCourseTerm,category:T.category(type),courseType:type,assignments:[]},state.profile.year,a.programs);
   if(sequence!==lookupSequence||!courseForm.isConnected)return;
   selectedCourse=next;
   courseForm.elements.namedItem('name').value=row.name;courseForm.elements.code.value=row.code;
   if(Number.isFinite(row.credits))courseForm.elements.credits.value=row.credits;
   courseForm.elements.courseType.value=next.courseType||type;courseForm.elements.category.value=next.category;
   courseForm.elements.generalArea.value=next.generalArea||'';
   document.getElementById('course-general-area').hidden=next.category!=='교양';
   document.getElementById('course-professor-options').innerHTML=professorSelect(next,false);
   courseForm.querySelectorAll('[name="assignment"]').forEach(input=>input.checked=next.assignments.includes(input.value));
   syncCourseSource();syncMajorChoices();refreshAcknowledgements();
  };
  on('course-name-search','input',async()=>{
   const input=courseForm.elements.namedItem('name'),query=input.value,sequence=++lookupSequence,list=document.getElementById('course-search-results');
   selectedCourse={name:query,term:fixedCourseTerm,provider:'unknown',englishTaught:null,offerings:[],assignments:[],assignmentMode:'automatic'};
   courseForm.elements.code.value='';courseForm.elements.generalArea.value='';syncCourseSource();document.getElementById('course-professor-options').innerHTML=professorSelect(selectedCourse,false);
   syncMajorChoices();
   document.getElementById('course-acknowledgements').innerHTML='';
   if(!query.trim()){closeCourseSearch();return;}
   list.hidden=false;input.setAttribute('aria-expanded','true');list.textContent='수업을 찾고 있어요.';
   try{
    const rows=await T.load(fixedCourseTerm);if(sequence!==lookupSequence||!courseForm.isConnected)return;
    courseMatches=T.search(rows,query);
    list.innerHTML=courseMatches.length?courseMatches.map((row,index)=>`<button type="button" role="option" aria-selected="false" data-course-choice="${index}"><span>${esc(row.name)}</span><small>${esc(row.code)}</small></button>`).join(''):'<p>해당 학기에 일치하는 과목이 없어요.</p>';
    list.querySelectorAll('[data-course-choice]').forEach(button=>{button.addEventListener('pointerdown',event=>event.preventDefault());button.addEventListener('click',()=>chooseCatalogCourse(Number(button.dataset.courseChoice)).catch(error=>notify(error.message)));});
   }catch{if(sequence===lookupSequence&&courseForm.isConnected)list.textContent='수강편람을 불러오지 못했어요. 잠시 후 다시 입력해 주세요.';}
  });
  on('course-name-search','keydown',event=>{
   const list=document.getElementById('course-search-results');if(event.key==='Escape'){closeCourseSearch();return;}
   if(!list?.hidden&&['Enter','ArrowDown'].includes(event.key)&&list.querySelector('button')){event.preventDefault();if(event.key==='Enter')chooseCatalogCourse(0).catch(error=>notify(error.message));else list.querySelector('button').focus();}
  });
  on('course-search-results','keydown',event=>{
   const buttons=[...event.currentTarget.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);
   if(event.key==='Escape'){closeCourseSearch();courseForm.elements.namedItem('name').focus();}
   if(['ArrowDown','ArrowUp'].includes(event.key)&&index>=0){event.preventDefault();buttons[(index+(event.key==='ArrowDown'?1:buttons.length-1))%buttons.length].focus();}
  });
  courseForm?.querySelector('.course-autocomplete').addEventListener('focusout',()=>{queueMicrotask(()=>{if(courseForm.isConnected&&!courseForm.querySelector('.course-autocomplete').contains(document.activeElement))closeCourseSearch();});});
  on('audit-course-form','change',async event=>{
   const f=new FormData(event.currentTarget);
   if(event.target.name==='assignment')selectedCourse={...selectedCourse,assignmentMode:'manual'};
   if(event.target.name==='courseType'){courseForm.elements.category.value=T.category(f.get('courseType'));selectedCourse=changeType(selectedCourse,f.get('courseType'),a.programs);syncMajorChoices();}
   if(event.target.name==='offeringId'){selectedCourse=T.applyOffering(selectedCourse,f.get('offeringId'),a.programs);if(selectedCourse.assignmentMode!=='manual')courseForm.querySelectorAll('[name="assignment"]').forEach(input=>input.checked=selectedCourse.assignments?.includes(input.value));syncCourseSource();}
   if(event.target.name==='code'){
    const sequence=++lookupSequence;try{const next=await T.enrichOne({name:f.get('name'),code:f.get('code'),term:fixedCourseTerm,category:f.get('category'),assignments:[]},state.profile.year,a.programs);if(sequence===lookupSequence&&courseForm.isConnected){selectedCourse=next;syncCourseSource();document.getElementById('course-professor-options').innerHTML=professorSelect(next,false);}}catch{/* Preserve manual input. */}
   }
   document.getElementById('course-general-area').hidden=courseForm.elements.category.value!=='교양';
   if(!['recognizedProgram','suApprovedProgram','generalToMajorApprovedProgram','teachingToMajorApprovedProgram','overlapPair'].includes(event.target.name))refreshAcknowledgements();
  });
  submit('audit-course-form',async f=>{
   const previous=state.grades.find(c=>c.id===editId)||{},term=fixedCourseTerm||previous.term||'',name=f.get('name').trim(),key=E.identify({name,code:f.get('code')})||undefined;
   if(!name)throw new Error('과목명을 입력해 주세요.');
   if(!term)throw new Error('수강 학기를 골라 주세요.');
   let course=updateCourse(previous,{id:editId||crypto.randomUUID(),name,ruleKey:key,code:f.get('code')?.trim()||undefined,credits:Number(f.get('credits')),grade:f.get('grade'),pending:f.get('grade')==='',courseType:f.get('courseType'),term,category:f.get('category'),provider:f.get('provider'),offeringId:f.get('offeringId')||'',generalArea:f.get('generalArea')||'',assignments:f.getAll('assignment'),englishTaught:f.get('englishTaught')==='unknown'?null:f.get('englishTaught')==='yes',recognizedProgramIds:f.getAll('recognizedProgram'),suApprovedProgramIds:f.getAll('suApprovedProgram'),generalToMajorApprovedProgramIds:f.getAll('generalToMajorApprovedProgram'),teachingToMajorApprovedProgramIds:f.getAll('teachingToMajorApprovedProgram'),overlapApprovals:Object.fromEntries(f.getAll('overlapPair').map(key=>[key,true]))});
   course=await T.enrichOne({...course,preMajorRecognitionDisabled:Boolean(selectedCourse.preMajorRecognitionDisabled),assignmentMode:selectedCourse.assignmentMode||(previous.assignments?.length?'manual':'automatic'),offeringId:f.get('offeringId')||''},state.profile.year,a.programs);
   course.courseType=f.get('courseType');
   if(previous.transcriptKey)course.transcriptOverrides={...course.transcriptOverrides,credits:true,grade:true,pending:true,courseType:true,category:true};
   if(f.get('counted')==='auto')delete course.counted;else course.counted=f.get('counted')==='yes';
   a.semesters=[...new Set([...semesterGroups(state).filter(g=>g.term!=='unspecified').map(g=>g.term),term])];
   state.grades=editId?state.grades.map(c=>c.id===editId?course:c):[...state.grades,course];openSemesters.add(term);editId=null;courseEditorTerm=null;saved('과목을 저장했어요.');
  });
  document.querySelectorAll('[data-edit-course]').forEach(b=>b.addEventListener('click',()=>{editId=b.dataset.editCourse;courseEditorTerm=courseSemester(state.grades.find(c=>c.id===editId)?.term);openSemesters.add(courseEditorTerm);render();document.getElementById('audit-course-form').scrollIntoView({block:'start'});}));
  document.querySelectorAll('[data-audit-delete]').forEach(b=>b.addEventListener('click',()=>{a.semesters=semesterGroups(state).filter(g=>g.term!=='unspecified').map(g=>g.term);a.lastDeletedCourse=state.grades.find(c=>c.id===b.dataset.auditDelete);state.grades=state.grades.filter(c=>c.id!==b.dataset.auditDelete);if(editId===b.dataset.auditDelete){editId=null;courseEditorTerm=null;}saved('과목을 삭제했어요.');}));
  on('audit-undo-course','click',()=>{if(a.lastDeletedCourse&&!state.grades.some(c=>c.id===a.lastDeletedCourse.id)){openSemesters.add(courseSemester(a.lastDeletedCourse.term));state.grades.push(a.lastDeletedCourse);delete a.lastDeletedCourse;saved('과목을 되돌렸어요.');}else notify('되돌릴 과목이 없어요.');});
  on('audit-cancel-edit','click',()=>{editId=null;courseEditorTerm=null;render();});
 }
 function validateImport(data){
  const valid=!!data&&!!data.profile&&Number.isInteger(data.profile.year)
   &&['name','semester','graduation','track'].every(k=>data.profile[k]===undefined||typeof data.profile[k]==='string')
   &&Array.isArray(data.programs)&&data.programs.length<=20
   &&data.programs.every(p=>p&&typeof p.id==='string'&&typeof p.name==='string'&&typeof p.type==='string'
    &&(p.requiredCourses===undefined||(Array.isArray(p.requiredCourses)&&p.requiredCourses.every(n=>typeof n==='string'))))
   &&Array.isArray(data.courses)&&data.courses.length<=2000
   &&data.courses.every(c=>c&&typeof c.name==='string'&&typeof c.id==='string'&&typeof c.category==='string'&&Number.isFinite(c.credits)&&((c.grade in E.points)||(c.pending===true&&c.grade===''))
    &&(c.assignments===undefined||(Array.isArray(c.assignments)&&c.assignments.every(v=>typeof v==='string')))
    &&(c.basicFields===undefined||Array.isArray(c.basicFields)))
   &&(!data.events||['aptitudeTerms','firstAidTerms','genderEducationTerms'].every(k=>data.events[k]===undefined||Array.isArray(data.events[k])));
  if(!valid)throw new Error('백업 파일을 읽지 못했어요. 이 사이트에서 받은 백업 파일인지 확인해 주세요.');
  return data;
 }

 function resetSession(){importReport=null;removedSemester=null;sessionVersion++;root.GradeVerify?.cancel();root.ScreenshotImport?.cancel();screenshotPreview=null;editId=null;programEditId=null;filter='all';semesterFormOpen=false;courseEditorTerm=null;openSemesters.clear();transcriptStatus='';transcriptBusy=false;if(typeof document!=='undefined')importLoading(false);}
 root.GraduationUI={changeType,majorChoices,englishSelect,gradingMethodSelect,resetSession,simulation,profile,grades,bind,payload,result,defaultAudit,validateImport,yearOptions,graduationYears,refreshYearChoices,eventDefinitions,approvalYears,validateApprovalTerm,splitTerm,joinTerm,termPicker,programPickers,programSelection,programsForType,directProgramType,refreshProgramChoices,updateProgram,updateCourse,reconcileProgramCourses,programDraft,programRuleOptions,courseTemplates,courseAcknowledgements,semesterGroups};
})(globalThis);
