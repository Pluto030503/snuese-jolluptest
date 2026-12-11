const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const T=require('../web/transcript.js');
function previousSearch(rows,prefix){const q=T.norm(prefix);if(!q)return [];const seen=new Set();return rows.filter(r=>{if(!T.norm(r.name).startsWith(q))return false;const key=T.norm(r.code)+'|'+T.norm(r.name);if(seen.has(key))return false;seen.add(key);return true;}).sort((a,b)=>a.name.localeCompare(b.name,'ko')||a.code.localeCompare(b.code));}
test('검색 최적화 후에도 모든 학기의 전체 접두 검색 결과와 순서를 유지한다',()=>{
 const folder=path.join(__dirname,'../web/data/courses'),manifest=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json'),'utf8'));
 for(const entry of manifest.semesters){const rows=JSON.parse(fs.readFileSync(path.join(folder,entry.file),'utf8')).items;
  for(const prefix of ['지구','교육','컴퓨팅','A','',rows[0].name.slice(0,2)])assert.deepEqual(T.search(rows,prefix),previousSearch(rows,prefix),entry.term+' '+prefix);
 }
});
test('강좌 정보나 목록이 수정되면 이전 검색 키를 재사용하지 않는다',()=>{
 const rows=[{name:'지구과학',code:'721.001',section:'001'},{name:'교육학',code:'700.001',section:'001'}];
 T.search(rows,'지구');T.find({code:'721.001'},rows);
 rows[0].name='천문학';rows[0].code='721.002';rows.push({name:'천문학',code:'721.003',section:'001'});
 assert.deepEqual(T.search(rows,'지구'),[]);assert.deepEqual(T.search(rows,'천문'),previousSearch(rows,'천문'));
 assert.equal(T.find({code:'721.001',name:'없는 과목'},rows).length,0);assert.equal(T.find({code:'721.002'},rows)[0].name,'천문학');
});
test('숨겨진 화면의 갱신을 멈추고 다시 표시할 때 현재 정보를 갱신한다',()=>{
 const vm=require('node:vm'),source=fs.readFileSync(path.join(__dirname,'../web/app.js'),'utf8');
 const code=source.slice(source.indexOf('function watchCurrentTerm(){'),source.indexOf("window.addEventListener('focus',watchCurrentTerm)"));
 const calls=[];let delay;const context={document:{hidden:true},currentTermTimer:7,Date:{now:()=>12345},
  clearTimeout:id=>calls.push('clear'),setTimeout:(fn,ms)=>{delay=ms;return 8;}};
 for(const name of ['refreshDatabaseMetadata','refreshCalendar','refreshProgramCatalog','syncCurrentTerm'])context[name]=()=>calls.push(name);
 context.SourceNotices={refresh:()=>calls.push('source')};context.SiteNotices={refresh:()=>calls.push('notice')};
 vm.createContext(context);vm.runInContext(code+';watchCurrentTerm();',context);assert.deepEqual(calls,['clear']);
 context.document.hidden=false;vm.runInContext('watchCurrentTerm();',context);
 assert.equal(calls.filter(x=>x==='syncCurrentTerm').length,1);assert.equal(calls.filter(x=>x==='notice').length,1);assert.equal(delay,47655);
 context.document.hidden=true;vm.runInContext('watchCurrentTerm();',context);assert.equal(calls.filter(x=>x==='syncCurrentTerm').length,1);
});
