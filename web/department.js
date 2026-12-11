(function(root){
 'use strict';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const weekdays=['월','화','수','목','금','토','일'];
 const time=m=>`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
 function layout(items){
  const meetings=items.flatMap((course,index)=>(course.meetings||[]).map(meeting=>({...meeting,course,index})));
  const valid=meetings.filter(m=>Number.isInteger(m.day)&&m.day>=0&&m.day<=6&&Number.isFinite(m.start)&&Number.isFinite(m.end)&&m.start<m.end);
  const result=[];
  for(let day=0;day<7;day++){
   let cluster=[],ends=[],until=-1;
   const flush=()=>{for(const m of cluster)result.push({...m,lanes:ends.length});cluster=[];ends=[];};
   for(const m of valid.filter(m=>m.day===day).sort((a,b)=>a.start-b.start||a.end-b.end)){
    if(cluster.length&&m.start>=until)flush();
    let lane=ends.findIndex(end=>end<=m.start);if(lane<0)lane=ends.length;
    ends[lane]=m.end;cluster.push({...m,lane});until=Math.max(cluster.length===1?m.end:until,m.end);
   }
   flush();
  }
  return result;
 }
 function timetable(term,data,{compact=false}={}){
  const record=data?.semesters?.[`${term.year}-${term.semester}`];
  if(!record)return '<p class="empty-copy">이번 학기 수강편람을 준비하고 있어요.</p>';
  const items=record.items||[];
  if(!items.length)return '<p class="empty-copy">이번 학기에 개설된 학부 전공필수 과목이 없어요.</p>';
  const arranged=layout(items),days=Math.max(5,...arranged.map(m=>m.day+1));
  const axis=Array.from({length:11},(_,i)=>`<span style="top:${i*10}%">${time(540+i*60)}</span>`).join('');
  const columns=weekdays.slice(0,days).map((day,index)=>`<div class="department-day" role="cell" aria-label="${day}요일">${arranged.filter(m=>m.day===index&&m.end>540&&m.start<1140).map(m=>{
   const start=Math.max(540,m.start),end=Math.min(1140,m.end),title=`${m.course.name} · ${m.course.professor||'교수 미정'} · ${time(m.start)}~${time(m.end)} · ${m.room||'강의실 미정'}`;
   return `<article class="department-class" style="top:${(start-540)/6}%;height:${(end-start)/6}%;left:calc(${m.lane/m.lanes*100}% + 3px);width:calc(${100/m.lanes}% - 6px)" title="${esc(title)}"><strong>${esc(m.course.name)}</strong><span class="department-class-meta">${esc(m.course.professor||'교수 미정')}</span><span class="department-class-meta">${time(m.start)}~${time(m.end)}</span><span class="department-class-meta">${esc(m.room||'강의실 미정')}</span></article>`;
  }).join('')}</div>`).join('');
  const unusual=items.filter(c=>c.needsReview||(c.meetings||[]).some(m=>m.start<540||m.end>1140));
  return `<div class="department-timetable-scroll" tabindex="0" role="region" aria-label="전공필수 시간표 · 가로로 스크롤할 수 있어요"><div class="department-timetable" data-density="${compact?'compact':'comfortable'}" role="table" aria-label="${esc(term.label)} 학부 전공필수 시간표" style="--day-count:${days}"><div class="department-week-head" role="row"><span role="columnheader">시간</span>${weekdays.slice(0,days).map(d=>`<strong role="columnheader">${d}</strong>`).join('')}</div><div class="department-week-body" role="row"><div class="department-time-axis" role="cell">${axis}</div>${columns}</div></div></div>${unusual.length?`<ul class="department-unscheduled">${unusual.map(c=>`<li><strong>${esc(c.name)}</strong> · ${esc(c.schedule||'시간 미정')}</li>`).join('')}</ul>`:''}<details class="department-course-times"><summary>과목별 시간 보기</summary><ul>${items.map(c=>`<li><strong>${esc(c.name)}</strong><span>${esc(c.professor||'교수 미정')} · ${esc(c.schedule||'시간 미정')} · ${esc(c.rooms||'강의실 미정')}</span></li>`).join('')}</ul></details>`;
 }
 function view(_state,H,{faculty=root.SNUDepartmentFaculty,data=root.SNUDepartmentTimetable,term=root.AcademicCalendar.currentTerm(),compact=false}={}){
  const professors=faculty?.professors||[];
  const cards=professors.map(p=>`<article class="professor-card"><h3>${esc(p.name)} 교수님</h3><dl>${[['전공',p.specialty],['주소',p.address],['연락처',p.phone],['이메일',p.email]].map(([label,value])=>`<div><dt>${label}</dt><dd>${label==='이메일'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)?`<a href="mailto:${esc(value)}">${esc(value)}</a>`:esc(value||'미기재')}</dd></div>`).join('')}</dl></article>`).join('');
  return H.heading('지학과 소개')+`<section class="panel department-faculty"><div class="panel-head"><h2>교수진</h2><a class="text-button" href="https://earthedu.snu.ac.kr/%EA%B5%90%EC%88%98%EC%A7%84-%EB%AA%A9%EB%A1%9D/" target="_blank" rel="noopener">학과 홈페이지</a></div><div class="panel-body professor-grid">${cards||'<p class="empty-copy">교수진 정보를 준비하고 있어요.</p>'}</div></section><section class="panel department-schedule"><div class="panel-head"><h2>학부 전공필수 시간표</h2><span>${esc(term.label)}</span></div><div class="panel-body">${timetable(term,data,{compact})}</div></section>`;
 }
 root.DepartmentIntro={view,timetable,layout};
 if(typeof module==='object'&&module.exports)module.exports=root.DepartmentIntro;
})(globalThis);
