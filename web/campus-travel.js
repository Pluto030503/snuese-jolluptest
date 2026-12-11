/* Campus routing estimates generated offline; no portal routing requests. */
(function(root){
 'use strict';
 let pending=null,data=null;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 async function load(){
  if(data)return data;
  if(!pending)pending=Promise.all(['buildings','travel-matrix'].map(async name=>{
   const response=await fetch(`data/campus/${name}.json`);if(!response.ok)throw new Error('이동시간 자료를 불러오지 못했습니다.');return response.json();
  })).then(([registry,matrix])=>{
   if(registry.modelId!==matrix.model.id||registry.buildings.length!==matrix.buildingIds.length)throw new Error('건물 목록과 이동시간 자료의 버전이 다릅니다.');
   const byId=new Map(registry.buildings.map(b=>[b.id,b]));data={...matrix,buildings:registry.buildings,byId,index:new Map(matrix.buildingIds.map((id,i)=>[id,i]))};return data;
  }).catch(error=>{pending=null;throw error;});
  return pending;
 }
 function lookup(from,to){
  if(!data)throw new Error('CampusTravel.load()를 먼저 호출하세요.');
  const i=data.index.get(String(from).replace(/동$/,'')),j=data.index.get(String(to).replace(/동$/,''));
  if(i===undefined||j===undefined)return null;
  const seconds=data.seconds[i][j],same=i===j;
  if(seconds===null)return {from:data.buildings[i],to:data.buildings[j],status:'unresolved'};
  return {from:data.byId.get(data.buildingIds[i]),to:data.byId.get(data.buildingIds[j]),status:'uncalibrated_estimate',seconds,meters:data.meters[i][j],outdoorMinutes:seconds/60,
   // Matrix diagonal means no outdoor move. Classroom change still needs allowance.
   classChangeMinutes:same?Math.ceil(data.model.classroomAllowanceSeconds/60):data.classChangeMinutes[i][j],
   planningMinutes:same?Math.ceil(data.model.planningAllowanceSeconds/60):data.planningMinutes[i][j],
   briskMinutes:data.briskMinutes[i][j],relaxedMinutes:data.relaxedMinutes[i][j],flags:data.flags[i][j],modelId:data.model.id};
 }
 function checkTransition(from,to,gapMinutes,mode='planning'){
  const r=lookup(from,to);if(!r||r.status==='unresolved'||!Number.isFinite(gapMinutes))return {status:'unknown',route:r};
  const need=mode==='outdoor'?r.outdoorMinutes:mode==='classroom'?r.classChangeMinutes:r.planningMinutes;
  return {status:gapMinutes<need?'insufficient':'fits_model',requiredMinutes:need,gapMinutes,marginMinutes:gapMinutes-need,route:r,guaranteed:false};
 }
 function panel(){return `<section class="panel campus-panel"><div class="panel-head"><h2>건물 간 이동시간</h2><span class="mini-tag">포털 도보시간 미사용</span></div><div class="panel-body"><p class="campus-intro">관악캠퍼스 건물 번호·지도 표기의 모든 방향별 조합. 보행로·계단·고도차로 계산한 현장 미보정 추정값입니다.</p><form id="campus-route-form"><div class="campus-route-fields"><label class="field">출발 건물<select name="from" id="campus-from" disabled><option>건물 목록 불러오는 중…</option></select></label><button class="secondary-button campus-swap" id="campus-swap" type="button" aria-label="출발 도착 바꾸기">⇄</button><label class="field">도착 건물<select name="to" id="campus-to" disabled><option>건물 목록 불러오는 중…</option></select></label><button class="primary-button" type="submit" id="campus-submit" disabled>이동시간 확인</button></div></form><div id="campus-route-result" aria-live="polite"></div><p class="campus-footnote">실외 이동과 강의실 이동 여유를 구분합니다. 통행 제한·문 개방시간·엘리베이터 대기·비공식 지름길은 확인되지 않았습니다. 수치는 실측값이 아닙니다.</p><p class="campus-attribution">위치: <a href="https://map.snu.ac.kr/" target="_blank" rel="noopener">서울대 공식 캠퍼스맵</a> · 보행로: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors · ODbL</a> · 고도: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Mapzen Terrain Tiles / USGS</a><br><a href="data/campus/building-pairs.csv.gz" download>전체 CSV (gzip)</a> · <a href="data/campus/travel-matrix.json" download>전체 행렬 JSON</a> · <a href="data/campus/buildings.json" download>건물 목록</a> · <a href="data/campus/summary.json" download>계산 기준·품질 요약</a></p></div></section>`;}
 function routeHTML(r){
  if(!r||r.status==='unresolved')return '<p class="campus-warning">이 건물 조합의 이동 경로를 확인할 수 없습니다.</p>';
  const quality=r.flags&1?'출입구 근사 포함':r.flags&2?'출입구와 보행로 연결 근사 포함':'OSM 출입구·보행로 연결 사용';
  return `<div class="campus-route-card"><h3>${esc(r.from.id)}동 → ${esc(r.to.id)}동 <span>모형 추정</span></h3><div class="campus-route-numbers"><div><small>실외 도보</small><strong>${Math.ceil(r.outdoorMinutes)}<span>분</span></strong><small>경로 약 ${r.meters.toLocaleString()}m</small></div><div><small>강의실 이동 가정</small><strong>${r.classChangeMinutes}<span>분</span></strong><small>실외 + 출입·실내 90초</small></div><div><small>계획용 여유 포함</small><strong>${r.planningMinutes}<span>분</span></strong><small>실외 × 1.25 + 2분</small></div></div><p>같은 경로 속도 가정: 빠르게 ${r.briskMinutes}분 / 천천히 ${r.relaxedMinutes}분. ${quality}.</p>${r.flags&4?'<p class="campus-warning">경로에 허가·목적지 등 통행조건이 있는 구간이 포함됩니다.</p>':''}${r.flags&8?'<p class="campus-warning">40m를 넘는 미확인 연결이 포함돼 현장 대조가 우선 필요합니다.</p>':''}${r.flags&32?'<p class="campus-warning">PDF 지도 표기의 위치를 좌표로 변환한 근사점입니다. 실제 동 번호·출입구를 대조해야 합니다.</p>':''}${r.flags&16?'<p class="campus-warning">여러 동 번호가 같은 건물 도형에 겹치는 지점입니다. 실제 연결통로를 확인해야 합니다.</p>':''}${r.from.id===r.to.id?'<p>같은 동의 실외 이동은 0분입니다. 층·강의실 사이 이동시간은 별도로 확인하세요.</p>':''}</div>`;
 }
 function bind(){
  const form=document.getElementById('campus-route-form');if(!form)return;
  const result=document.getElementById('campus-route-result');
  const show=()=>{result.innerHTML=routeHTML(lookup(form.elements.from.value,form.elements.to.value));};
  form.addEventListener('submit',e=>{e.preventDefault();show();});
  document.getElementById('campus-swap').addEventListener('click',()=>{if(!data)return;const f=form.elements.from,t=form.elements.to;[f.value,t.value]=[t.value,f.value];show();});
  load().then(d=>{
   if(!form.isConnected)return;
   document.querySelector('.campus-intro').textContent=`관악캠퍼스 ${d.buildings.length}개 건물 번호·지도 표기 · 방향별 ${(d.buildings.length*(d.buildings.length-1)).toLocaleString()}개 조합. 보행로·계단·고도차로 계산한 현장 미보정 추정값입니다.`;
   const options=d.buildings.map(b=>`<option value="${esc(b.id)}">${esc(b.id)}동 · ${esc(b.name)}</option>`).join('');
   for(const name of ['from','to']){form.elements[name].innerHTML=options;form.elements[name].disabled=false;}
   form.elements.from.value='13';form.elements.to.value='301';document.getElementById('campus-submit').disabled=false;
  }).catch(error=>{if(result.isConnected)result.innerHTML=`<p class="campus-warning">${esc(error.message)} 페이지를 새로고침해 주세요.</p>`;});
 }
 root.CampusTravel={load,lookup,checkTransition,panel,bind};
 if(typeof module!=='undefined'&&module.exports)module.exports=root.CampusTravel;
})(globalThis);
