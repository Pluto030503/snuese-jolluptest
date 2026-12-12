(function(root){
 'use strict';
 const P=root.ProgramRules||(typeof require==='function'?require('./program-rules.js'):null);
 const norm=s=>String(s??'').normalize('NFKC').replace(/\(공유\)|[\s·ㆍ():：._-]/g,'').toLowerCase();
 const grades=['A+','A0','A-','B+','B0','B-','C+','C0','C-','D+','D0','D-','F','S','U'];
 const types=['교양','교양(권장과목)','전공선택','전공필수','교직','일반선택'];
 const codePattern='[A-Z]?\\d{2,4}\\.\\d{3,6}[A-Z]?';
 const termName={'1학기':'1','2학기':'2','여름학기':'summer','겨울학기':'winter','여름계절':'summer','겨울계절':'winter'};
 const cache=new Map(),loadedAt=new Map(),inflight=new Map();
 const normalizedRows=new WeakMap(),nameOrder=new Intl.Collator('ko'),codeOrder=new Intl.Collator();
 function rowKey(row){
  let value=normalizedRows.get(row);
  // Recheck raw fields so edits or reused arrays never leave stale search keys.
  if(!value||value.name!==row.name||value.code!==row.code){value={name:row.name,code:row.code,nameKey:norm(row.name),codeKey:norm(row.code)};normalizedRows.set(row,value);}
  return value;
 }
 function category(type){return type.startsWith('교양')?'교양':type.startsWith('전공')?'전공':type==='교직'?'교직':'일반선택';}
 function courseType(c){return c.courseType||({'전공':'전공선택','교양':'교양','교직':'교직','일반선택':'일반선택'})[c.category]||'일반선택';}
 // 성적증명서의 '일선'은 일반선택으로 보관하며 전공·교양으로 재분류하지 않는다.
 function normalizeType(raw){const t=String(raw||'').normalize('NFKC').replace(/\s/g,'');return ({교양:'교양',전필:'전공필수',전선:'전공선택',전공:'전공선택',교직:'교직',일선:'일반선택',일반선택:'일반선택'})[t]||'일반선택';}
 function lines(page){
  if(!page.items?.length)return String(page.text||'').split('\n');
  const rows=[];
  for(const item of [...page.items].filter(i=>Number.isFinite(i.y)&&Number.isFinite(i.x)).sort((a,b)=>b.y-a.y||a.x-b.x)){
   let row=rows.find(r=>Math.abs(r.y-item.y)<2.5);if(!row){row={y:item.y,items:[]};rows.push(row);}row.items.push(item);
  }
  return rows.sort((a,b)=>b.y-a.y).map(r=>r.items.sort((a,b)=>a.x-b.x).map(i=>i.str).join(' '));
 }
 function parse(pages){
  const courses=[],unread=[],seen=new Set();
  const re=new RegExp('^(20\\d{2})\\s*(1학기|2학기|여름학기|겨울학기|여름계절|겨울계절)\\s*('+codePattern+')\\s+(\\d{3})\\s+(\\d+(?:\\.\\d+)?)\\s+(A[+0-]|B[+0-]|C[+0-]|D[+0-]|F|S|U|※|미확정|미입력)\\s+(.+)$');
  for(const page of pages)for(const raw of lines(page)){
   const line=raw.replace(/\s+/g,' ').trim();if(!/^20\d{2}\s*(?:[12]학기|여름|겨울)/.test(line))continue;
   const m=line.match(re);if(!m){unread.push({page:page.page,line});continue;}
   const [,year,semester,code,subtitle,credit,mark,tail]=m;
   const parts=tail.match(/^(?:(주전공|복수전공|부전공|연합전공|연계전공)\s*)?(교양|전필|전선|교직|일선|일반선택|전공)\s+([NY])\s+(.*)$/);
   const name=tail.includes('학기성적')?tail.split('학기성적').slice(1).join('학기성적').trim():null;
   if(!parts||!name||!Number.isFinite(Number(credit))||Number(credit)<=0||Number(credit)>6){unread.push({page:page.page,line});continue;}
   const term=year+'-'+termName[semester],key=term+'|'+code+'|'+subtitle;
   if(seen.has(key)){unread.push({page:page.page,line});continue;}seen.add(key);
   const type=normalizeType(parts[2]),pending=!grades.includes(mark);
   courses.push({id:'transcript-'+term+'-'+code+'-'+subtitle,name,code,subtitle,term,credits:Number(credit),grade:pending?'':mark,pending,
    courseType:type,category:category(type),transcriptMajor:parts[1]||'',transcriptRetake:parts[3]==='Y',
    provider:'unknown',assignments:[],englishTaught:null,transcriptKey:key});
  }
  if(!courses.length)throw new Error('성적 표를 읽지 못했어요. 개인별 성적내역 PDF인지 확인해 주세요.');
  // Fail closed: a partially understood document must not silently drop course rows.
  if(unread.length)throw new Error(`${unread.length}개 행을 읽지 못했어요. 해당 PDF의 표 형식을 확인해 주세요.`);
  return {courses,semesters:[...new Set(courses.map(c=>c.term))],pending:courses.filter(c=>c.pending).length};
 }
 async function load(term){
  if(cache.has(term)&&Date.now()-(loadedAt.get(term)||0)<900000)return cache.get(term);
  if(!/^20\d{2}-(1|2|summer|winter)$/.test(term))return [];
  if(!inflight.has(term))inflight.set(term,(async()=>{
   const response=await fetch('./data/courses/'+term+'.json',typeof AbortSignal!=='undefined'&&AbortSignal.timeout?{signal:AbortSignal.timeout(15000)}:{});
   if(response.status===404)return [];
   if(!response.ok)throw new Error('해당 학기의 수강편람을 불러오지 못했어요. 다시 시도해 주세요.');
   const data=await response.json();if(data.term!==term||!Array.isArray(data.items))throw new Error('수강편람 데이터 형식을 확인해 주세요.');
   cache.set(term,data.items);loadedAt.set(term,Date.now());return data.items;
  })().catch(error=>{if(cache.has(term))return cache.get(term);throw error;}).finally(()=>inflight.delete(term)));
  return inflight.get(term);
 }
 function find(c,rows){
  const code=norm(c.code),name=norm(c.name);
  const exact=c.code?rows.filter(r=>rowKey(r).codeKey===code):[];
  return (exact.length?exact:rows.filter(r=>rowKey(r).nameKey===name)).map(r=>({...r}));
 }
 function search(rows,prefix){
  const query=norm(prefix);if(!query)return [];
  const seen=new Set();return rows.filter(r=>{
   const value=rowKey(r);if(!value.nameKey.startsWith(query))return false;
   const key=value.codeKey+'|'+value.nameKey;if(seen.has(key))return false;seen.add(key);return true;
  }).sort((a,b)=>nameOrder.compare(a.name,b.name)||codeOrder.compare(a.code,b.code));
 }
 function areaMetadata(c,year){
  const m=root.SNUCourseMetadata?.items?.[c.code];if(!m)return {};
  const recent=Number(year)>=2025,area=recent?(Number(c.term?.slice(0,4))>=2026?m.area2026:m.area2025):m.legacyArea;
  const top=recent?(Number(c.term?.slice(0,4))>=2026?m.top2026:m.top2025):m.legacyTop;
  return {generalArea:top==='베리타스'?'베리타스':area||'',areaSource:root.SNUCourseMetadata.source,recommendedByComparison:!recent&&m.recommendedLegacy};
 }
 function applyOffering(c,id,programs=[]){
  const option=(c.offerings||[]).find(o=>o.id===id),next={...c,offeringId:option?.id||'',professor:option?.professor||''};
  const candidates=option?[option]:c.offerings||[];
  const identities=candidates.map(o=>o.code&&o.name&&o.department?{code:o.code,name:o.name,department:o.department,category:normalizeType(o.category)}:null);
  if(identities.length&&identities.every(value=>value&&JSON.stringify(value)===JSON.stringify(identities[0])))next.catalogIdentity=identities[0];else delete next.catalogIdentity;
  if(option){next.lectureLanguage=option.language||null;next.englishTaught=option.language==='영어'?true:option.language==='한국어'?false:null;next.offeringDepartment=option.department;
   const owners=P?P.departmentOwners(option.department,programs):[],program=owners.length===1?owners[0]:null;
   if(option.department)next.provider=option.department==='지구과학교육과'?'earth':program?program.id:'other';
  }
  else{const languages=new Set((c.offerings||[]).map(o=>o.language));next.lectureLanguage=languages.size===1?[...languages][0]||null:null;next.englishTaught=languages.size===1?(languages.has('영어')?true:languages.has('한국어')?false:null):null;}
  if(c.englishTaughtOverride===true||c.transcriptOverrides?.englishTaught===true)next.englishTaught=c.englishTaught;
  const recommended=option?option.recommended:(c.offerings||[]).length>0&&(c.offerings||[]).every(o=>o.recommended);
  if(next.category==='교양'&&!next.transcriptOverrides?.courseType){
   if(recommended){next.courseType='교양(권장과목)';next.recommendedApproval={status:'confirmed',evidence:'해당 학기 공식 강좌 목록의 권장과목 표시'};}
   else if(next.recommendedApproval?.evidence==='해당 학기 공식 강좌 목록의 권장과목 표시'){delete next.recommendedApproval;next.courseType='교양';}
  }
  return P?P.linkCourse(next,programs):next;
 }
 function setEnglishTaught(course,value){
  return {...course,englishTaught:value==='yes',englishTaughtOverride:true,
   ...(course.transcriptKey?{transcriptOverrides:{...course.transcriptOverrides,englishTaught:true}}:{})};
 }
 async function enrichOne(c,year,programs=[]){
  const options=find(c,await load(c.term)),meta=areaMetadata(c,year);
  let next={...c,...meta,catalogAffiliationVersion:1,offerings:options.map(({id,section,professor,department,language,credits,recommended,college,code,name,category})=>({id,section,professor,department,language,credits,recommended,college,code,name,category}))};
  const departments=[...new Set(options.map(o=>o.department))];
  if(departments.length===1){
   const department=departments[0],owners=P?P.departmentOwners(department,programs):[],program=owners.length===1?owners[0]:null;
   next.provider=department==='지구과학교육과'?'earth':program?program.id:'other';next.offeringDepartment=department;
  }
  next=applyOffering(next,options.some(o=>o.id===c.offeringId)?c.offeringId:options.length===1?options[0].id:'',programs);
  const recommended=options.length>0&&options.every(o=>o.recommended);
  if(c.category==='교양'&&recommended){next.courseType='교양(권장과목)';next.recommendedApproval={status:'confirmed',evidence:'해당 학기 공식 강좌 목록의 권장과목 표시'};}
  // The comparison table is a fallback for coverage, not proof of semester-specific recommendation.
  return P?P.linkCourse(next,programs.map(p=>P.hydrate(p,{year}))):next;
 }
 async function enrich(courses,year,programs=[]){
  // Sequential terms keep resource use bounded; requests within one term share the cache.
  const out=[];for(const c of courses)out.push(await enrichOne(c,year,programs));return out;
 }
 async function refreshProgramCourses(courses,year,programs=[]){
  if(!programs.length)return courses;
  const out=[],deadline=Date.now()+20000;
  for(const course of courses){
   if(Date.now()>=deadline||!course||!['전공','일반선택','교양'].includes(course.category)||course.catalogAffiliationVersion===1){out.push(course);continue;}
   try{const next=await enrichOne(course,year,programs);out.push(next.offerings.length?next:course);}catch{out.push(course);}
  }
  return out;
 }
 function merge(existing,incoming){
  const rows=existing.map(c=>({...c}));let added=0,updated=0;
  for(const fresh of incoming){
   let index=rows.findIndex(c=>(fresh.transcriptKey&&c.transcriptKey===fresh.transcriptKey)||(!c.transcriptKey&&c.term===fresh.term&&norm(c.code)===norm(fresh.code)&&norm(c.name)===norm(fresh.name)&&(!c.subtitle||c.subtitle===fresh.subtitle)));
   // PDF subnumbers and app lecture sections can differ for the same semester subject.
   if(index<0&&fresh.code&&incoming.filter(c=>c.term===fresh.term&&norm(c.code)===norm(fresh.code)).length===1){const sameCourse=rows.map((c,i)=>({c,i})).filter(({c})=>c.term===fresh.term&&norm(c.code)===norm(fresh.code)&&norm(c.name)===norm(fresh.name));if(sameCourse.length===1)index=sameCourse[0].i;}
   if(index<0)index=rows.findIndex(c=>!c.term&&norm(c.name)===norm(fresh.name)&&c.credits===fresh.credits&&c.grade===fresh.grade);
   if(index<0){rows.push(fresh);added++;continue;}
   const old=rows[index],overrides=old.transcriptOverrides||{};
   const next={...old,...fresh,id:old.id,transcriptOverrides:overrides};
   if(old.assignmentMode==='manual'||old.assignments?.length&&old.assignmentMode!=='automatic'){next.assignments=old.assignments;next.assignmentMode=old.assignmentMode;}
   for(const key of Object.keys(overrides))if(overrides[key])next[key]=old[key];
   if(overrides.offeringId||old.offeringId&&fresh.offerings?.some(o=>o.id===old.offeringId))Object.assign(next,applyOffering(next,old.offeringId));
   rows[index]=next;updated++;
  }
  return {courses:rows,added,updated};
 }
 const api={parse,lines,load,find,search,enrich,enrichOne,refreshProgramCourses,setEnglishTaught,applyOffering,areaMetadata,merge,category,courseType,normalizeType,grades,types,norm};
 root.Transcript=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
