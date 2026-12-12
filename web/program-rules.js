/* Deterministic multi-major applicability and course checks. No storage/network. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./program-rules-data.js'));
 else root.ProgramRules=factory(root.SNUProgramRulesData);
})(globalThis,function(DATA){
 'use strict';
 const norm=s=>String(s??'').normalize('NFKC').replace(/[\s·ㆍ‧⋅:：()（）,._\-]/g,'').toLowerCase();
 const sum=rows=>Math.round(rows.reduce((n,c)=>n+c.credits,0)*100)/100;
 const regular=t=>/^\d{4}-[12]$/.test(String(t));
 const same=(a,b)=>norm(a)===norm(b);
 const validSource=id=>!!DATA.sources[id];
 const itemById=new Map(DATA.items.map(item=>[item.id,item]));
 const departmentMajors=new Map();
 for(const item of DATA.items){const key=norm(item.department);if(!departmentMajors.has(key))departmentMajors.set(key,new Set());departmentMajors.get(key).add(norm(item.major));}
 function departmentOwners(department,programs){
  const name=norm(department);if(!name)return [];
  const exact=programs.filter(p=>[p.major,p.name].some(value=>value&&norm(value)===name));
  if(exact.length)return exact;
  // A shared school is not proof of a specific sub-major, even when only one is selected.
  if(departmentMajors.get(name)?.size>1)return [];
  return programs.filter(p=>{const item=lookup(p);return [p.department,item?.mismatch?null:item?.department,item?.mismatch?null:item?.major].some(value=>value&&norm(value)===name);});
 }
 function linkCourse(course,programs=[]){
  if(!course||typeof course!=='object')return course;
  const options=Array.isArray(course.offerings)?course.offerings:[],selected=options.find(o=>o.id===course.offeringId);
  const sources=selected?[selected.department]:options.length?options.map(o=>o.department):[course.offeringDepartment];
  const departments=[...new Set(sources.filter(d=>typeof d==='string'&&d.trim()))];
  const department=departments.length===1&&sources.every(d=>typeof d==='string'&&d.trim())?departments[0]:'';
  const owners=departmentOwners(department,programs);
  let provider=course.provider;
  if(department)provider=norm(department)===norm('지구과학교육과')?'earth':owners.length===1?owners[0].id:'other';
  else if(options.length)provider='unknown';
  const next={...course,preMajorProgramId:null,preMajorCourseType:null,...(department||options.length?{offeringDepartment:department,provider}:{})};
  const manual=course.assignmentMode==='manual';
  const ownerProgram=owners.length===1?owners[0]:null,identity=course.catalogIdentity;
  const termIndex=value=>{const m=/^(20\d{2})-(1|summer|2|winter)$/.exec(String(value));return m?Number(m[1])*4+({'1':0,summer:1,'2':2,winter:3})[m[2]]:null;};
  const taken=termIndex(course.term),approved=termIndex(ownerProgram?.approvalTerm);
  const exact=identity&&course.code&&same(course.code,identity.code)&&same(course.name,identity.name)&&same(department,identity.department);
  const catalogType=identity?.category;
  const preMajor=!course.preMajorRecognitionDisabled&&!['전공','교직'].includes(course.category)&&ownerProgram?.approved===true&&(!manual||course.assignments?.includes(ownerProgram.id))&&taken!==null&&approved!==null&&taken<approved&&exact&&['전공필수','전공선택'].includes(catalogType);
  if(preMajor){
   const rule=ownerProgram.autoRule,required=rule?.groups?.some(g=>!g.crossDepartment&&g.courses.some(spec=>matches(course,spec)));
   next.preMajorProgramId=ownerProgram.id;next.preMajorCourseType=required?'전공필수':rule?.groups?.length?'전공선택':catalogType;
  }
  if(manual)return next;
  if(course.category!=='전공'&&!preMajor)return course.assignmentMode==='automatic'?{...next,assignments:[]}:next;
  const ids=Array.isArray(course.assignments)?course.assignments:[];
  const owner=provider==='earth'?'home':programs.some(p=>p.id===provider)?provider:null;
  const staleHome=ids.length===1&&ids[0]==='home'&&owner&&owner!=='home'&&!(course.majorApproval?.status==='confirmed'&&course.majorApproval?.evidence);
  if(course.assignmentMode==='automatic'||!ids.length||staleHome){
   next.assignments=owner?[owner]:[];next.assignmentMode='automatic';
  }
  return next;
 }
 function lookup(p){
  if(p.manualEntry||p.type==='designed'||p.type==='commonScience')return null;
  if(p.catalogId){
   const item=itemById.get(p.catalogId);
   if(!item)return null;
   if((p.major&&!same(p.major,item.major))||(p.department&&!same(p.department,item.department))||(p.college&&!same(p.college,item.college)))return {mismatch:true};
   return item;
  }
  const items=DATA.items.filter(x=>(p.major?same(p.major,x.major):same(p.name,x.name)||same(p.name,x.major))&&(!p.college||same(p.college,x.college))&&(!p.department||same(p.department,x.department)));
  const typed=items.filter(x=>p.type==='combined'?x.college==='연합전공':p.type==='linked'?x.college==='연계전공':!['연합전공','연계전공'].includes(x.college));
  return typed.length===1?typed[0]:null;
 }
 function standards(p,profile){const item=lookup(p);return item?.standardYears?.filter(y=>y>=Number(profile.year))||[];}
 function conditions(c,year,term,standard){return (c.entryMin===undefined||year>=c.entryMin)&&(c.entryMax===undefined||year<=c.entryMax)&&(!c.approvalFrom||term>=c.approvalFrom)&&(!c.approvalBefore||term<c.approvalBefore)&&(!c.standardYears||c.standardYears.includes(standard));}
 function resolve(p,profile={}){
  if(same(p.major||p.name,'지구과학교육과'))return {automatic:true,status:'excludedHome',eligibleForApproval:false,coverageComplete:false,message:'주전공과 같은 전공은 다전공으로 추가할 수 없어요.'};
  const item=lookup(p);
  if(!item)return {automatic:false,status:'manual',coverageComplete:false};
  const base={automatic:true,itemId:item.id,version:DATA.version,coverageComplete:false,groups:[],minimumGpa:2,minimumCredits:null,minimumRequiredCredits:null,minimumElectiveCredits:null,minimumCreditsVerified:false,milestones:[],notes:[]};
  if(item.mismatch)return {...base,status:'identityMismatch',eligibleForApproval:false,message:'전공을 다시 선택해 주세요.'};
  const year=Number(profile.year),approval=p.approvalTerm;
  if(!DATA.supportedEntryYears.includes(year))return {...base,status:'unsupportedYear',message:'이 학번에 적용되는 요건은 아직 확인 중이에요.'};
  const expected=item.college==='연합전공'?'combined':item.college==='연계전공'?'linked':null;
  if(expected?p.type!==expected:!['double','minor'].includes(p.type))return {...base,status:'invalidType',eligibleForApproval:false,message:'전공과 이수 유형을 함께 확인해 주세요.'};
  const rows=item.baselineRows||[];
  if(rows.some(r=>r.providedInSnapshot===false))return {...base,status:'notOffered',eligibleForApproval:false,message:'확인한 기준에서는 이 전공의 복수·부전공을 제공하지 않아요. 개별 승인 여부는 학과에 확인해 주세요.'};
  if(!regular(approval)||Number(approval.slice(0,4))<year)return {...base,status:'needsApproval',message:'선발 학기를 선택하면 적용 요건을 확인할 수 있어요.'};
  const resolved={...base,status:'partial',name:item.name,standardYears:standards(p,profile),requiresStandardYear:item.requiresStandardYear};
  for(const row of rows){
   if(row.approvalTermFrom&&!(row.conditionAppliesTo==='double'&&p.type==='minor')&&approval<row.approvalTermFrom)continue;
   if(row.entryYearReference&&year<row.entryYearReference)continue;
   if(row.entryYearFrom&&year<row.entryYearFrom)continue;
   if(row.effectiveChangeDateUnverified){resolved.notes.push('적용 시기별 학점 기준을 추가로 확인하고 있어요.');continue;}
   const target=p.type==='double'?row.doubleCredits:row.minorCredits;
   if(Number.isFinite(target)){resolved.minimumCredits=target;resolved.minimumCreditsVerified=true;resolved.sourceId=item.commonSourceId;}
  }
  if(resolved.minimumCredits===null){resolved.minimumCredits=['minor','linked'].includes(p.type)?21:39;resolved.minimumIsSchoolFloor=true;}
  if(item.requiresStandardYear&&!resolved.standardYears.includes(Number(p.curriculumYear)))return {...resolved,status:'needsStandardYear',message:'적용할 졸업기준 연도를 선택해 주세요.'};
  const adopt=item.major==='통계학과'&&p.type==='double'&&year===2020&&p.regulationChoice==='adopt2021';
  const variants=item.variants.filter(v=>v.types.includes(p.type)&&validSource(v.sourceId)&&conditions(v.conditions,adopt?2021:year,adopt&&approval<'2021-1'?'2021-1':approval,Number(p.curriculumYear)));
  if(variants.length===1){Object.assign(resolved,variants[0]);resolved.automatic=true;resolved.status='resolved';resolved.minimumCreditsVerified=true;resolved.variantId=variants[0].id;resolved.coverageComplete=false;}
  else if(variants.length>1){resolved.status='ambiguous';resolved.message='적용 조건이 겹쳐 학과 확인이 필요해요.';}
  else resolved.message='학점 기준을 반영했어요. 세부요건은 확인된 항목부터 추가하고 있어요.';
  if(item.historical){resolved.status='historical';resolved.message='과거 전공의 선발 당시 규정과 경과조치를 확인해 주세요.';}
  return resolved;
 }
 function hydrate(p,profile){const resolution=resolve(p,profile);return resolution.automatic?{...p,autoRule:resolution}:p;}
 function matches(row,spec){
  if(spec.code&&row.code)return norm(spec.code)===norm(row.code);
  return [spec.name,...(spec.aliases||[])].some(n=>same(n,row.name));
 }
 function chooseGroup(group,rows,used){
  const available=rows.filter(r=>!used.has(r.id));
  function bundle(specs){
   const chosen=[],missing=[];
   for(const spec of specs){const row=available.find(r=>!chosen.some(c=>c.id===r.id)&&matches(r,spec));if(row)chosen.push(row);else missing.push(spec.name);}
   return {chosen,missing,creditChanges:chosen.filter(r=>specs.some(s=>matches(r,s)&&Number.isFinite(s.credits)&&s.credits!==r.credits)).map(r=>r.name)};
  }
  let result;
  if(group.minimumCount||group.minimumCredits){
   const found=available.filter(r=>group.courses.some(s=>matches(r,s)));
   // One record of each canonical subject; an input alias cannot count twice.
   const unique=found.filter((r,i)=>!found.slice(0,i).some(a=>group.courses.some(s=>matches(a,s)&&matches(r,s))));
   const count=group.minimumCount||1,target=group.minimumCredits||0;
   const chosen=[];
   for(const row of unique){if(chosen.length>=count&&sum(chosen)>=target)break;chosen.push(row);}
   result={chosen,missing:chosen.length>=count&&sum(chosen)>=target?[]:[`${group.courses.map(c=>c.name).join(' / ')} 중 ${count}과목${target?`·${target}학점 이상`:''}`],creditChanges:[]};
  }else{
   const bundles=[bundle(group.courses),...(group.alternativeBundles||[]).map(bundle)];
   bundles.sort((a,b)=>a.missing.length-b.missing.length||a.creditChanges.length-b.creditChanges.length||a.chosen.length-b.chosen.length);result=bundles[0];
  }
  for(const row of result.chosen)used.add(row.id);
  return {...result,id:group.id,label:group.label||({'required':'필수과목','core':'필수과목','math-statistics':'수리통계 과목','analysis':'해석개론','linear':'선형대수학','thesis-course':'논문교과목','engineering-intro':'공대 공통과목','seminar':'졸업 세미나','third-year-choice':'3학년 지정과목'}[group.id])||(group.id.startsWith('area-')?`전공필수 ${group.id.slice(5)}영역`:'지정과목')};
 }
 function progress(p,rows){
  const r=p.autoRule||{},used=new Set(),groups=(r.groups||[]).map(g=>chooseGroup(g,rows,used));
  const ruleClassified=groups.length>0,explicit=rows.filter(c=>['전공필수','전공선택'].includes(c.courseType)),classified=ruleClassified||rows.length>0&&explicit.length===rows.length;
  const required=ruleClassified?rows.filter(c=>used.has(c.id)):explicit.filter(c=>c.courseType==='전공필수'),elective=ruleClassified?rows.filter(c=>!used.has(c.id)):explicit.filter(c=>c.courseType==='전공선택');
  const finished=ruleClassified&&groups.every(g=>!g.missing.length&&!g.creditChanges.length);
  const requiredTarget=Number.isFinite(r.minimumRequiredCredits)?r.minimumRequiredCredits:finished?sum(required):null;
  const electiveTarget=Number.isFinite(r.minimumElectiveCredits)?r.minimumElectiveCredits:Number.isFinite(r.minimumCredits)&&Number.isFinite(requiredTarget)?Math.max(0,r.minimumCredits-(finished?sum(required):requiredTarget)):null;
  return {id:p.id,name:p.name,required:{current:ruleClassified||explicit.length?sum(required):null,target:requiredTarget},elective:{current:ruleClassified||explicit.length?sum(elective):null,target:electiveTarget},classified,unclassifiedCredits:ruleClassified?0:sum(rows.filter(c=>!explicit.includes(c))),total:{current:sum(rows),target:r.minimumCredits},groups,requiredRows:required,electiveRows:elective,status:r.status,coverageComplete:false,variantId:r.variantId};
 }
 function checks(p,rows,activeRows){
  const r=p.autoRule;if(!r)return [];
  const prog=progress(p,rows),out=[],prefix=`program:${p.id}:`,source=DATA.sources[r.sourceId];
  function add(id,label,status,detail,extra={}){out.push({id:prefix+id,label:`${p.name} ${label}`,status,detail,...(source?{source:{url:source.url}}:{}),...extra});}
  function minimum(id,label,current,target,unit='credits'){add(id,label,current>=target?'met':'deficit',`${current} / ${target}${unit==='courses'?'과목':'학점'}`,{current,target,unit,missingCredits:Math.max(0,target-current)});}
  if(r.status==='notOffered'||r.eligibleForApproval===false){add('availability','이수 가능 여부','unknown',r.message);return out;}
  if(Number.isFinite(r.minimumCredits))minimum('credits',r.minimumIsSchoolFloor?'학교 공통 최소학점':'이수학점',sum(rows),r.minimumCredits);
  for(const [key,label] of [['required','전공필수 학점'],['elective','전공선택 학점']])if(Number.isFinite(prog[key].target))minimum(key+'Credits',label,prog[key].current,prog[key].target);
  if(r.status==='needsStandardYear'||r.status==='needsApproval'||r.status==='unsupportedYear'||r.status==='historical'||r.status==='ambiguous')add('applicability','적용 기준','unknown',r.message);
  for(const g of prog.groups){
   const spec=r.groups.find(x=>x.id===g.id),choice=spec&&(spec.minimumCount||spec.minimumCredits);
   const extra=choice?{courseChoices:{requirement:`${g.chosen.length} / ${spec.minimumCount||1}과목${spec.minimumCredits?` · ${sum(g.chosen)} / ${spec.minimumCredits}학점`:''}`,courses:spec.courses.filter(s=>!g.chosen.some(c=>matches(c,s))).map(s=>s.name)}}:{};
   add('group:'+g.id,g.label,g.missing.length?'deficit':g.creditChanges.length?'unknown':'met',g.missing.length?'미이수: '+g.missing.join(', '):g.creditChanges.length?'학점 변경 인정 여부를 확인해 주세요: '+g.creditChanges.join(', '):'지정과목을 이수했어요.',extra);
  }
  if(Number.isFinite(r.minimumOwnElectiveCourses))minimum('ownElectiveCount','자체 개설 전공선택 과목',prog.electiveRows.filter(c=>c.provider===p.id).length,r.minimumOwnElectiveCourses,'courses');
  if(Number.isFinite(r.minimumOwnElectiveCredits))minimum('ownElectiveCredits','자체 개설 전공선택 학점',sum(prog.electiveRows.filter(c=>c.provider===p.id)),r.minimumOwnElectiveCredits);
  if(Number.isFinite(r.minimumEnglishCourses)){
   const yes=rows.filter(c=>c.englishTaught===true).length,unknown=rows.filter(c=>c.englishTaught!==true&&c.englishTaught!==false).length;
   add('english','영어진행 전공과목',yes>=r.minimumEnglishCourses?'met':yes+unknown>=r.minimumEnglishCourses?'unknown':'deficit',`${yes} / ${r.minimumEnglishCourses}과목${unknown?' · 강의 언어 미입력 '+unknown+'과목':''}`,{current:yes,target:r.minimumEnglishCourses,unit:'courses'});
  }
  for(const forbidden of r.forbiddenCourses||[])if(rows.some(c=>matches(c,forbidden)))add('forbidden:'+norm(forbidden.name),'인정 제외 과목','deficit',`${forbidden.name}은 이 기준의 전공과목으로 인정되지 않아요.`);
  for(const milestone of r.milestones||[]){const done=p.milestoneRuleKey===r.variantId&&p.completedMilestones?.[milestone.id]===true;add('milestone:'+milestone.id,milestone.label,done?'met':'unknown',done?'완료로 기록했어요.':'완료했다면 나의 정보에서 기록해 주세요.');}
  const reviewItems=reviewDetails(p);
  add('rules','세부요건 확인','unknown',reviewItems.join('\n'),{reviewItems});
  return out;
 }
 function reviewDetails(p){
  const r=p.autoRule||{},out=[];
  if(!r.minimumCreditsVerified||r.minimumIsSchoolFloor)out.push('학과별 총 이수학점을 아직 확인하지 못했어요. 현재는 학교 공통 최소학점을 표시해요.');
  if(!r.groups?.length)out.push('해당 학번·이수 유형의 전공필수 과목 목록을 아직 확인하지 못했어요.');
  if(!Number.isFinite(r.minimumRequiredCredits))out.push('전공필수 최소 이수학점이 확인되지 않았어요.');
  if(!Number.isFinite(r.minimumElectiveCredits))out.push('전공선택 최소 이수학점이 확인되지 않았어요.');
  for(const note of r.notes||[])if(/확인|미확정|미확인/.test(note))out.push(note);
  if(['needsStandardYear','needsApproval','unsupportedYear','historical','ambiguous'].includes(r.status)&&r.message)out.push(r.message);
  out.push(r.milestones?.length?'현재 표시된 졸업 절차 외에 추가 조건이나 예외·경과조치가 있는지 전체 대조를 마치지 못했어요.':'졸업논문·시험 등 별도 졸업 절차가 적용되는지 아직 확인하지 못했어요. 이 절차가 반드시 필요하다는 뜻은 아니에요.');
  return [...new Set(out)];
 }
 return {data:DATA,norm,lookup,standards,resolve,hydrate,matches,progress,checks,departmentOwners,linkCourse,reviewDetails};
});
