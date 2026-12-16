/* Pure, source-linked eligibility checks. No browser, network, or storage dependencies. */
(function(root,factory){
  if(typeof module!=='undefined'&&module.exports)module.exports=factory(require('./rules-data.js'),require('./program-rules.js'));
  else root.EarthGraduation=factory(root.EarthGraduationRules,root.ProgramRules);
})(typeof globalThis!=='undefined'?globalThis:this,function(R,P){
  'use strict';
  const norm=s=>String(s??'').normalize('NFKC').replace(/[\s:：·ㆍ()（）,.-]/g,'').toLowerCase();
  const points={'A+':4.3,A0:4,'A-':3.7,'B+':3.3,B0:3,'B-':2.7,'C+':2.3,C0:2,'C-':1.7,'D+':1.3,D0:1,'D-':.7,F:0,S:null,U:null};
  // SNU academic grade processing rules, Article 10: truncate below two decimal places.
  const formatGpa=value=>Number.isFinite(value)?(Math.floor((value+1e-10)*100)/100).toFixed(2):'—';
  const catalog=new Map(R.catalog.map(c=>[c.key,c]));
  const sum=rows=>Math.round(rows.reduce((n,c)=>n+c.credits,0)*100)/100;
  const proof=v=>!!(v&&v.status==='confirmed'&&typeof v.evidence==='string'&&v.evidence.trim());
  const isMajorCreditCourse=c=>c.category==='전공'&&(!c.courseType||['전공필수','전공선택'].includes(c.courseType));
  const explicitMajor=c=>c.category==='전공'&&['전공필수','전공선택'].includes(c.courseType);
  const assignedMajor=c=>explicitMajor(c)&&c.assignmentMode==='manual';
  const semesterMajor=c=>explicitMajor(c)&&(c.assignmentMode==='automatic'||assignedMajor(c)||c.transcriptOverrides?.courseType);
  const graduationProcedures=[['thesisAdvisor','논문 발표 9개월 전 논문지도교수 신청'],['thesisPresentation','졸업논문 발표'],['thesisSubmitted','졸업논문 제출'],['graduationApplication','졸업신청서 제출'],['certificateApplication','교원자격무시험검정원서 제출'],['departmentAudit','학과 조교 졸업사정 확인'],['multiMajorAuditRequest','다전공자 졸업사정 요청서 제출']];
  const procedureCompleted=value=>value?.completed===true||proof(value);
  const termIndex=t=>{const m=/^(\d{4})-(1|2|summer|winter)$/.exec(String(t));return m?Number(m[1])*2+({'1':0,summer:.5,'2':1,winter:1.5})[m[2]]:null;};
  function datedExclusion(p,c){const rule=p?.autoRule?.excludedCourseRules?.find(rule=>P.matches(c,rule.course));if(!rule)return null;const taken=termIndex(c.term),first=termIndex(rule.fromTerm);return taken===null||first===null?{rule,unknown:true}:taken>=first?{rule,unknown:false}:null;}
  const genderEducationCount=value=>{const profile=typeof value==='object'&&value?value:{year:value};return Number(profile.year)>=R.genderEducation.newEntryYear||profile.completedTwoTermsBy2020===false?R.genderEducation.newCount:R.genderEducation.legacyCount;};
  const homeKinds=['content','education','essay','otherMajor'];
  const earthElectiveIndex=new Map();
  for(const spec of R.recognizedEarthElectives||[]){const code=norm(spec.code);if(!earthElectiveIndex.has(code))earthElectiveIndex.set(code,[]);earthElectiveIndex.get(code).push(spec);}
  const listedEarthElective=c=>c.category==='전공'&&!!c.code&&(earthElectiveIndex.get(norm(c.code))||[]).some(spec=>norm(spec.name)===norm(c.name));
  function identify(c){
    if(c.ruleKey&&catalog.has(c.ruleKey))return c.ruleKey;
    if(c.code){const found=R.catalog.find(k=>k.code===c.code);if(found)return found.key;}
    const n=norm(c.name);
    const found=R.catalog.find(k=>[k.name,...(k.aliases||[])].some(a=>norm(a)===n));
    if(found)return found.key;
    for(const key of ['englishFoundation','english1','english2','advancedEnglish'])if(n.startsWith(norm(catalog.get(key).name)))return key;
    return null;
  }
  function gpa(rows){const graded=rows.filter(c=>typeof points[c.grade]==='number');const credits=sum(graded);return credits?graded.reduce((n,c)=>n+points[c.grade]*c.credits,0)/credits:null;}
  function graduationCreditTarget(programs,base=R.common.totalCredits){
    const verified=programs.filter(p=>!p.autoRule&&p.rulesVerified===true&&typeof p.ruleSource==='string'&&/^https:\/\//.test(p.ruleSource));
    const additions=verified.reduce((n,p)=>n+(Number.isFinite(p.additionalGraduationCredits)&&p.additionalGraduationCredits>=0?p.additionalGraduationCredits:0),0);
    return {credits:Math.max(base+additions,...verified.map(p=>Number.isFinite(p.minimumTotalCredits)&&p.minimumTotalCredits>=base?p.minimumTotalCredits:base)),complete:programs.every(p=>verified.includes(p)&&p.totalCreditRuleVerified===true)};
  }
  function splitProgramCredits(program,rows){
    if(program.autoRule&&P)return P.progress(program,rows,true);
    const verified=program.rulesVerified===true&&typeof program.ruleSource==='string'&&/^https:\/\//.test(program.ruleSource);
    const refs=[...new Map((Array.isArray(program.requiredCourses)?program.requiredCourses:[]).map(ref=>[catalog.has(ref)?ref:identify({name:ref})||norm(ref),ref])).values()];
    const ruleClassified=verified&&(refs.length>0||program.noRequiredCoursesConfirmed===true);
    const explicit=rows.filter(c=>['전공필수','전공선택'].includes(c.courseType));
    const classified=ruleClassified||rows.length>0&&explicit.length===rows.length;
    const matches=(course,ref)=>course.key===ref||course.code===ref||norm(course.name)===norm(ref)||(identify({name:ref})!==null&&course.key===identify({name:ref}));
    const required=rows.filter(c=>c.courseType==='전공필수'||(!explicit.includes(c)&&ruleClassified&&refs.some(ref=>matches(c,ref)))),elective=rows.filter(c=>c.courseType==='전공선택'||(!explicit.includes(c)&&ruleClassified&&!required.includes(c)));
    const refCredits=refs.map(ref=>{
      const explicit=program.requiredCourseCredits?.[ref],key=catalog.has(ref)?ref:identify({name:ref});
      return Number.isFinite(explicit)&&explicit>=0?explicit:catalog.get(key)?.credits??null;
    });
    let requiredTarget=verified&&Number.isFinite(program.minimumRequiredCredits)&&program.minimumRequiredCredits>=0?program.minimumRequiredCredits:ruleClassified&&refCredits.every(Number.isFinite)?refCredits.reduce((a,b)=>a+b,0):null;
    let electiveTarget=verified&&Number.isFinite(program.minimumElectiveCredits)&&program.minimumElectiveCredits>=0?program.minimumElectiveCredits:verified&&Number.isFinite(requiredTarget)&&Number.isFinite(program.minimumCredits)&&program.minimumCredits>=requiredTarget?program.minimumCredits-requiredTarget:null;
    return {id:program.id,name:program.name,required:{current:ruleClassified||explicit.length?sum(required):null,target:requiredTarget},elective:{current:ruleClassified||explicit.length?sum(elective):null,target:electiveTarget},classified,unclassifiedCredits:ruleClassified?0:sum(rows.filter(c=>!explicit.includes(c)))};
  }
  function evaluate(input={}){
    const profile=input.profile||{},confirmations=input.confirmations||{},checks=[];
    const cohort=R.profiles.find(p=>p.entryYears.includes(Number(profile.year)));
    const page=(area='major')=>cohort?.pages[area]||1;
    function add(id,label,status,detail,extras={}){const c={id,label,status,detail,source:{file:R.source.file,page:page()},...extras};checks.push(c);return c;}
    function minimum(id,label,current,target,detail='',extras={}){return add(id,label,current>=target?'met':'deficit',detail||`${current} / ${target}`,{current,target,missingCredits:Math.max(0,target-current),...extras});}
    function manual(id,label,value,detail,sourcePage=1){return add(id,label,proof(value)?'met':value?.status==='missing'?'deficit':'unknown',proof(value)?`사용자 확인: ${value.evidence}`:detail,{manual:true,source:{file:R.source.file,page:sourcePage}});}
    if(!cohort){add('unsupportedYear','적용 학번','unknown','자동 판정은 검토한 2020~2026학번만 지원합니다. 이후 학번은 새 규정 확인이 필요합니다.');return {version:R.version,verdict:'review',eligible:null,formalGraduationDecision:false,checks,summary:{totalCredits:0,majorCredits:0,generalCredits:0,teachingCredits:0,unknown:1,deficits:0},source:R.source};}
    const programs=(Array.isArray(input.programs)?input.programs:[]).filter(p=>p&&typeof p==='object').map(p=>{const {autoRule,...clean}=p;const next={...clean,type:['공통과학','통합과학'].some(name=>norm(p.name).includes(name))?'commonScience':p.type};return P?P.hydrate(next,profile):next;});
    const programMap=new Map(programs.map(p=>[p.id,p]));
    const programOwns=(c,id)=>!P?.isExternalCourse(programMap.get(id),c)&&(c.provider===id||!!(P&&programMap.has(id)&&P.ownsCourse(programMap.get(id),c)));
    if(new Set(programs.map(p=>p.id)).size!==programs.length||programs.some(p=>!p.id||p.id==='home'))add('programIds','다전공 식별자','deficit','다전공 ID는 비어 있거나 home일 수 없고, 서로 달라야 합니다.');
    const identities=programs.map(p=>p.autoRule?.itemId||[p.college,p.department,p.major||p.name].map(norm).join('|'));
    const duplicatePrograms=programs.filter((p,i)=>identities.indexOf(identities[i])!==i);
    if(duplicatePrograms.length)add('duplicatePrograms','같은 전공 중복 등록','deficit','같은 전공은 한 번만 등록해 주세요. 복수·부전공을 별개의 전공으로 중복 계산하지 않아요.');
    const approvedPrograms=programs.filter(p=>!duplicatePrograms.includes(p)&&p.autoRule?.eligibleForApproval!==false&&p.approved===true&&/^\d{4}-[12]$/.test(String(p.approvalTerm))&&R.programTypes[p.type]&&Number(p.approvalTerm.slice(0,4))>=Number(profile.year));
    const multi=approvedPrograms.length>0;
    for(const p of approvedPrograms){const incompatible=p.autoRule?.incompatibleMajors||[];if(incompatible.length&&approvedPrograms.some(other=>other.id!==p.id&&incompatible.includes(other.major||other.name)))add(`incompatible:${p.id}`,'동시 이수 불가 전공','deficit',incompatible.join(' · ')+'은 함께 이수할 수 없습니다.');}
    for(const p of programs)add(`approval:${p.id}`,`${p.name||'다전공'} 승인 정보`,approvedPrograms.includes(p)?'met':'unknown','이수 유형, 실제 선발·승인 학기 및 승인 여부가 필요합니다.',{source:{file:R.source.file,page:page('commonScience')}});
    for(const p of programs)if(p.autoRule?.eligibleForApproval===false)add(`program:${p.id}:availability`,`${p.name} 이수 가능 여부`,'unknown',p.autoRule.message);
    const raw=Array.isArray(input.courses)?input.courses:[];
    const groups=new Map();
    const repeatedIds=new Set(raw.filter((c,i)=>c&&raw.some((r,j)=>j<i&&r?.id===c.id)).map(c=>c.id));
    if(repeatedIds.size)add('duplicateIds','과목 기록 ID 중복','unknown','같은 ID를 가진 과목 기록이 있습니다. ID를 정리하기 전에는 해당 기록을 합산하지 않습니다.');
    for(let c of raw){
      if(c?.pending===true&&c.grade==='')continue;
      if(!c||!Number.isFinite(c.credits)||c.credits<=0||c.credits>6||!(c.grade in points)||typeof c.name!=='string'||!c.name||typeof c.id!=='string'||!c.id||!['전공','교양','교직','일반선택'].includes(c.category)||['assignments','recognizedProgramIds','suApprovedProgramIds','generalToMajorApprovedProgramIds','teachingToMajorApprovedProgramIds'].some(k=>c[k]!==undefined&&(!Array.isArray(c[k])||c[k].some(id=>typeof id!=='string')))){add(`invalid:${c?.id||checks.length}`,'과목 입력 오류','unknown','과목 ID·이름·이수구분·성적·0 초과 6 이하 학점·배분 배열을 확인하세요.');continue;}
      if(repeatedIds.has(c.id))continue;
      if(c.counted===false)continue;
      if(P)c=P.linkCourse(c,programs);
      if(c.suConversionReviewProgramId){
        const program=programMap.get(c.suConversionReviewProgramId),source=P?.data.sources[program?.autoRule?.suConversionPolicySourceId||P?.data.commonPolicies?.suConversionPolicySourceId];
        add(`suMethod:${c.id}:${c.suConversionReviewProgramId}`,`${c.name} S/U 이수구분 확인`,'unknown','A–F에서 S/U로 바꾼 과목은 전공으로 바꿀 수 없어요. 원래 S/U로 개설된 과목인지 확인해 주세요.',source?{source:{url:source.url}}:{});
      }
      if(c.preMajorProgramId&&c.assignments?.includes(c.preMajorProgramId))c={...c,sourceCategory:c.category,category:'전공',courseType:c.preMajorCourseType};
      let key=identify(c);
      // A selected mapping cannot silently turn an unrelated course into a requirement.
      const naturalKey=identify({...c,ruleKey:null});
      if(c.ruleKey&&catalog.has(c.ruleKey)&&naturalKey!==c.ruleKey&&!proof(c.equivalenceApproval)){
        add(`mapping:${c.id}`,`${c.name} 대체·동일과목 매핑`,'unknown','PDF 과목과 이름·교과목번호가 일치하지 않습니다. 동일·대체과목 승인 근거가 필요합니다.');
        key=naturalKey;
      }
      const identity=c.equivalenceGroup||(P&&P.equivalenceKey(c))||key||c.code||norm(c.name)+'@'+(c.provider&&c.provider!=='unknown'?c.provider:'');
      const row={...c,key,kind:catalog.get(key)?.kind||null,assignments:Array.from(new Set(c.assignments||(c.category==='전공'?['home']:[])))};
      if(row.assignments.some(id=>id!=='home'&&!programMap.has(id)))add(`assignment:${row.id}`,`${c.name} 전공 배분`,'unknown','존재하지 않는 다전공 ID가 연결되어 있습니다.');
      if(!groups.has(identity))groups.set(identity,[]);groups.get(identity).push(row);
    }
    const active=[];
    for(const [identity,attempts] of groups){
      const chosen=attempts.filter(c=>c.counted===true);
      if(chosen.length>1){add(`repeat:${identity}`,'재이수/동일과목 중복','deficit',`${attempts.map(c=>c.name).join(', ')}: 합산할 이수 기록은 하나만 선택해야 합니다.`);continue;}
      if(attempts.length>1&&!chosen.length){add(`repeat:${identity}`,'재이수/동일과목 확인','unknown',`${attempts[0].name}: 여러 기록 중 최종 인정 기록을 선택하세요. 중복 학점은 합산하지 않았습니다.`);continue;}
      active.push(chosen[0]||attempts[0]);
    }
    const passed=active.filter(c=>!['F','U'].includes(c.grade));
    function commonScienceCourseAllowed(c,id){
      if(c.category!=='전공'||c.kind==='general'||R.majorEducationKeys.includes(c.key))return false;
      if(['commonScience','commonScienceOption','content','essay','otherMajor'].includes(c.kind))return true;
      if(['물리교육과','화학교육과','생물교육과','지구과학교육과','과학교육과','과학교육계'].includes(c.offeringDepartment)&&!/(교과교육|교재연구|교수법|지도법|교수학습|교육론|평가방법)/.test(c.name))return true;
      return proof(c.majorApproval)||c.recognizedProgramIds?.includes(id);
    }
    const effective=passed.filter(c=>{
      const def=catalog.get(c.key);
      if(def&&!def.creditsAreInputDefaults&&!def.creditsNotSpecifiedInPdf&&c.credits!==def.credits&&!proof(c.creditOverride)){
        add(`credit:${c.id}`,`${c.name} 학점 확인`,'unknown',`기준 ${def.credits}학점과 입력한 ${c.credits}학점이 달라요. 변경된 학점의 인정 여부를 확인해 주세요.`);return false;
      }
      return true;
    });
    const allocation=new Map(effective.map(c=>[c.id,new Set()]));
    const overlapRows=[];
    for(const c of effective){
      const set=allocation.get(c.id);
      for(const id of c.assignments){
        if(id!=='home'&&!approvedPrograms.some(p=>p.id===id))continue;
        const excluded=datedExclusion(programMap.get(id),c);
        if(excluded){add(`datedProgramExclusion:${c.id}:${id}`,`${c.name} ${programMap.get(id).name} 인정 제외`,excluded.unknown?'unknown':'deficit',excluded.unknown?'이수 학기를 확인해 주세요.':`${excluded.rule.fromTerm.replace('-2','년 2학기').replace('-1','년 1학기')}부터 이수한 이 과목은 해당 전공에서 인정하지 않아요.`);continue;}
        const declaredRule=programMap.get(id)?.autoRule;
        if(declaredRule?.strictListedCourseRecognition&&!P.recognizesCourse(programMap.get(id),c)&&!c.recognizedProgramIds?.includes(id)&&!proof(c.majorApproval)){
          add(`programListed:${c.id}:${id}`,`${c.name} ${programMap.get(id).name} 인정 범위`,'unknown','선택한 과정의 지정 목록 밖 과목은 전공주임 인정 여부를 확인해 주세요.');continue;
        }
        if(c.suConversionReviewProgramId===id)continue;
        if(c.grade==='S'&&c.gradingMethod==='converted-su'){
          const rule=id==='home'?P?.data.commonPolicies:programMap.get(id)?.autoRule,state=P?P.suConversionStatus({autoRule:rule},c):false;
          if(state!==false){add(`suConverted:${c.id}:${id}`,`${c.name} 평가방식 변경 S/U`,state===true?'deficit':'unknown',state===true?'A–F에서 S/U로 변경한 과목은 이 전공의 학점으로 인정할 수 없어요.':'이수 학기를 확인해 주세요.');continue;}
        }
        if(programMap.get(id)?.type==='commonScience'&&!commonScienceCourseAllowed(c,id)){add(`commonScienceCourse:${c.id}`,`${c.name} 통합과학 인정 범위`,'unknown','일반 교양 선수과목·교직과목·학과별 교과교육과목은 통합과학 전공 50학점에 포함하지 않습니다. 그 밖의 과목은 과학교육계열 내용과목인지 확인해 주세요.');continue;}
        if(id==='home'){
          if(c.category!=='전공'&&!proof(c.generalToMajorApproval)){add(`homeCategory:${c.id}`,`${c.name} 주전공 인정 구분`,'unknown','교양·교직·일반선택 과목은 별도 승인 없이 지학과 전공학점으로 함께 계산할 수 없습니다.');continue;}
          if(!semesterMajor(c)&&c.provider!=='earth'&&!proof(c.majorApproval)&&!listedEarthElective(c)){add(`recognition:${c.id}`,`${c.name} 전공선택 인정`,'unknown','인정목록의 교과목번호·과목명이 모두 일치하지 않는 타과 과목은 학과 승인 여부를 확인해 주세요.');continue;}
          if(c.grade==='S'&&!isMajorCreditCourse(c)&&!proof(c.majorSUApproval)){add(`su:${c.id}`,`${c.name} S/U 전공 인정`,'unknown','S/U 취득과목의 전공 인정 승인 여부를 확인해야 합니다.');continue;}
        }
        if(id!=='home'&&c.category==='교양'&&!proof(c.generalToMajorApproval)&&!c.generalToMajorApprovedProgramIds?.includes(id)){add(`geMajor:${c.id}:${id}`,`${c.name} 교양·다전공 인정`,'unknown','교양 과목을 다전공 학점으로 인정할 수 있는지 별도 근거가 필요합니다.');continue;}
        if(id!=='home'&&c.grade==='S'&&!isMajorCreditCourse(c)&&!proof(c.majorSUApproval)&&!c.suApprovedProgramIds?.includes(id)){add(`su:${c.id}:${id}`,`${c.name} 다전공 S/U 인정`,'unknown','S/U 과목의 해당 전공 인정 여부를 확인하세요.');continue;}
        if(id!=='home'&&programMap.get(id)?.autoRule&&c.category==='교직'&&!c.teachingToMajorApprovedProgramIds?.includes(id)){add(`teachingMajor:${c.id}:${id}`,`${c.name} 교직·다전공 인정`,'unknown','교직 과목의 전공 동시 인정 여부를 확인해 주세요.');continue;}
        if(id!=='home'&&programMap.get(id)?.autoRule?.forbiddenCourses?.some(spec=>P.matches(c,spec))){add(`programForbidden:${c.id}:${id}`,`${c.name} 전공 인정 제외`,'deficit','선택한 기준에서는 이 과목을 해당 전공 학점으로 인정하지 않아요.');continue;}
        const rule=programMap.get(id)?.autoRule;
        if(rule?.exchangeCreditsExcluded&&c.studyAbroad===true){add(`programExchange:${c.id}:${id}`,`${c.name} 해외수학 전공학점 제외`,'deficit','해당 전공은 해외수학 학점을 졸업에 필요한 전공학점에 포함하지 않습니다.');continue;}
        if(rule?.externalSuExcludedFrom&&!programOwns(c,id)&&c.grade==='S'&&c.term>=rule.externalSuExcludedFrom){add(`programExternalSu:${c.id}:${id}`,`${c.name} 타과 S/U 인정 제외`,'deficit','해당 전공은 이 시기 이후 타 학과 S/U 교과목을 전공학점으로 인정하지 않습니다.');continue;}
        if(id!=='home'&&programMap.get(id)?.autoRule&&c.provider!==id&&!(Array.isArray(c.recognizedProgramIds)&&c.recognizedProgramIds.includes(id))){
          const rule=programMap.get(id).autoRule;
          const declaredCross=(c.category==='전공'&&(P.ownsCourse(programMap.get(id),c)||P.recognizesCourse(programMap.get(id),c)||P.recognitionGroup(programMap.get(id),c)))||[...(rule.groups||[]),...(rule.requirementGroups||[])].some(g=>g.crossDepartment&&g.courses.some(s=>P.matches(c,s)));
          if(!declaredCross&&!assignedMajor(c)){add(`programRecognition:${c.id}:${id}`,`${c.name} ${programMap.get(id).name} 인정`,'unknown','개설 학과를 선택하거나, 타 학과 과목의 전공 인정을 기록해 주세요.');continue;}
        }
        set.add(id);
      }
      if(set.size>1)overlapRows.push(c);
    }
    let generalOverlap=[];
    // Never silently choose which grade survives a program-specific course cap.
    // Removing a conflicting allocation does not delete the course or its
    // earned credits and allocations to other programs.
    for(const p of approvedPrograms)for(const cap of p.autoRule?.exclusiveCourseSets||[]){
      const rows=effective.filter(c=>allocation.get(c.id)?.has(p.id)&&cap.courses.some(spec=>P.matches(c,spec)));
      if(rows.length<=cap.maximumCount&&(!Number.isFinite(cap.maximumCredits)||sum(rows)<=cap.maximumCredits))continue;
      add(`programCourseCap:${p.id}:${cap.id}`,`${p.name} ${cap.label} 인정 과목 선택`,'unknown',`최대 ${cap.maximumCount}과목${Number.isFinite(cap.maximumCredits)?'·'+cap.maximumCredits+'학점':''}만 인정돼요. 반영할 과목과 학점을 확인해 주세요.`,{current:rows.length,target:cap.maximumCount,unit:'courses'});
      for(const c of rows)allocation.get(c.id).delete(p.id);
    }
    for(const c of overlapRows){
      const set=allocation.get(c.id),ids=[...set].sort((a,b)=>a==='home'?-1:b==='home'?1:a===c.provider?-1:b===c.provider?1:a.localeCompare(b));
      if(ids.length<2)continue;
      const cs=ids.length===2&&ids.includes('home')&&programMap.get(ids.find(id=>id!=='home'))?.type==='commonScience';
      const allowed=cs||ids.every(id=>id==='home'||(ids.includes('home')?programMap.get(id)?.type==='double':['double','combined'].includes(programMap.get(id)?.type)));
      if(!allowed){add(`overlapType:${c.id}`,`${c.name} 중복인정 유형`,'deficit','부전공·연계전공·학생설계전공 등의 학점을 일반 복수/연합 중복인정 규칙으로 처리할 수 없습니다. 한쪽에 배분하고 별도 지침을 확인하세요.');for(const id of ids.slice(1))set.delete(id);continue;}
      const pairKey=(a,b)=>[a,b].sort().join('|');
      const pairs=ids.flatMap((id,i)=>ids.slice(i+1).map(other=>pairKey(id,other)));
      if(!proof(c.overlapApproval)&&!pairs.every(key=>c.overlapApprovals?.[key]===true)){add(`overlapApproval:${c.id}`,`${c.name} 중복인정 승인`,'unknown','선택한 전공 사이의 중복인정 승인을 모두 기록해 주세요. 총 취득학점에는 한 번만 계산해요.');for(const id of ids.filter(id=>id!=='home').slice(ids.includes('home')?0:1))set.delete(id);continue;}
      if(!cs)generalOverlap.push(c);
    }
    const supplement={url:R.universitySupplement.sourceUrl,version:R.universitySupplement.archivedVersion};
    const overlapPolicy=input.overlapPolicy==='review'&&generalOverlap.every(c=>[...allocation.get(c.id)].filter(id=>id!=='home').every(id=>programMap.get(id)?.approvalTerm>='2026-1'))?'new2026':input.overlapPolicy;
    if(generalOverlap.length){
      for(const p of approvedPrograms){
        const pair=generalOverlap.filter(c=>allocation.get(c.id).has('home')&&allocation.get(c.id).has(p.id));
        if(!pair.length)continue;
        const department=p.department||p.autoRule?.department||p.major||p.name;
        if(p.college==='사범대학'&&!R.departmentUpdates.homeOverlap.allowedDepartments.includes(department))add(`departmentOverlapExcluded:${p.id}`,'지학과·사범대 중복인정 제한','deficit','과학교육계열 이외의 사범대학 학과와는 중복인정할 수 없습니다.');
        for(const [kind,rows,limit] of [['own',pair.filter(c=>c.provider==='earth'||programOwns(c,p.id)),9],['third',pair.filter(c=>c.provider!=='earth'&&!programOwns(c,p.id)),3]])add(`departmentOverlap:${p.id}:${kind}`,kind==='own'?'지학과 중복인정 전공과목 한도':'지학과 중복인정 타과과목 한도',sum(rows)<=limit?'met':'deficit',`${sum(rows)} / ${limit}`,{current:sum(rows),target:limit,source:{url:R.departmentUpdates.url,postId:'11194'}});
      }
      if(overlapPolicy==='new2026')minimum('overlapCount','복수·연합 중복인정 과목 수',R.universitySupplement.newOverlapCourseLimit,generalOverlap.length,`승인된 중복 과목 ${generalOverlap.length}개 / 최대 3개`,{current:generalOverlap.length,target:3,missingCredits:0,source:supplement});
      else if(overlapPolicy==='legacy'){
        for(const p of approvedPrograms.filter(p=>generalOverlap.some(c=>allocation.get(c.id).has(p.id)))){
          if(termIndex(p.approvalTerm)>=termIndex('2026-1'))add(`legacyEligibility:${p.id}`,'종전 중복인정 경과조치','deficit','2026학년도 이후 승인 전공에는 종전 규정을 자동 적용할 수 없습니다.',{source:supplement});
          const pair=generalOverlap.filter(c=>allocation.get(c.id).has(p.id));
          if(pair.some(c=>!allocation.get(c.id).has('home')||allocation.get(c.id).size!==2))add(`legacyPair:${p.id}`,'종전 규정 중복 배분','deficit','종전 규정은 주전공과의 1회 중복만 허용하며 다전공끼리 중복할 수 없습니다.',{source:supplement});
          const own=pair.filter(c=>c.provider==='earth'||programOwns(c,p.id)),third=pair.filter(c=>c.provider!=='earth'&&!programOwns(c,p.id));
          add(`legacyOwn:${p.id}`,'종전 규정 전공과목 9학점',sum(own)<=9?'met':'deficit',`${sum(own)} / 최대 9학점`,{source:supplement});
          add(`legacyThird:${p.id}`,'종전 규정 타과과목 3학점',sum(third)<=3?'met':'deficit',`${sum(third)} / 최대 3학점`,{source:supplement});
        }
      }else add('overlapPolicy','중복인정 적용 규정','unknown','2026년 개정 규정 또는 경과조치 대상 종전 규정을 선택하세요.',{source:supplement});
      if(['new2026','legacy'].includes(overlapPolicy))add('overlapPolicyVerified','학교 공통 중복인정 규정','met','선택한 규정의 중복인정 한도와 선발 시기를 확인했어요.',{source:supplement});
    }
    function failedAssigned(c,id){
      if(!['F','U'].includes(c.grade)||!c.assignments.includes(id))return false;
      if(id==='home')return (c.category==='전공'||proof(c.generalToMajorApproval))&&(semesterMajor(c)||c.provider==='earth'||proof(c.majorApproval)||listedEarthElective(c));
      const p=approvedPrograms.find(p=>p.id===id);if(!p)return false;if(p.type==='commonScience'&&!commonScienceCourseAllowed(c,id))return false;if(!p.autoRule)return true;
      if(datedExclusion(p,c))return false;
      if(p.autoRule.strictListedCourseRecognition&&!P.recognizesCourse(p,c)&&!c.recognizedProgramIds?.includes(id)&&!proof(c.majorApproval))return false;
      if(p.autoRule.exchangeCreditsExcluded&&c.studyAbroad===true)return false;
      if(c.category==='교양'&&!proof(c.generalToMajorApproval)&&!c.generalToMajorApprovedProgramIds?.includes(id))return false;
      if(c.category==='교직'&&!c.teachingToMajorApprovedProgramIds?.includes(id))return false;
      if(p.autoRule.forbiddenCourses?.some(s=>P.matches(c,s)))return false;
      return assignedMajor(c)||c.provider===id||c.recognizedProgramIds?.includes(id)||(c.category==='전공'&&(P.ownsCourse(p,c)||P.recognizesCourse(p,c)||P.recognitionGroup(p,c)))||[...(p.autoRule.groups||[]),...(p.autoRule.requirementGroups||[])].some(g=>g.crossDepartment&&g.courses.some(s=>P.matches(c,s)));
    }
    const assigned=(id,rows=effective)=>rows.filter(c=>allocation.get(c.id)?.has(id)||failedAssigned(c,id));
    const home=assigned('home'),ge=effective.filter(c=>c.category==='교양'),teaching=effective.filter(c=>c.category==='교직');
    const has=(rows,key)=>rows.some(c=>c.key===key);
    function required(id,label,keys,rows,sourcePage=page()){
      const missing=keys.filter(k=>!has(rows,k));
      return add(id,label,missing.length?'deficit':'met',missing.length?`미이수: ${missing.map(k=>catalog.get(k)?.name||k).join(', ')}`:'필수과목 이수 확인',{missingCourses:missing,source:{file:R.source.file,page:sourcePage}});
    }
    function avg(id,label,rows,target,sourcePage=page()) {const value=gpa(rows);add(id,label,value===null?'unknown':value+1e-9>=target?'met':'deficit',value===null?'A~F 성적 정보가 필요합니다.':`${formatGpa(value)} / ${target.toFixed(1)} 이상`,{current:value,target,source:{file:R.source.file,page:sourcePage}});}
    const overall=gpa(active),majorGpa=gpa(assigned('home',active)),teachingGpa=gpa(active.filter(c=>c.category==='교직'));
    const totalTarget=graduationCreditTarget(approvedPrograms);
    // Proven lower bound on distinct major credits. A shared course is at
    // most six credits in this simulator; generously subtract every allowed
    // overlap so this never pretends that adding major minima is exact.
    const majorDemand=(multi?52:60)+approvedPrograms.reduce((n,p)=>n+(p.autoRule?.minimumCredits??(Number.isFinite(p.minimumCredits)?p.minimumCredits:0)),0);
    const overlapUpper=approvedPrograms.reduce((n,p)=>n+(p.type==='commonScience'?R.commonScience.overlapHomeCredits:['double','combined'].includes(p.type)?(input.overlapPolicy==='legacy'?12:18):0),0);
    if(approvedPrograms.length)totalTarget.credits=Math.max(totalTarget.credits,majorDemand-overlapUpper);
    const programGpas=[{id:'home',name:'지구과학교육과'},...programs.map(p=>({id:p.id,name:p.name}))].map(p=>{
      const rows=assigned(p.id,active),graded=rows.filter(c=>typeof points[c.grade]==='number');
      return {...p,gpa:gpa(rows),gradedCredits:sum(graded),earnedCredits:sum(rows.filter(c=>!['F','U'].includes(c.grade)))};
    });
    minimum('totalCredits','전체 취득학점',sum(effective),totalTarget.credits,'같은 이수 과목은 전공 배분 수와 무관하게 1회만 합산합니다.',{source:{file:R.source.file,page:page('general')}});
    avg('overallGpa','전체 평점평균',active,2,page('general'));
    minimum('generalCredits','교양 총학점',sum(ge),cohort.generalCredits,'글쓰기 대체 인정과 별개로 교양 최저학점을 충족해야 합니다.',{source:{file:R.source.file,page:page('general')}});
    minimum('majorCredits','지구과학교육 주전공 학점',sum(home),multi?52:60,multi?'승인된 다른 전공 병행: 52학점':'승인된 다전공이 없는 단일전공: 60학점');
    avg('homeGpa','주전공 평점평균',assigned('home',active),2);
    required('majorContent','교과내용 필수과목',R.majorContentKeys,home);
    minimum('majorContentCredits','교과내용 학점',sum(home.filter(c=>R.majorContentKeys.includes(c.key))),36);
    required('majorEducation','교과교육 필수과목',R.majorEducationKeys,home);
    minimum('majorEducationCredits','교과교육 학점',sum(home.filter(c=>R.majorEducationKeys.includes(c.key))),9);
    if(cohort.essayRequired)required('majorEssay','과학논리 및 논술 필수', ['scienceEssay'],home);
    const excluded=new Set([...R.majorContentKeys,...R.majorEducationKeys,...(cohort.essayRequired?['scienceEssay']:[])]);
    const requiredMajor=new Set(R.homeRequiredKeys||[...excluded]);
    const homeRequired={current:sum(home.filter(c=>explicitMajor(c)?c.courseType==='전공필수':requiredMajor.has(c.key))),target:[...requiredMajor].reduce((n,key)=>n+catalog.get(key).credits,0)};
    const requiredMajorElective=new Set(R.requiredMajorElectiveKeys||[]);
    const otherElectives=home.filter(c=>explicitMajor(c)?c.courseType==='전공선택'&&(!requiredMajorElective.has(c.key)||semesterMajor(c)):!excluded.has(c.key)&&!requiredMajorElective.has(c.key));
    const homeElective={current:sum(otherElectives),target:multi?cohort.otherMajorMulti:cohort.otherMajorSingle};
    const programProgress=programs.map(p=>({...splitProgramCredits(p,assigned(p.id)),total:{current:sum(assigned(p.id)),target:p.autoRule?.minimumCredits??p.minimumCredits??null},approved:approvedPrograms.includes(p),resolution:p.autoRule?{status:p.autoRule.status,message:p.autoRule.message,variantId:p.autoRule.variantId,standardYear:p.curriculumYear,minimumIsSchoolFloor:p.autoRule.minimumIsSchoolFloor}:null}));
    minimum('otherMajorCredits','그 외 전공선택 학점',sum(otherElectives),multi?cohort.otherMajorMulti:cohort.otherMajorSingle,'나의 학기에서 전공선택으로 분류한 주전공 과목을 합산합니다.');
    const outsideElectives=otherElectives;
    if(outsideElectives.length&&outsideElectives.every(c=>c.provider!=='earth')){
      const series=new Set(outsideElectives.flatMap(c=>(earthElectiveIndex.get(norm(c.code))||[]).filter(spec=>norm(spec.name)===norm(c.name)).map(spec=>spec.series)));
      add('externalElectiveSeries','타과 전공선택 계열 분산',series.size>=2?'met':'unknown',`확인된 ${series.size} / 2계열. 그 외 전공선택을 모두 타과에서 이수하면 2개 이상 계열에서 각각 1과목 이상이 필요합니다.`,{reviewItems:['그 외 전공선택을 모두 타과에서 이수할 때에는 인정목록의 2개 이상 계열에서 각각 1과목 이상을 이수해야 합니다.']});
    }
    const theory=teaching.filter(c=>R.theoryKeys.includes(c.key)),literacy=teaching.filter(c=>c.kind==='teachingLiteracy'),practicum=teaching.filter(c=>c.kind==='teachingPracticum');
    minimum('theoryCredits','교직이론 학점',sum(theory),12,'',{source:{file:R.source.file,page:page('teaching')}});
    minimum('theoryCount','교직이론 과목 수',theory.length,6,'6과목 이상',{unit:'courses'});
    required('theoryIntro','교육학개론 필수',['introEducation'],theory);
    minimum('literacyCredits','교직소양 학점',sum(literacy),cohort.literacyCredits);
    required('literacyRequired','교직소양 필수과목',['specialEducation','teachingPractice','schoolViolence',...(profile.year>=2024?['digitalEducation']:[])],literacy);
    minimum('practicumCredits','교육실습 학점',sum(practicum),4);
    required('practicumRequired','교육봉사·학교현장실습',['volunteer1','volunteer2','schoolPracticum'],practicum);
    for(const c of teaching.filter(c=>['curriculum','evaluation','educationTechnology','teachingPractice'].includes(c.key))){
      const correct=c.key==='teachingPractice'?c.provider==='earth':['earth','scienceEducation'].includes(c.provider);
      add(`provider:${c.id}`,`${c.name} 개설강좌 조건`,correct?'met':c.provider&&c.provider!=='unknown'?'deficit':'unknown',c.key==='teachingPractice'?'지구과학교육과 개설강좌 수강':'과학교육계열 개설강좌 수강');
    }
    const volunteers=practicum.filter(c=>['volunteer1','volunteer2'].includes(c.key)),schools=practicum.filter(c=>c.key==='schoolPracticum');
    if(volunteers.length&&schools.length){const unknown=[...volunteers,...schools].some(c=>termIndex(c.term)===null);const conflict=volunteers.some(c=>schools.some(s=>s.term===c.term&&termIndex(c.term)!==null));add('practicumTerm','교육봉사·학교현장실습 동시수강 금지',conflict?'deficit':unknown?'unknown':'met','동일 학기 이수 불가. 학기 정보가 없으면 확인 필요입니다.');}
    const trips=home.filter(c=>/^fieldTrip[123]$/.test(c.key));
    if(trips.length>1){const conflict=trips.some((c,i)=>trips.slice(i+1).some(s=>s.term===c.term&&termIndex(c.term)!==null));add('tripTerms','야외답사 1·2·3 동시수강 금지',conflict?'deficit':trips.some(c=>termIndex(c.term)===null)?'unknown':'met','야외답사 과목끼리 같은 학기에 이수할 수 없습니다.');}
    const gp=page('general');
    function pair(keys,rows=ge){const selected=keys.map(k=>rows.find(c=>c.key===k));if(selected.some(c=>!c))return {status:'deficit',rows:[]};if(selected.some(c=>termIndex(c.term)===null))return {status:'unknown',rows:selected};return {status:new Set(selected.map(c=>c.term)).size===1?'met':'deficit',rows:selected};}
    function onePair(variants){const results=variants.map(v=>pair(v));return results.find(r=>r.status==='met')||results.find(r=>r.status==='unknown')||{status:'deficit',rows:[]};}
    const math1=onePair([['math1','math1Practice'],['advancedMath1','advancedMath1Practice']]);
    add('math1','수학 1·연습 동시수강',math1.status,'수학 1+수학연습 1 또는 고급수학 1+고급수학연습 1을 같은 학기에 이수',{source:{file:R.source.file,page:gp}});
    required('writing1','대학 글쓰기 1',['writing1'],ge,gp);
    const writing2=has(ge,'writing2'),essay=home.find(c=>c.key==='scienceEssay');
    add('writing2','대학 글쓰기 2 또는 논술 대체',writing2||essay?'met':'deficit','대학 글쓰기 2 또는 과학논리 및 논술 이수. 대체과목의 학점을 교양으로 추가하지 않습니다.',{source:{file:R.source.file,page:gp}});
    const allForeign=ge.filter(c=>c.generalArea==='외국어'||['englishFoundation','english1','english2','advancedEnglish'].includes(c.key));
    const foreign=allForeign.filter(c=>c.key!=='englishFoundation');
    minimum('foreignCount','외국어 교과목 수',foreign.length,2,'2개 교과목 이상',{unit:'courses',source:{file:R.source.file,page:gp}});
    minimum('foreignCredits','외국어 학점',sum(foreign),cohort.foreignCredits,'PDF 외국어 학점 기준',{source:{file:R.source.file,page:gp}});
    const teps=profile.newTeps;
    if(teps===null||teps===undefined||teps===''||!Number.isFinite(Number(teps))||Number(teps)<0||Number(teps)>600)add('teps','입학 시 New TEPS 기준','unknown','입학 당시 New TEPS 점수(0~600)와 면제·배치 결과를 입력하세요.',{source:{file:R.source.file,page:gp}});
    else if(Number(teps)<=525){
      const englishKey=profile.year>=2025?null:Number(teps)<=297?'english1':Number(teps)<=386?'english1':Number(teps)<=452?'english2':'advancedEnglish';
      const english=englishKey?has(foreign,englishKey):foreign.some(c=>['english1','english2','advancedEnglish'].includes(c.key));
      add('englishCourse','입학 영어 배치에 따른 필수 이수',english?'met':'deficit',englishKey?`${catalog.get(englishKey).name} 이수 필요`:'영어 1개 교과목 필수',{source:{file:R.source.file,page:gp}});
      if(profile.year<=2024&&Number(teps)<=297){const base=allForeign.find(c=>c.key==='englishFoundation'),next=foreign.find(c=>c.key==='english1');const a=termIndex(base?.term),b=termIndex(next?.term);add('englishSequence','기초영어 후 대학영어 1',!base||!next?'deficit':a===null||b===null?'unknown':a<b?'met':'deficit','New TEPS 297 이하: 기초영어를 먼저 수강한 뒤 대학영어 1을 이수',{source:{file:R.source.file,page:gp}});}
    }
    const math2=onePair([['math2','math2Practice'],['advancedMath2','advancedMath2Practice']]);
    function science(subject){const variants=subject==='physics'?(profile.year>=2025?['physics','physics1','advancedPhysics1','basicPhysics1','physics2','advancedPhysics2','basicPhysics2']:['physics1','advancedPhysics1','basicPhysics1']):subject==='chemistry'?(profile.year>=2025?['chemistry','chemistry1','chemistry2']:['chemistry1']):subject==='biology'?(profile.year>=2025?['biology','biology1','biology2']:['biology1']):['earthScience'];return onePair(variants.map(k=>[k,catalog.get(k).lab]));}
    const physics=science('physics'),chemistry=science('chemistry'),biology=science('biology'),earth=science('earthScience');
    const computingRows=ge.filter(c=>c.credits>=3&&(c.key==='computing'||Number(profile.year)>=2023&&['컴퓨팅 기초','컴퓨팅 핵심','컴퓨팅 응용'].includes(c.generalArea)&&proof(c.areaApproval)&&!catalog.get(c.key)?.isAreaPlaceholder));
    for(const c of ge.filter(c=>['basicPhysics1','basicPhysics2'].includes(c.key)))manual(`basicPhysics:${c.id}`,'물리의 기본 대체 자격',confirmations.basicPhysicsEligibility,'고교 물리 2 미이수 등 PDF의 대체 자격을 확인해야 합니다.',gp);
    if(profile.year>=2025){
      for(const [key,name,result] of [['physics','물리 이론·실험',physics],['chemistry','화학 이론·실험',chemistry],['biology','생물 이론·실험',biology]])add(key,name,result.status,'지정된 이론 및 실험을 같은 학기에 이수',{source:{file:R.source.file,page:gp}});
      const computingChoices=[...new Map(computingRows.map(c=>[c.key==='computing'?'computing':c.generalArea,c])).values()];
      const options=[math2,earth,...computingChoices.map(c=>({status:'met',rows:[c]}))];
      const met=options.filter(o=>o.status==='met');const maybe=options.filter(o=>o.status==='unknown');
      add('scienceChoices','수학·지구과학·컴퓨팅 중 택 2',met.length>=2?'met':met.length+maybe.length>=2?'unknown':'deficit',`완료 ${met.length}개 / 2개 선택`,{source:{file:R.source.file,page:gp}});
      minimum('newScienceChoiceCredits','선택 수학·지구과학·컴퓨팅 학점',sum([...new Map(met.flatMap(o=>o.rows).map(c=>[c.id,c])).values()]),6,'원문 6~7학점 기준의 최저 6학점',{source:{file:R.source.file,page:gp}});
      const areaRows=ge.filter(c=>R.newGeneralAreas.includes(c.generalArea));
      minimum('newWorldCredits','지성의 열쇠 학점',sum(areaRows),9,'',{source:{file:R.source.file,page:gp}});
      minimum('newWorldAreas','지성의 열쇠 영역 수',new Set(areaRows.map(c=>c.generalArea)).size,3,'4개 영역 중 3개 영역 이상',{unit:'areas',source:{file:R.source.file,page:gp}});
      minimum('veritas','베리타스 학점',sum(ge.filter(c=>c.generalArea==='베리타스')),3,'',{source:{file:R.source.file,page:gp}});
    }else{
      const options=[math2,physics,chemistry,biology,earth,{status:computingRows.length?'met':'deficit',rows:computingRows.slice(0,1)}],met=options.filter(o=>o.status==='met'),maybe=options.filter(o=>o.status==='unknown');
      add('scienceChoices','과학적 사고와 실험 4개 선택',met.length>=4?'met':met.length+maybe.length>=4?'unknown':'deficit',`완료 ${met.length}개 / 4개 선택. 이론·실험 및 수학·연습 동시수강 포함`,{source:{file:R.source.file,page:gp}});
      minimum('scienceCredits','선택 과학·수학·컴퓨팅 학점',sum([...new Map(met.flatMap(o=>o.rows).map(c=>[c.id,c])).values()]),14,'원문 14(16)학점 표기: 선택한 4과목과 실험 구성에 따른 학점',{source:{file:R.source.file,page:gp}});
      for(const [i,areas] of [['arts',['언어와 문학','문화와 예술']],['history',['역사와 철학']],['society',['정치와 경제','인간과 사회']],['nature',['자연과 기술','생명과 환경']]])minimum(`world:${i}`,`학문의 세계: ${areas.join(' / ')}`,sum(ge.filter(c=>areas.includes(c.generalArea))),3,'',{source:{file:R.source.file,page:gp}});
      const recommended=ge.filter(c=>['언어와 문학','문화와 예술','역사와 철학'].includes(c.generalArea)&&(c.courseType==='교양(권장과목)'||proof(c.recommendedApproval)));
      add('recommended','학문의 세계 권장과목 이수',recommended.length?'met':'deficit',recommended.length?'이수':'미이수',{source:{file:R.source.file,page:gp}});
      if(profile.computingExempt)manual('computingExemption','컴퓨팅 면제 후 대체 3학점',confirmations.computingExemption,'면제 승인 및 학문의 기초 대체 3학점 배분은 별도 확인 대상입니다.',gp);
    }
    minimum('pe','체육 영역 학점',sum(ge.filter(c=>c.generalArea==='체육')),cohort.peCredits,'',{source:{file:R.source.file,page:gp}});
    for(const c of ge.filter(c=>catalog.get(c.key)?.lab||/Practice$/.test(c.key||''))){
      if(termIndex(c.term)===null)add(`term:${c.id}`,`${c.name} 수강 학기`,'unknown','동시수강 검사를 위해 정규학기(예: 2026-1)를 입력해야 합니다.',{source:{file:R.source.file,page:gp}});
      const lab=catalog.get(c.key)?.lab;
      if(lab){const result=pair([c.key,lab]);add(`lab:${c.id}`,`${c.name} 실험 동시수강`,result.status,'이론과 해당 실험을 같은 학기에 수강해야 합니다.',{source:{file:R.source.file,page:gp}});}
      if(/Practice$/.test(c.key||'')){const result=pair([c.key.replace(/Practice$/,''),c.key]);add(`practice:${c.id}`,`${c.name} 이론 동시수강`,result.status,'수학 이론과 연습은 같은 학기에 수강해야 합니다.',{source:{file:R.source.file,page:gp}});}
    }
    if(cohort.englishTaughtCredits){minimum('englishTaught','영어진행강좌 학점',sum(effective.filter(c=>c.englishTaught===true)),9,'',{source:{file:R.source.file,page:gp}});minimum('englishTaughtMajor','영어진행 전공강좌 학점',sum(home.filter(c=>c.englishTaught===true)),3,'',{source:{file:R.source.file,page:gp}});}
    for(const issue of R.issues.filter(i=>i.years.includes(Number(profile.year))&&i.id!=='commonScienceInterpretation'))manual(issue.id,issue.id==='ge2020Conflict'?'교양 본문·각주 충돌 확인':issue.id==='englishTaughtPolicy'?'영어진행강좌 의무 적용 확인':'학교·사범대·교원자격 추가요건 확인',confirmations[issue.id],issue.text,issue.pages[0]);
    function events(id,label,terms){const values=Array.isArray(terms)?terms:[];const nums=[...new Set(values.map(t=>/^\d{4}-[12]$/.test(String(t))?termIndex(t):null).filter(t=>t!==null))].sort((a,b)=>a-b);const good=nums.some((a,i)=>nums.slice(i+1).some(b=>b-a>=2));add(id,label,good?'met':values.length>=2&&values.some(t=>!/^\d{4}-[12]$/.test(String(t)))?'unknown':'deficit','서로 연속하지 않는 정규학기의 인정 기록 2회가 필요합니다.',{source:{file:R.source.file,page:1}});}
    events('aptitude','교직 적성·인성검사 2회',input.events?.aptitudeTerms);
    events('firstAid','응급처치교육 2회',input.events?.firstAidTerms);
    {
      const policy=R.genderEducation,values=Array.isArray(input.events?.genderEducationTerms)?input.events.genderEducationTerms:[];
      const valid=[...new Set(values.filter(t=>/^\d{4}-[12]$/.test(String(t))&&Number(String(t).slice(0,4))>=Math.max(Number(profile.year),policy.earliestTrainingYear)))];
      const exception=proof(confirmations.genderEducationAnnualException);
      const count=exception?valid.length:new Set(valid.map(t=>t.slice(0,4))).size;
      const target=genderEducationCount(profile),malformed=values.some(t=>!/^\d{4}-[12]$/.test(String(t)));
      const detail=`${count} / ${target}회. 인권·성평등교육과 성인지교육 특강을 모두 이수한 기록을 연 1회까지 인정합니다.`;
      add('genderEducation',`성인지교육 ${target}회`,count>=target?'met':malformed?'unknown':'deficit',detail,{current:count,target,unit:'times',source:policy.source});
      if(Number(profile.year)===2020&&typeof profile.completedTwoTermsBy2020!=='boolean')add('genderEducationLegacy','성인지교육 적용 횟수','unknown','2020학년도 2학기까지 정규학기 2개 이상을 이수했는지 나의 정보에서 선택해 주세요. 미충족자는 4회가 필요합니다.',{source:policy.source});
    }
    for(const [id,label] of graduationProcedures){if(id==='multiMajorAuditRequest'&&!multi)continue;const done=procedureCompleted(confirmations[id]);add(id,label,done?'met':'unknown',done?'완료했어요.':'나의 정보에서 완료한 항목을 체크해 주세요.',{manual:true,source:{file:R.source.file,page:1}});}
    for(const p of approvedPrograms){
      const rows=assigned(p.id),pr=page('commonScience');
      const progress=programProgress.find(row=>row.id===p.id);
      if(p.autoRule){
        checks.push(...P.checks(p,rows,assigned(p.id,active),{useSemesterTypes:true,allPassed:effective,allActive:active,allocations:allocation}));
        avg(`program:${p.id}:gpa`,`${p.name} 평점`,assigned(p.id,active),p.autoRule.minimumGpa||2);
        continue;
      }
      for(const [key,label] of [['required','전공필수'],['elective','전공선택']])if(progress.classified&&Number.isFinite(progress[key].target))minimum(`program:${p.id}:${key}Credits`,`${p.name} ${label} 학점`,progress[key].current,progress[key].target,'',{source:p.ruleSource?{url:p.ruleSource}:{file:R.source.file,page:pr}});
      if(p.type==='commonScience'){
        minimum(`program:${p.id}:credits`,'공통과학 교직연합전공 학점',sum(rows),50,'',{source:{file:R.source.file,page:pr}});
        avg(`program:${p.id}:gpa`,'통합과학 전공 평점',assigned(p.id,active),R.commonScience.gpa,pr);avg(`program:${p.id}:teachingGpa`,'통합과학 교직 평점',active.filter(c=>c.category==='교직'),2.4,pr);
        required(`program:${p.id}:required`,'공통과학 필수 교과목',R.commonScience.requiredKeys,rows,pr);
        for(const [area,codes] of Object.entries(R.commonScience.requiredOptions))add(`program:${p.id}:option:${area}`,`통합과학 ${area} 선택필수`,rows.some(c=>codes.includes(c.code)||codes.includes(c.key))?'met':'deficit',codes.map(code=>R.catalog.find(c=>c.code===code)?.name||code).join(' / '),{source:{url:R.departmentUpdates.url,postId:'10345'}});
        const overlaps=rows.filter(c=>allocation.get(c.id)?.has('home'));
        add(`program:${p.id}:overlap`,'통합과학 주전공 중복인정',sum(overlaps)<=R.commonScience.overlapHomeCredits?'met':'deficit',`${sum(overlaps)} / ${R.commonScience.overlapHomeCredits}`,{source:{url:R.departmentUpdates.url,postId:'10345'}});
        const pedagogy=rows.filter(c=>['scienceEducation','commonScienceInquiry','scienceEssay'].includes(c.key));
        const otherFields=rows.filter(c=>pedagogy.includes(c)||['physics','chemistry','biology'].includes(catalog.get(c.key)?.area)||['generalPhysics2','generalChemistry2','generalBiology2'].includes(c.key));
        minimum(`program:${p.id}:otherFields`,'통합과학 지구과학 외 분야 학점',sum(otherFields),R.commonScience.otherFieldCredits);
        minimum(`program:${p.id}:pedagogy`,'통합과학 교과교육 학점',sum(pedagogy),R.commonScience.pedagogyCredits);
        const basic=rows.filter(c=>Array.isArray(c.basicFields)&&c.basicFields.length===1&&proof(c.basicMappingApproval));
        minimum(`program:${p.id}:basicCredits`,'통합과학 기본이수 학점',sum(basic),R.commonScience.basicCredits);
        for(const [area,variants] of [['physics',[['physics1','physicsLab1'],['advancedPhysics1','physicsLab1'],['advancedPhysics2','physicsLab2']]],['chemistry',[['chemistry1','chemistryLab1'],['advancedChemistry1','chemistryLab1'],['advancedChemistry2','chemistryLab2']]],['biology',[['biology1','biologyLab1']]]]){
          const met=variants.some(keys=>keys.every(key=>has(ge,key)));
          add(`program:${p.id}:foundation:${area}`,'통합과학 '+({physics:'물리',chemistry:'화학',biology:'생물'})[area]+' 일반과학 선수과목',met?'met':'deficit','미이수: '+variants.map(keys=>keys.map(k=>catalog.get(k).name).join(' + ')).join(' / '));
        }
        for(const [area,count] of Object.entries(R.commonScience.basicFields)){
          const mapped=rows.filter(c=>Array.isArray(c.basicFields)&&c.basicFields.length===1&&c.basicFields[0]===area&&proof(c.basicMappingApproval));
          add(`program:${p.id}:basic:${area}`,`공통과학 기본이수분야 ${area}`,mapped.length>=count?'met':'unknown',`승인 매핑 ${mapped.length}개 / 필요 ${count}개. 주전공인 지구과학 분야는 제외`,{source:{file:R.source.file,page:pr}});
        }
        manual(`program:${p.id}:interpretation`,'공통과학 50학점 구성·중복·기본이수 확인',p.confirmations?.interpretation,R.issues.find(i=>i.id==='commonScienceInterpretation').text,pr);
        manual(`program:${p.id}:essay`,'공통과학 논술과목 중복인정 확인',p.confirmations?.essay,'주전공 교과논술과목의 이수 및 공통과학 논술 인정 여부를 확인하세요.',pr);
      }else{
        const historical=p.type==='designed'&&termIndex(p.approvalTerm)<termIndex('2022-1');
        const baseline=historical?null:R.universitySupplement.minimumCredits[p.type];
        if(Number.isFinite(p.minimumCredits)&&p.minimumCredits>0){minimum(`program:${p.id}:credits`,`${p.name} 이수학점`,sum(rows),p.minimumCredits,'학과별 검증된 기준을 입력해야 합니다.',{source:p.ruleSource?{url:p.ruleSource}:supplement});if(baseline!==null&&p.minimumCredits<baseline)add(`program:${p.id}:minimum`,'학교 공통 최소학점과 충돌','deficit',`해당 유형 공통 최소 ${baseline}학점보다 작은 기준을 입력했습니다.`,{source:supplement});}
        else if(baseline!==null)minimum(`program:${p.id}:baseline`,`${p.name} 학교 공통 최소학점`,sum(rows),baseline,'이 최소학점만 채워도 대상 전공을 이수한 것으로 판정하지 않습니다.',{source:supplement});
        else add(`program:${p.id}:historical`,'2022 이전 학생설계전공 규정','unknown','승인 당시 33학점 등 종전 이수규정과 경과조치를 확인하고 직접 기준을 등록해야 합니다.');
        avg(`program:${p.id}:gpa`,`${p.name} 평점`,assigned(p.id,active),Number.isFinite(p.minimumGpa)?Math.max(2,p.minimumGpa):2);
        const names=Array.isArray(p.requiredCourses)?p.requiredCourses:[];
        const missing=names.filter(n=>!rows.some(c=>norm(c.name)===norm(n)||c.key===n||(identify({name:n})!==null&&c.key===identify({name:n}))));
        if(names.length)add(`program:${p.id}:required`,`${p.name} 필수과목`,missing.length?'deficit':'met',missing.length?`미이수: ${missing.join(', ')}`:'등록된 필수과목 이수 확인');
        const complete=p.rulesVerified===true&&typeof p.ruleSource==='string'&&/^https:\/\//.test(p.ruleSource)&&Number.isFinite(p.minimumCredits)&&p.minimumCredits>0&&(names.length>0||p.noRequiredCoursesConfirmed===true);
        add(`program:${p.id}:rules`,`${p.name} 대상 학과 규정 확인`,complete?'met':'unknown','PDF는 복수전공·부전공 요건을 해당 학과에 문의하도록 합니다. 학번·승인시기별 최소학점·필수과목·영역별 요건·전공선택 인정·논문/시험을 검증한 규정과 출처가 필요합니다.',{source:{file:R.source.file,page:pr}});
        manual(`program:${p.id}:additional`,`${p.name} 세부요건·논문·인정과목 확인`,p.confirmations?.additional,'자동 모델에 없는 해당 전공의 영역별 학점·졸업과제·인정과목 상한·선후수 등 모든 추가요건을 확인하세요.',pr);
      }
    }
    if(profile.sampleData===true)add('sampleData','실제 성적 입력 여부','unknown','샘플 데이터는 실제 졸업요건 충족 판정에 사용할 수 없습니다.',{source:{file:R.source.file,page:1}});
    const deficits=checks.filter(c=>c.status==='deficit'),unknown=checks.filter(c=>c.status==='unknown');
    const verdict=unknown.length?'review':deficits.length?'shortfall':'met';
    return {version:R.version,cohort:cohort.id,verdict,eligible:verdict==='review'?null:verdict==='met',formalGraduationDecision:false,checks,summary:{englishTaughtCredits:sum(effective.filter(c=>c.englishTaught===true)),englishTaughtMajorCredits:sum(home.filter(c=>c.englishTaught===true)),totalCredits:sum(effective),earnedCredits:sum(passed),totalTarget:totalTarget.credits,totalTargetComplete:totalTarget.complete,programGpas,programProgress,homeRequired,homeElective,generalCredits:sum(ge),generalTarget:cohort.generalCredits,majorCredits:sum(home),majorTarget:multi?52:60,teachingCredits:sum(teaching),teachingTarget:12+4+cohort.literacyCredits,overallGpa:overall,majorGpa,teachingGpa,deficits:deficits.length,unknown:unknown.length,met:checks.filter(c=>c.status==='met').length,activeCourses:active.length,approvedPrograms:approvedPrograms.length},source:R.source};
  }
  return {evaluate,identify,termIndex,genderEducationCount,graduationCreditTarget,splitProgramCredits,formatGpa,isMajorCreditCourse,graduationProcedures,procedureCompleted,points,catalog:R.catalog,rules:R};
});
