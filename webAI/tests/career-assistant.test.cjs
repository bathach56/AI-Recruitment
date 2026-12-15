const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../wwwroot/js/career-assistant.js'),'utf8');
test('career chat escapes model output and builds only local numeric job links',()=>{
 const c={window:{},document:{getElementById:()=>null}};vm.runInNewContext(source,c);
 const html=c.window.CareerAssistant.markup({role:'assistant',content:'<img onerror=alert(1)>',sources:[{id:42,title:'<script>',company:'Test',url:'https://evil.test'},{id:'javascript:alert(1)',title:'bad'}]});
 assert.match(html,/&lt;img/);assert.match(html,/href="\/Jobs\/42"/);assert.ok(!html.includes('https://evil'));assert.ok(!html.includes('javascript:'));assert.ok(!html.includes('<script>'));
});
function harness(ready=true){
 const elements=new Map(),calls=[];let fail=false,statusFailure=false;
 const element=id=>{if(!elements.has(id))elements.set(id,{value:id==='careerChatCv'?'0':'',hidden:id==='careerChat',innerHTML:'',textContent:'',disabled:false,focus(){},setAttribute(){},addEventListener(){}});return elements.get(id)};
 const c={window:{},document:{getElementById:element,querySelectorAll:()=>[]},crypto:{randomUUID:()=>`id-${calls.length}`},confirm:()=>true,fetch:async(url,options={})=>{
  calls.push({url,options});let data={};
  if(url.endsWith('/session'))data={token:'csrf'};
  else if(url.endsWith('/resumes'))data=[];
  else if(url.endsWith('/status')){if(statusFailure)throw Error('offline');data={ready};}
  else if(url.endsWith('/reply')){if(fail)throw Error('offline');data={turns:[{role:'assistant',content:'Tư vấn thử nghiệm'}]};}
  else if(options.method==='POST')data={id:'session-1'};
  else if(url.endsWith('/missing'))throw Error('Conversation unavailable');
  else data=[];
  return {ok:true,json:async()=>data};
 }};vm.runInNewContext(source,c);return {element,calls,setFail:v=>fail=v,setStatusFailure:v=>statusFailure=v};
}
test('chat opens on demand, permits general questions without a CV and preserves retry ID',async()=>{
 const h=harness();assert.equal(h.calls.length,0);await h.element('careerChatToggle').onclick();
 h.element('careerChatConsent').checked=true;h.element('careerChatInput').value='Chuẩn bị phỏng vấn thế nào?';h.setFail(true);
 await h.element('careerChatForm').onsubmit({preventDefault(){}});
 const create=h.calls.find(x=>x.url==='/api/interview'&&x.options.method==='POST');assert.equal(JSON.parse(create.options.body).resumeId,0);
 const first=h.calls.find(x=>x.url.endsWith('/reply'));assert.equal(first.options.headers['X-CSRF-TOKEN'],'csrf');
 assert.equal(h.element('careerChatInput').value,'Chuẩn bị phỏng vấn thế nào?');
 h.setFail(false);await h.element('careerChatForm').onsubmit({preventDefault(){}});
 assert.equal(JSON.parse(first.options.body).requestId,JSON.parse(h.calls.filter(x=>x.url.endsWith('/reply')).at(-1).options.body).requestId);
 assert.equal(h.element('careerChatInput').value,'');assert.match(h.element('careerChatTurns').innerHTML,/Tư vấn thử nghiệm/);
});
test('missing AI allows opening chat but prevents sending invented answers',async()=>{
 const h=harness(false);await h.element('careerChatToggle').onclick();assert.equal(h.element('careerChatSend').disabled,true);
 h.element('careerChatInput').value='hello';await h.element('careerChatForm').onsubmit({preventDefault(){}});
 assert.equal(h.calls.filter(x=>x.url.endsWith('/reply')).length,0);assert.match(h.element('careerChatStatus').textContent,/chưa sẵn sàng/);
});
test('a failed Gemini recheck clears the previously ready state',async()=>{
 const h=harness();await h.element('careerChatToggle').onclick();
 h.element('careerChatConsent').checked=true;h.element('careerChatConsent').onchange();
 assert.equal(h.element('careerChatSend').disabled,false);
 h.setStatusFailure(true);await h.element('careerChatRetry').onclick();
 assert.equal(h.element('careerChatSend').disabled,true);
 h.element('careerChatInput').value='Câu hỏi';await h.element('careerChatForm').onsubmit({preventDefault(){}});
 assert.equal(h.calls.filter(x=>x.options.method==='POST').length,0);
 h.setStatusFailure(false);await h.element('careerChatRetry').onclick();
 assert.equal(h.element('careerChatSend').disabled,false);
});
test('a failed history switch keeps the previous conversation selected',async()=>{
 const h=harness();await h.element('careerChatToggle').onclick();
 h.element('careerChatConsent').checked=true;h.element('careerChatInput').value='Xin tư vấn';
 await h.element('careerChatForm').onsubmit({preventDefault(){}});
 const select=h.element('careerChatHistory');assert.equal(select.value,'session-1');
 select.value='missing';await select.onchange();
 assert.equal(select.value,'session-1');
 assert.match(h.element('careerChatTurns').innerHTML,/Tư vấn thử nghiệm/);
});

test('Gemini requires fresh consent before sending any chat history or CV',async()=>{
 const h=harness();await h.element('careerChatToggle').onclick();
 assert.equal(h.element('careerChatSend').disabled,true);
 h.element('careerChatInput').value='Hỏi thử';await h.element('careerChatForm').onsubmit({preventDefault(){}});
 assert.equal(h.calls.filter(x=>x.options.method==='POST').length,0);
 h.element('careerChatConsent').checked=true;h.element('careerChatConsent').onchange();
 await h.element('careerChatForm').onsubmit({preventDefault(){}});
 assert.equal(JSON.parse(h.calls.find(x=>x.url.endsWith('/reply')).options.body).shareWithGemini,true);
 h.element('careerChatNew').onclick();assert.equal(h.element('careerChatConsent').checked,false);
});
