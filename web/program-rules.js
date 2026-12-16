/* Deterministic multi-major applicability and course checks. No storage/network. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./program-rules-data.js'));
 else root.ProgramRules=factory(root.SNUProgramRulesData);
})(globalThis,function(DATA){
 'use strict';
 const norm=s=>String(s??'').normalize('NFKC').replace(/[\s·ㆍ‧⋅:：()（）,._\-]/g,'').toLowerCase();
 const sum=rows=>Math.round(rows.reduce((n,c)=>n+c.credits,0)*100)/100;
 const regular=t=>/^\d{4}-[12]$/.test(String(t));
 const termOrder=t=>{const m=/^(20\d{2})-(1|summer|2|winter)$/.exec(String(t));return m?Number(m[1])*4+({'1':0,summer:1,'2':2,winter:3})[m[2]]:null;};
 const same=(a,b)=>norm(a)===norm(b);
 const validSource=id=>!!DATA.sources[id];
 const gradePoints={'A+':4.3,A0:4,'A-':3.7,'B+':3.3,B0:3,'B-':2.7,'C+':2.3,C0:2,'C-':1.7,'D+':1.3,D0:1,'D-':.7,F:0};
 const foreignLecture=c=>c.englishTaught===true||['영어','독일어','프랑스어','스페인어','중국어','일본어','러시아어','이탈리아어','포르투갈어','몽골어','아랍어'].includes(c.lectureLanguage);
 const itemById=new Map(DATA.items.map(item=>[item.id,item]));
 const careerTerms=new Set(DATA.catalogAcademicCareers?.terms||[]),bachelorCodes=new Set(DATA.catalogAcademicCareers?.undergraduateCodes||[]),graduateCodes=new Set(DATA.catalogAcademicCareers?.graduateCodes||[]);
 function undergraduateOffering(o,term){
  if(typeof o.academicCareer==='string'&&o.academicCareer)return o.academicCareer==='학사';
  if(!careerTerms.has(term))return false;
  return bachelorCodes.has(o.code)&&!graduateCodes.has(o.code);
 }
 const departmentMajors=new Map();
 for(const item of DATA.items){const key=norm(item.department);if(!departmentMajors.has(key))departmentMajors.set(key,new Set());departmentMajors.get(key).add(norm(item.major));}
 const equivalentCourses=new Map();
 for(const item of DATA.items)for(const variant of item.variants||[]){
  if(!validSource(variant.sourceId))continue;
  for(const set of variant.equivalenceSets||[]){
   const group='reviewed-equivalence:'+set.map(s=>norm(s.code)).sort().join('|');
   for(const spec of set)for(const name of [spec.name,...(spec.aliases||[])]){
    const key=norm(spec.code)+'|'+norm(name),previous=equivalentCourses.get(key);
    equivalentCourses.set(key,previous===undefined||previous===group?group:null);
   }
  }
 }
 function equivalenceKey(c){return c.code&&c.name?equivalentCourses.get(norm(c.code)+'|'+norm(c.name))||null:null;}
 function suConversionStatus(p,c){
  const r={...DATA.commonPolicies,...p?.autoRule};
  if(!r?.suConversionProhibited)return false;
  if(!r.suConversionProhibitedFrom)return true;
  const taken=termOrder(c.term),first=termOrder(r.suConversionProhibitedFrom);
  return taken===null||first===null?null:taken>=first;
 }
 function exactCourse(c,s){return s.code&&same(s.code,c.code)&&[s.name,...(s.aliases||[])].some(name=>same(name,c.name));}
 function recognizesCourse(p,c){return (p.autoRule?.recognitionCourses||[]).some(s=>exactCourse(c,s));}
 function isExternalCourse(p,c){return (p?.autoRule?.externalCourseIdentities||[]).some(s=>exactCourse(c,s));}
 function departmentOwners(department,programs){
  const name=norm(department);if(!name)return [];
  const exact=programs.filter(p=>[p.major,p.name].some(value=>value&&norm(value)===name));
  if(exact.length)return exact;
  // A shared school is not proof of a specific sub-major, even when only one is selected.
  if(departmentMajors.get(name)?.size>1)return [];
  return programs.filter(p=>{const item=lookup(p);return [p.department,item?.mismatch?null:item?.department,item?.mismatch?null:item?.major].some(value=>value&&norm(value)===name);});
 }
 function recognitionGroup(p,c,{forLimit=false}={}){
  const rule=p.autoRule,identity=c.catalogIdentity;
  if(!rule||!identity||!c.code||!same(identity.code,c.code)||!same(identity.name,c.name)||!same(identity.department,c.offeringDepartment))return null;
  const options=Array.isArray(c.offerings)?c.offerings:[],selected=options.find(o=>o.id===c.offeringId),candidates=selected?[selected]:options;
  // The raw catalog classification distinguishes undergraduate major courses
  // from graduate courses that normalize to the same transcript category.
  if(!candidates.length||!candidates.every(o=>same(o.code,c.code)&&same(o.name,c.name)&&same(o.department,identity.department)&&(forLimit||['전필','전선','전공필수','전공선택'].includes(o.category)&&undergraduateOffering(o,c.term))))return null;
  if((rule.recognizedDepartments||[]).some(d=>same(d,identity.department)))return 'department';
  const colleges=candidates.map(o=>o.college);
  if(colleges.every(value=>value&&same(value,colleges[0]))&&(rule.recognizedColleges||[]).some(value=>same(value,colleges[0])))return 'college';
  if(rule.recognizeAllUndergraduateMajors===true)return 'other-major';
  return null;
 }
 function ownsCourse(p,c){
  if(isExternalCourse(p,c))return false;
  const identity=c.catalogIdentity,department=c.offeringDepartment;
  if(!identity||!c.code||!department||!same(identity.code,c.code)||!same(identity.name,c.name)||!same(identity.department,department)||!same(p.department||lookup(p)?.department,department))return false;
  const specs=[...(p.autoRule?.groups||[]).filter(g=>!g.crossDepartment).flatMap(g=>g.courses),...(p.autoRule?.ownCourseIdentities||[])];
  return specs.some(s=>exactCourse(c,s));
 }
 function linkCourse(course,programs=[]){
  if(!course||typeof course!=='object')return course;
  const options=Array.isArray(course.offerings)?course.offerings:[],selected=options.find(o=>o.id===course.offeringId);
  const sources=selected?[selected.department]:options.length?options.map(o=>o.department):[course.offeringDepartment];
  const departments=[...new Set(sources.filter(d=>typeof d==='string'&&d.trim()))];
  const department=departments.length===1&&sources.every(d=>typeof d==='string'&&d.trim())?departments[0]:'';
  let owners=departmentOwners(department,programs).filter(p=>!isExternalCourse(p,course));
  // A verified catalog identity and an explicitly coded required course can
  // resolve a common school; an uncoded title or school label alone cannot.
  const identityProof=course.catalogIdentity;
  if(!owners.length&&department&&identityProof&&same(identityProof.code,course.code)&&same(identityProof.name,course.name)&&same(identityProof.department,department)){
   const explicit=programs.filter(p=>ownsCourse(p,{...course,offeringDepartment:department}));
   const manualChoice=course.assignmentMode==='manual'?explicit.filter(p=>course.assignments?.includes(p.id)):[];
   if(manualChoice.length===1)owners=manualChoice;
   else if(explicit.length===1)owners=explicit;
  }
  const exactCatalog=department&&identityProof&&same(identityProof.code,course.code)&&same(identityProof.name,course.name)&&same(identityProof.department,department);
  const crossCandidates=exactCatalog&&owners.length===0?programs.filter(p=>!isExternalCourse(p,course)&&(recognizesCourse(p,course)||recognitionGroup(p,{...course,offeringDepartment:department})||[...(p.autoRule?.groups||[]),...(p.autoRule?.requirementGroups||[])].some(g=>g.crossDepartment&&g.courses.some(s=>exactCourse(course,s))))):[];
  const crossOwner=owners.length===0&&crossCandidates.length===1?crossCandidates[0]:null;
  let provider=course.provider;
  if(department)provider=norm(department)===norm('지구과학교육과')?'earth':owners.length===1?owners[0].id:'other';
  else if(options.length)provider='unknown';
  const next={...course,preMajorProgramId:null,preMajorCourseType:null,suConversionReviewProgramId:null,...(department||options.length?{offeringDepartment:department,provider}:{})};
  const manual=course.assignmentMode==='manual';
  const ownerProgram=owners.length===1?owners[0]:crossOwner,identity=course.catalogIdentity;
  const termIndex=termOrder;
  const taken=termIndex(course.term),approved=termIndex(ownerProgram?.approvalTerm);
  const exact=identity&&course.code&&same(course.code,identity.code)&&same(course.name,identity.name)&&same(department,identity.department);
  const catalogType=identity?.category;
  const preMajorCandidate=!course.preMajorRecognitionDisabled&&!['전공','교직'].includes(course.category)&&ownerProgram?.approved===true&&(!manual||course.assignments?.includes(ownerProgram.id))&&taken!==null&&approved!==null&&taken<approved&&exact&&['전공필수','전공선택'].includes(catalogType);
  const suRestricted=ownerProgram&&suConversionStatus(ownerProgram,course)!==false&&course.grade==='S'&&course.gradingMethod!=='native-su'&&course.category==='일반선택'&&(preMajorCandidate||manual&&course.assignments?.includes(ownerProgram.id));
  const suReview=suRestricted&&course.gradingMethod!=='converted-su';
  if(suReview)next.suConversionReviewProgramId=ownerProgram.id;
  const preMajor=preMajorCandidate&&!suRestricted;
  if(preMajor){
   const rule=ownerProgram.autoRule,required=rule?.groups?.some(g=>!g.elective&&g.courses.some(spec=>matches(course,spec)));
   next.preMajorProgramId=ownerProgram.id;next.preMajorCourseType=required?'전공필수':rule?.groups?.length&&rule.requiredClassificationComplete!==false?'전공선택':catalogType;
  }
  if(manual)return next;
  if(course.category!=='전공'&&!preMajor)return course.assignmentMode==='automatic'?{...next,assignments:[]}:next;
  const ids=Array.isArray(course.assignments)?course.assignments:[];
  const owner=provider==='earth'?'home':owners.length===1?owners[0].id:crossOwner?.id||(!department&&!options.length&&!['other','unknown'].includes(provider)&&programs.some(p=>p.id===provider)?provider:null);
  const staleHome=ids.length===1&&ids[0]==='home'&&owner&&owner!=='home'&&!(course.majorApproval?.status==='confirmed'&&course.majorApproval?.evidence);
  if(course.assignmentMode==='automatic'||!ids.length||staleHome){
   next.assignments=owner?[owner]:!programs.length&&['전공필수','전공선택'].includes(course.courseType)?['home']:[];next.assignmentMode='automatic';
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
 function conditions(c,year,term,standard,choice=''){return (c.entryMin===undefined||year>=c.entryMin)&&(c.entryMax===undefined||year<=c.entryMax)&&(!c.approvalFrom||term>=c.approvalFrom)&&(!c.approvalBefore||term<c.approvalBefore)&&(!c.standardYears||c.standardYears.includes(standard))&&(c.regulationChoice===undefined||c.regulationChoice===choice);}
 function resolve(p,profile={}){
  if(same(p.major||p.name,'지구과학교육과'))return {automatic:true,status:'excludedHome',eligibleForApproval:false,coverageComplete:false,message:'주전공과 같은 전공은 다전공으로 추가할 수 없어요.'};
  const item=lookup(p);
  if(!item)return {automatic:false,status:'manual',coverageComplete:false};
  const base={automatic:true,itemId:item.id,version:DATA.version,coverageComplete:false,groups:[],minimumGpa:2,minimumCredits:null,minimumRequiredCredits:null,minimumElectiveCredits:null,minimumCreditsVerified:false,milestones:[],notes:[],...DATA.commonPolicies,...item.policies};
  base.notes=[...(base.notes||[])];
  if(item.mismatch)return {...base,status:'identityMismatch',eligibleForApproval:false,message:'전공을 다시 선택해 주세요.'};
  const year=Number(profile.year),approval=p.approvalTerm;
  if(!DATA.supportedEntryYears.includes(year))return {...base,status:'unsupportedYear',message:'이 학번에 적용되는 요건은 아직 확인 중이에요.'};
  const expected=item.college==='연합전공'?'combined':item.college==='연계전공'?'linked':null;
  if(expected?p.type!==expected:!['double','minor'].includes(p.type))return {...base,status:'invalidType',eligibleForApproval:false,message:'전공과 이수 유형을 함께 확인해 주세요.'};
  const rows=item.baselineRows||[];
  if(rows.some(r=>r.providedInSnapshot===false))return {...base,status:'notOffered',eligibleForApproval:false,message:'확인한 기준에서는 이 전공의 복수·부전공을 제공하지 않아요. 개별 승인 여부는 학과에 확인해 주세요.'};
  if(!regular(approval)||Number(approval.slice(0,4))<year)return {...base,status:'needsApproval',message:'선발 학기를 선택하면 적용 요건을 확인할 수 있어요.'};
  if(item.closedToNewApprovalsFrom&&approval>=item.closedToNewApprovalsFrom)return {...base,status:'notOffered',eligibleForApproval:false,message:'이 시기부터는 기존 연계전공으로 새로 진입할 수 없어요. 연합전공과 실제 전환 승인 학기를 선택해 주세요.'};
  const resolved={...base,status:'partial',name:item.name,standardYears:standards(p,profile),requiresStandardYear:item.requiresStandardYear};
  resolved.regulationOptions=item.variants.filter(v=>v.types.includes(p.type)&&v.conditions.regulationChoice&&conditions(v.conditions,year,approval,Number(p.curriculumYear),v.conditions.regulationChoice)).map(v=>({value:v.conditions.regulationChoice,label:v.choiceLabel||v.conditions.regulationChoice}));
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
  const variants=item.variants.filter(v=>v.types.includes(p.type)&&validSource(v.sourceId)&&conditions(v.conditions,adopt?2021:year,adopt&&approval<'2021-1'?'2021-1':approval,Number(p.curriculumYear),p.regulationChoice||''));
  if(variants.length===1){const notes=[...resolved.notes,...(variants[0].notes||[])];Object.assign(resolved,variants[0]);resolved.notes=[...new Set(notes)];resolved.automatic=true;resolved.status='resolved';resolved.minimumCreditsVerified=true;resolved.variantId=variants[0].id;resolved.coverageComplete=false;}
  else if(variants.length>1){resolved.status='ambiguous';resolved.message='적용 조건이 겹쳐 학과 확인이 필요해요.';}
  else resolved.message='학점 기준을 반영했어요. 세부요건은 확인된 항목부터 추가하고 있어요.';
  if(item.historical&&!resolved.variantId){resolved.status='historical';resolved.message='과거 전공의 선발 당시 규정과 경과조치를 확인해 주세요.';}
  return resolved;
 }
 function hydrate(p,profile){const resolution=resolve(p,profile);return resolution.automatic?{...p,autoRule:resolution}:p;}
 function matches(row,spec){
  if(spec.code&&row.code&&norm(spec.code)!==norm(row.code))return false;
  return [spec.name,...(spec.aliases||[])].some(n=>same(n,row.name));
 }
 function chooseGroup(group,rows,used){
  const available=rows.filter(r=>!used.has(r.id)&&(!Number.isFinite(group.minimumGpa)||Number.isFinite(gradePoints[r.grade])&&gradePoints[r.grade]>=group.minimumGpa));
  const accepts=(row,spec)=>matches(row,spec)&&(!Array.isArray(spec.allowedGrades)||spec.allowedGrades.includes(row.grade));
  function bundle(specs){
   const chosen=[],missing=[];
   for(const spec of specs){const row=available.find(r=>!chosen.some(c=>c.id===r.id)&&accepts(r,spec));if(row)chosen.push(row);else missing.push(spec.name);}
   return {chosen,missing,creditChanges:chosen.filter(r=>specs.some(s=>matches(r,s)&&Number.isFinite(s.credits)&&s.credits!==r.credits)).map(r=>r.name)};
  }
  let result;
  if(group.minimumCount||group.minimumCredits){
   const found=available.filter(r=>group.courses.some(s=>accepts(r,s)));
   // One record of each canonical subject; an input alias cannot count twice.
   const countAs=r=>group.courses.find(s=>matches(r,s))?.countAs;
   const unique=found.filter((r,i)=>!found.slice(0,i).some(a=>group.courses.some(s=>matches(a,s)&&matches(r,s))||countAs(r)&&countAs(r)===countAs(a)));
   const count=group.minimumCount||1,target=group.minimumCredits||0;
   const chosen=[];
   for(const row of unique){if(chosen.length>=count&&sum(chosen)>=target)break;chosen.push(row);}
   result={chosen,missing:chosen.length>=count&&sum(chosen)>=target?[]:[`${group.courses.map(c=>c.name).join(' / ')} 중 ${count}과목${target?`·${target}학점 이상`:''}`],creditChanges:chosen.filter(r=>group.courses.some(s=>matches(r,s)&&Number.isFinite(s.credits)&&s.credits!==r.credits)).map(r=>r.name)};
  }else{
   const bundles=[bundle(group.courses),...(group.alternativeBundles||[]).map(bundle)];
   bundles.sort((a,b)=>a.missing.length-b.missing.length||a.creditChanges.length-b.creditChanges.length||a.chosen.length-b.chosen.length);result=bundles[0];
  }
  for(const row of result.chosen)used.add(row.id);
  return {...result,id:group.id,label:group.label||({'required':'필수과목','core':'필수과목','math-statistics':'수리통계 과목','analysis':'해석개론','linear':'선형대수학','thesis-course':'논문교과목','engineering-intro':'공대 공통과목','seminar':'졸업 세미나','third-year-choice':'3학년 지정과목'}[group.id])||(group.id.startsWith('area-')?`전공필수 ${group.id.slice(5)}영역`:'지정과목')};
 }
 function distributionCount(fields,rows){
  const assigned=new Map();
  function place(field,seen){
   for(const course of rows){
    if(seen.has(course.id)||!fields[field].courses.some(spec=>matches(course,spec)))continue;
    seen.add(course.id);
    if(!assigned.has(course.id)||place(assigned.get(course.id),seen)){assigned.set(course.id,field);return true;}
   }
   return false;
  }
  return fields.reduce((n,_,i)=>n+Number(place(i,new Set())),0);
 }
 function remainingChoices(specs,chosen){
  const equivalents=new Set(specs.filter(s=>s.countAs&&chosen.some(c=>matches(c,s))).map(s=>s.countAs));
  return specs.filter(s=>!(s.countAs&&equivalents.has(s.countAs))&&!chosen.some(c=>matches(c,s))).map(s=>s.name);
 }
 function progressGroups(rule,rows){
  function classify(force){
   const used=new Set();
   return (rule.groups||[]).map(g=>({...chooseGroup(g,force?.group===g.id?rows.filter(c=>force.ids.has(c.id)):rows,g.allowReuse?new Set():used),elective:g.elective===true}));
  }
  let best=classify(),choice=(rule.groups||[]).find(g=>g.optimizeForElectives);
  if(!choice)return best;
  function penalty(groups){
   const required=new Set(groups.filter(g=>!g.elective).flatMap(g=>g.chosen.map(c=>c.id))),elective=rows.filter(c=>!required.has(c.id));
   let unmet=0,deficit=0;
   for(const group of rule.requirementGroups||[]){
    if(group.scope!=='elective')continue;
    const result=chooseGroup(group,elective,new Set());
    unmet+=Number(Boolean(result.missing.length||result.creditChanges.length));
    deficit+=Math.max(0,(group.minimumCount||0)-result.chosen.length)+Math.max(0,(group.minimumCredits||0)-sum(result.chosen))/3;
   }
   for(const requirement of rule.distributionRequirements||[]){
    if(requirement.scope!=='elective')continue;
    const missing=Math.max(0,requirement.minimumGroups-distributionCount(requirement.groups,elective));
    unmet+=Number(missing>0);deficit+=missing;
   }
   return [unmet,deficit];
  }
  let score=penalty(best);if(score[0]===0)return best;
  const candidates=[],seen=new Set();
  for(const row of rows){
   const spec=choice.courses.find(s=>matches(row,s));if(!spec)continue;
   const key=spec.countAs||norm(spec.code||spec.name);if(seen.has(key))continue;
   seen.add(key);candidates.push(row);
  }
  // The reviewed biology rule has six core subjects and chooses four (15
  // combinations). Keep the general helper bounded for malformed future data.
  const count=choice.minimumCount;
  if(!Number.isInteger(count)||count<1||count>6||candidates.length<count||candidates.length>10)return best;
  let attempts=0;
  function search(start,chosen){
   if(score[0]===0||attempts>=256)return;
   if(chosen.length===count){
    attempts++;const groups=classify({group:choice.id,ids:new Set(chosen.map(c=>c.id))}),next=penalty(groups);
    if(next[0]<score[0]||next[0]===score[0]&&next[1]<score[1]){best=groups;score=next;}return;
   }
   for(let i=start;i<=candidates.length-(count-chosen.length);i++)search(i+1,[...chosen,candidates[i]]);
  }
  search(0,[]);return best;
 }
 function progress(p,rows,useSemesterTypes=false){
  const r=p.autoRule||{},groups=progressGroups(r,rows);
  const requiredIds=new Set(groups.filter(g=>!g.elective).flatMap(g=>g.chosen.map(c=>c.id)));
  const ruleClassified=r.requiredClassificationComplete!==false&&(groups.length>0||r.noRequiredCoursesConfirmed===true),explicit=rows.filter(c=>['전공필수','전공선택'].includes(c.courseType)),classified=ruleClassified||rows.length>0&&explicit.length===rows.length;
  // Keep catalog group checks independent of the student's credit buckets.
  const bucket=c=>{
   if(!ruleClassified||(useSemesterTypes&&['전공필수','전공선택'].includes(c.courseType)))return c.courseType;
   return requiredIds.has(c.id)?'전공필수':'전공선택';
  };
  const required=rows.filter(c=>bucket(c)==='전공필수'),elective=rows.filter(c=>bucket(c)==='전공선택');
  const finished=ruleClassified&&groups.every(g=>!g.missing.length&&!g.creditChanges.length);
  const ruleCredits=sum(rows.filter(c=>requiredIds.has(c.id)));
  const requiredTarget=Number.isFinite(r.minimumRequiredCredits)?r.minimumRequiredCredits:finished?ruleCredits:null;
  const electiveTarget=Number.isFinite(r.minimumElectiveCredits)?r.minimumElectiveCredits:Number.isFinite(r.minimumCredits)&&Number.isFinite(requiredTarget)?Math.max(0,r.minimumCredits-(finished?ruleCredits:requiredTarget)):null;
  return {id:p.id,name:p.name,required:{current:ruleClassified||explicit.length?sum(required):null,target:requiredTarget},elective:{current:ruleClassified||explicit.length?sum(elective):null,target:electiveTarget},classified,unclassifiedCredits:ruleClassified?0:sum(rows.filter(c=>!explicit.includes(c))),total:{current:sum(rows),target:r.minimumCredits},groups,requiredRows:required,electiveRows:elective,status:r.status,coverageComplete:false,variantId:r.variantId};
 }
 function checks(p,rows,activeRows,context={}){
  const r=p.autoRule;if(!r)return [];
  const prog=progress(p,rows,context.useSemesterTypes),out=[],prefix=`program:${p.id}:`,source=DATA.sources[r.sourceId];
  function add(id,label,status,detail,extra={}){out.push({id:prefix+id,label:`${p.name} ${label}`,status,detail,...(source?{source:{url:source.retrieval?.officialReferenceURL||source.url}}:{}),...extra});}
  function minimum(id,label,current,target,unit='credits'){add(id,label,current>=target?'met':'deficit',`${current} / ${target}${unit==='courses'?'과목':'학점'}`,{current,target,unit,missingCredits:Math.max(0,target-current)});}
  if(r.status==='notOffered'||r.eligibleForApproval===false){add('availability','이수 가능 여부','unknown',r.message);return out;}
  if(Number.isFinite(r.minimumCredits))minimum('credits',r.minimumIsSchoolFloor?'학교 공통 최소학점':'이수학점',sum(rows),r.minimumCredits);
  if(Number.isFinite(r.minimumCourseCount))minimum('courseCount','이수 과목 수',rows.length,r.minimumCourseCount,'courses');
  if(Number.isFinite(r.maximumPreApprovalCredits)){
   const before=rows.filter(c=>termOrder(c.term)!==null&&termOrder(c.term)<termOrder(p.approvalTerm));
   add('preApprovalCredits','선발 전 이수 인정 한도',sum(before)<=r.maximumPreApprovalCredits?'met':'deficit',`${sum(before)} / ${r.maximumPreApprovalCredits}`,{current:sum(before),target:r.maximumPreApprovalCredits});
   if(rows.some(c=>termOrder(c.term)===null))add('preApprovalTerm','선발 전 이수 학기','unknown','학기가 없는 이수분의 선발 전 인정 범위를 확인해 주세요.');
  }
  for(const [key,label] of [['required','전공필수 학점'],['elective','전공선택 학점']])if(Number.isFinite(prog[key].target))minimum(key+'Credits',label,prog[key].current,prog[key].target);
  if(Number.isFinite(r.minimumRequiredCourseCount))minimum('requiredCourseCount','전공필수 과목 수',prog.requiredRows.length,r.minimumRequiredCourseCount,'courses');
  if(Number.isFinite(r.minimumElectiveCourseCount))minimum('electiveCourseCount','전공선택 과목 수',prog.electiveRows.length,r.minimumElectiveCourseCount,'courses');
  if(r.status==='needsStandardYear'||r.status==='needsApproval'||r.status==='unsupportedYear'||r.status==='historical'||r.status==='ambiguous')add('applicability','적용 기준','unknown',r.message);
  for(const g of prog.groups){
   const spec=r.groups.find(x=>x.id===g.id),choice=spec&&(spec.minimumCount||spec.minimumCredits);
   const extra=choice?{courseChoices:{requirement:`${g.chosen.length} / ${spec.minimumCount||1}과목${spec.minimumCredits?` · ${sum(g.chosen)} / ${spec.minimumCredits}학점`:''}`,courses:remainingChoices(spec.courses,g.chosen)}}:{};
   add('group:'+g.id,g.label,g.missing.length?'deficit':g.creditChanges.length?'unknown':'met',g.missing.length?'미이수: '+g.missing.join(', '):g.creditChanges.length?'학점 변경 인정 여부를 확인해 주세요: '+g.creditChanges.join(', '):'지정과목을 이수했어요.',extra);
  }
  const own=c=>!isExternalCourse(p,c)&&(c.provider===p.id||ownsCourse(p,c));
  if(Number.isFinite(r.minimumOwnElectiveCourses))minimum('ownElectiveCount','자체 개설 전공선택 과목',prog.electiveRows.filter(own).length,r.minimumOwnElectiveCourses,'courses');
  if(Number.isFinite(r.minimumOwnElectiveCredits))minimum('ownElectiveCredits','자체 개설 전공선택 학점',sum(prog.electiveRows.filter(own)),r.minimumOwnElectiveCredits);
  if(Number.isFinite(r.minimumOwnCredits))minimum('ownCredits','자체 개설 전공학점',sum(rows.filter(own)),r.minimumOwnCredits);
  const externalLimit=Number.isFinite(r.maximumExternalCredits)?r.maximumExternalCredits:r.conditionalExternalCreditLimit&&Number(p.curriculumYear)>=r.conditionalExternalCreditLimit.curriculumYearFrom?r.conditionalExternalCreditLimit.credits:null;
  if(Number.isFinite(externalLimit)){
   const external=rows.filter(c=>!own(c)&&!(r.externalLimitExemptCodes||[]).includes(c.code));
   add('externalLimit','타 학과 인정 한도',sum(external)<=externalLimit?'met':'deficit',`${sum(external)} / ${externalLimit}`,{current:sum(external),target:externalLimit});
  }
  if(Number.isFinite(r.maximumOtherCollegeCredits)){
   const external=rows.filter(c=>recognitionGroup(p,c,{forLimit:true})==='college'),credits=sum(external);
   add('otherCollegeLimit','기타 자연대·공대 인정 한도',credits<=r.maximumOtherCollegeCredits?'met':'deficit',`${credits} / ${r.maximumOtherCollegeCredits}`,{current:credits,target:r.maximumOtherCollegeCredits});
  }
  if(Number.isFinite(r.maximumExternalAndSharedCredits)){
   const allocations=context.allocations;
   if(!(allocations instanceof Map))add('externalAndSharedLimit','타 학과·중복 인정 합산 한도','unknown','실제 중복 배분을 확인해 주세요.');
   else{
    const combined=rows.filter(c=>!own(c)||(allocations.get(c.id)?.size||0)>1),credits=sum(combined);
    add('externalAndSharedLimit','타 학과·중복 인정 합산 한도',credits<=r.maximumExternalAndSharedCredits?'met':'deficit',`${credits} / ${r.maximumExternalAndSharedCredits}`,{current:credits,target:r.maximumExternalAndSharedCredits});
   }
  }
  const all=Array.isArray(context.allPassed)?context.allPassed:rows;
  for(const group of r.supplementalGroups||[]){
   const result=chooseGroup(group,all,new Set());
   add('supplement:'+group.id,group.label||'별도 이수과목',result.missing.length?'deficit':'met',result.missing.length?'미이수: '+result.missing.join(', '):'이수',{missingCourses:result.missing});
  }
  const requirementUsed=new Set();
  for(const group of r.requirementGroups||[]){
   const result=chooseGroup(group,group.scope==='elective'?prog.electiveRows:rows,group.allowReuse?new Set():requirementUsed);
   const used=group.scope==='elective'?[...result.chosen,...prog.requiredRows]:result.chosen;
   const extra=group.minimumCount||group.minimumCredits?{courseChoices:{requirement:`${result.chosen.length} / ${group.minimumCount||1}과목${group.minimumCredits?` · ${sum(result.chosen)} / ${group.minimumCredits}학점`:''}`,courses:remainingChoices(group.courses,used)}}:{};
   add('requirement:'+group.id,group.label||'영역별 이수과목',result.missing.length?'deficit':result.creditChanges.length?'unknown':'met',result.missing.length?'미이수: '+result.missing.join(', '):result.creditChanges.length?'과목별 학점 변경 인정 여부를 확인해 주세요.':'이수',extra);
  }
  for(const requirement of r.distributionRequirements||[]){
   const eligible=requirement.scope==='elective'?prog.electiveRows:rows,fields=requirement.groups||[];
   const count=distributionCount(fields,eligible),target=requirement.minimumGroups;
   add('distribution:'+requirement.id,requirement.label||'과목군 이수',count>=target?'met':'deficit',`${count} / ${target}개 과목군`,{current:count,target,unit:'groups',
    reviewItems:count<target?[fields.map(g=>g.label).join(' · ')+` 중 ${target}개 과목군에서 각각 1과목 이상 이수`]:[]});
  }
  if(Number.isFinite(r.minimumForeignLanguageCourses)){
   const eligible=all.filter(c=>!r.foreignLanguageExcludeExchange||c.studyAbroad!==true);
   const count=eligible.filter(foreignLecture).length;
   add('foreignLanguage','외국어진행 교과목',count>=r.minimumForeignLanguageCourses?'met':'unknown',`${count} / ${r.minimumForeignLanguageCourses}과목. 교양·전공 구분 없이 강의 언어를 확인합니다.`,{current:count,target:r.minimumForeignLanguageCourses,unit:'courses'});
  }
  if(Number.isFinite(r.minimumEnglishCourses)){
   const yes=rows.filter(c=>c.englishTaught===true).length,unknown=rows.filter(c=>c.englishTaught!==true&&c.englishTaught!==false).length;
   add('english','영어진행 전공과목',yes>=r.minimumEnglishCourses?'met':yes+unknown>=r.minimumEnglishCourses?'unknown':'deficit',`${yes} / ${r.minimumEnglishCourses}과목${unknown?' · 강의 언어 미입력 '+unknown+'과목':''}`,{current:yes,target:r.minimumEnglishCourses,unit:'courses'});
  }
  for(const forbidden of r.forbiddenCourses||[])if(rows.some(c=>matches(c,forbidden)))add('forbidden:'+norm(forbidden.name),'인정 제외 과목','deficit',`${forbidden.name}은 이 기준의 전공과목으로 인정되지 않아요.`);
  for(const milestone of r.milestones||[]){
   const secondForeign=all.filter(c=>c.category==='교양'&&c.generalArea==='외국어'&&!/(영어|한국어)/.test(c.name)&&Number.isFinite(gradePoints[c.grade])&&gradePoints[c.grade]>=1.7);
   const ownForeign=rows.filter(c=>own(c)&&foreignLecture(c));
   const alternative=milestone.courseAlternative?chooseGroup(milestone.courseAlternative,milestone.courseAlternative.scope==='program'?rows:all,new Set()):null;
   const automatic=Boolean(milestone.id==='second-language'&&Number.isFinite(r.minimumSecondForeignCourses)&&secondForeign.length>=r.minimumSecondForeignCourses&&sum(secondForeign)>=(r.minimumSecondForeignCredits||0)
    ||Number.isFinite(milestone.minimumOwnForeignCourses)&&ownForeign.length>=milestone.minimumOwnForeignCourses&&sum(ownForeign)>=(milestone.minimumOwnForeignCredits||0)
    ||alternative&&!alternative.missing.length&&!alternative.creditChanges.length);
   const done=automatic||p.milestoneRuleKey===r.variantId&&p.completedMilestones?.[milestone.id]===true;add('milestone:'+milestone.id,milestone.label,done?'met':'unknown',automatic?'이수 과목과 성적으로 확인했어요.':done?'완료로 기록했어요.':'완료했다면 나의 정보에서 기록해 주세요.');
  }
  const reviewItems=reviewDetails(p);
  add('rules','세부요건 확인','unknown',reviewItems.join('\n'),{reviewItems});
  return out;
 }
 function reviewDetails(p){
  const r=p.autoRule||{},out=[];
  if(!r.minimumCreditsVerified||r.minimumIsSchoolFloor)out.push('학과별 총 이수학점을 아직 확인하지 못했어요. 현재는 학교 공통 최소학점을 표시해요.');
  if((!r.groups?.length||r.requiredClassificationComplete===false)&&!r.noRequiredCoursesConfirmed)out.push('해당 학번·이수 유형의 전공필수 과목 목록을 아직 확인하지 못했어요.');
  if(!Number.isFinite(r.minimumRequiredCredits))out.push('전공필수 최소 이수학점이 확인되지 않았어요.');
  if(!Number.isFinite(r.minimumElectiveCredits))out.push('전공선택 최소 이수학점이 확인되지 않았어요.');
  for(const note of r.notes||[])if(/확인|미확정|미확인/.test(note))out.push(note);
  if(['needsStandardYear','needsApproval','unsupportedYear','historical','ambiguous'].includes(r.status)&&r.message)out.push(r.message);
  out.push(r.milestones?.length?'현재 표시된 졸업 절차 외에 추가 조건이나 예외·경과조치가 있는지 전체 대조를 마치지 못했어요.':'졸업논문·시험 등 별도 졸업 절차가 적용되는지 아직 확인하지 못했어요. 이 절차가 반드시 필요하다는 뜻은 아니에요.');
  return [...new Set(out)];
 }
 return {data:DATA,norm,lookup,standards,resolve,hydrate,matches,progress,checks,departmentOwners,linkCourse,reviewDetails,recognitionGroup,ownsCourse,recognizesCourse,isExternalCourse,equivalenceKey,suConversionStatus};
});
