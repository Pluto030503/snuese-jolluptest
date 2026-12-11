(function(root){
 'use strict';
 // Official seasonal teaching periods override the regular academic semester.
 // Source (checked 2026-12-10): https://snu.ac.kr/academics/resources/calendar
 const formatter=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
 function currentTerm(now=new Date(),data=root.SNUAcademicCalendarData){
  const parts=Object.fromEntries(formatter.formatToParts(now).map(p=>[p.type,p.value]));
  const calendarYear=Number(parts.year),month=Number(parts.month);
  const day=`${parts.year}-${parts.month}-${parts.day}`;
  const period=data?.periods?.find(p=>p.start<=day&&day<=p.end);
  const year=period?period.year:month<3?calendarYear-1:calendarYear;
  const semester=period?period.semester:month>=3&&month<9?'1':'2';
  const semesterLabel=({'1':'1학기','2':'2학기',summer:'여름계절',winter:'겨울계절'})[semester];
  return {year,semester,semesterLabel,label:`${year}학년도 ${semesterLabel}`};
 }
 const api={currentTerm};
 root.AcademicCalendar=api;
 if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
