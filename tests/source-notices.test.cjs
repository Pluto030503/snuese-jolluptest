const {test}=require('node:test');
const assert=require('node:assert/strict');
const element={hidden:false,innerHTML:''};
globalThis.document={getElementById:()=>element};
require('../web/source-notices.js');
test('변경이 없으면 빈 공지 박스를 숨긴다',()=>{
 SourceNotices.render({notices:[]});
 assert.equal(element.hidden,true);assert.equal(element.innerHTML,'');
});
test('변경된 원문과 확인일을 표시하고 비정상 링크는 허용하지 않는다',()=>{
 SourceNotices.render({notices:[{title:'규정 <수정>',detectedAt:'2026-12-10T07:00:00+09:00',message:'바뀐 원문 확인',url:'https://example.org/rules.pdf',snapshot:'sources/updates/rules/abc123.pdf'}]});
 assert.equal(element.hidden,false);assert.match(element.innerHTML,/규정 &lt;수정&gt;/);assert.match(element.innerHTML,/2026-12-10 확인/);assert.match(element.innerHTML,/변경된 자료 받기/);
 SourceNotices.render({notices:[{title:'규정',url:'javascript:alert(1)',snapshot:'../../private.pdf'}]});
 assert.doesNotMatch(element.innerHTML,/href=/);
});
