(() => {
 'use strict';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const markup=t=>`<article class="career-chat-turn${t.role==='user'?' mine':''}"><strong>${t.role==='user'?'Bạn':'Trợ lý AI'}</strong>${esc(t.content)}${(t.sources||[]).filter(s=>Number.isSafeInteger(s.id)&&s.id>0).map(s=>`<a href="/Jobs/${s.id}">${esc(s.title)} · ${esc(s.company)}</a>`).join('')}</article>`;
 window.CareerAssistant={markup};
 const $=id=>document.getElementById(id),panel=$('careerChat');if(!panel)return;
 let token='',ready=false,busy=false,initialized=false,current=null,pending=null;
 async function api(path,method='GET',body){
  const r=await fetch(path,{method,cache:'no-store',headers:method==='GET'?{}:{'Content-Type':'application/json','X-CSRF-TOKEN':token},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await r.json().catch(()=>null);
  if(!r.ok)throw new Error(data?.message||(r.status===401?'Phiên đăng nhập đã hết hạn.':r.status===429?'Hãy chờ một phút rồi thử lại.':'Không kết nối được dịch vụ. Hãy thử lại.'));
  return data;
 }
 const status=text=>{$('careerChatStatus').textContent=text};
 function controls(){for(const id of ['careerChatSend','careerChatNew','careerChatHistory','careerChatCv','careerChatRetry','careerChatConsent'])$(id).disabled=busy; $('careerChatSend').disabled=busy||!ready||!$('careerChatConsent').checked;$('careerChatDelete').disabled=busy||!current;}
 function render(turns=[]){$('careerChatTurns').innerHTML=turns.length?turns.map(markup).join(''):'<p>Bạn muốn chuẩn bị gì cho cơ hội tiếp theo? Có thể hỏi chung hoặc chọn CV để được tư vấn sát hồ sơ hơn.</p>';const log=$('careerChatTurns');log.scrollTop=log.scrollHeight;}
 async function history(){const sessions=await api('/api/interview');$('careerChatHistory').innerHTML='<option value="">Trò chuyện mới</option>'+sessions.map(s=>`<option value="${esc(s.id)}">${esc(s.targetRole)} · ${esc(s.resumeName)}</option>`).join('');$('careerChatHistory').value=current?.id||'';}
 async function refreshConnection(){
  if(busy)return;
  busy=true;ready=false;controls();status('Đang kiểm tra kết nối Gemini…');
  try{
   if(!initialized){
    const account=await api('/api/account/session');
    token=account.token;
    await history();
    const cvs=await api('/api/workspace/resumes');
    $('careerChatCv').innerHTML='<option value="0">Không dùng CV — hỏi chung</option>'+cvs.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('');
    initialized=true;
   }
   const result=await api('/api/interview/status');ready=result.ready;
   status(result.message||(ready?'Gemini đã kết nối. Xác nhận chia sẻ dữ liệu để gửi câu hỏi.':'Gemini chưa sẵn sàng. Kiểm tra Python, GEMINI_API_KEY, GEMINI_MODEL và internet.'));
  }catch(e){status(e.message)}finally{busy=false;controls()}
 }
 $('careerChatToggle').onclick=async()=>{panel.hidden=!panel.hidden;$('careerChatToggle').setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden){if(!ready)await refreshConnection();if(!panel.hidden)$('careerChatInput').focus()}};
 $('careerChatClose').onclick=()=>{panel.hidden=true;$('careerChatToggle').setAttribute('aria-expanded','false');$('careerChatToggle').focus()};
 panel.addEventListener('keydown',event=>{if(event.key==='Escape')$('careerChatClose').click()});
 function reset(){$('careerChatConsent').checked=false;current=null;pending=null;$('careerChatHistory').value='';render();controls();}
 $('careerChatNew').onclick=()=>{if(busy)return;reset();$('careerChatInput').value='';status('Cuộc trò chuyện mới. Hãy nhập câu hỏi.');};
 $('careerChatCv').onchange=()=>{if(!busy){reset();status('CV đã đổi. Câu hỏi tiếp theo sẽ mở cuộc trò chuyện mới.')}};
 $('careerChatHistory').onchange=async()=>{
  if(busy)return;
  const select=$('careerChatHistory'),id=select.value;
  if(!id){reset();return}
  busy=true;controls();
  try{
   $('careerChatConsent').checked=false;
   current=await api('/api/interview/'+encodeURIComponent(id));
   pending=null;
   $('careerChatInput').value='';
   $('careerChatCv').value=String(current.resumeId);
   render(current.turns);status('Đã mở cuộc trò chuyện đã lưu.');
  }catch(e){select.value=current?.id||'';status(e.message)}
  finally{busy=false;controls()}
 };
 $('careerChatRetry').onclick=refreshConnection;
 $('careerChatDelete').onclick=async()=>{if(busy||!current||!confirm('Xóa cuộc trò chuyện và bản nội dung CV trong cuộc trò chuyện này?'))return;busy=true;controls();try{await api('/api/interview/'+current.id,'DELETE');reset();await history();status('Đã xóa cuộc trò chuyện.')}catch(e){status(e.message)}finally{busy=false;controls()}};
 $('careerChatConsent').onchange=controls;
 document.querySelectorAll('[data-career-prompt]').forEach(button=>button.onclick=()=>{if(!busy){$('careerChatInput').value=button.dataset.careerPrompt;$('careerChatInput').focus()}});
 $('careerChatForm').onsubmit=async event=>{
  event.preventDefault();const text=$('careerChatInput').value.trim();if(busy||!ready||!text)return;
  if(!$('careerChatConsent').checked){status('Hãy xác nhận đồng ý gửi dữ liệu đến Google Gemini trước khi gửi.');return;}
  busy=true;controls();$('careerChatInput').readOnly=true;status('Gemini đang trả lời…');
  try{
   if(!current){const created=await api('/api/interview','POST',{resumeId:Number($('careerChatCv').value),targetRole:text.slice(0,150),focus:'Tư vấn nghề nghiệp',language:'vi',useCvForPractice:Number($('careerChatCv').value)>0});current={id:created.id,turns:[]};}
   if(!pending||pending.text!==text)pending={text,id:crypto.randomUUID()};
   const result=await api('/api/interview/'+current.id+'/reply','POST',{content:text,requestId:pending.id,shareWithGemini:$('careerChatConsent').checked});
   current.turns=result.turns;render(result.turns);pending=null;$('careerChatInput').value='';status('');
   await history().catch(()=>status('Đã lưu câu trả lời; chưa tải lại được danh sách trò chuyện.'));
  }catch(e){status(e.message+' Nội dung đang soạn được giữ để thử lại.')}
  finally{busy=false;$('careerChatInput').readOnly=false;controls();$('careerChatInput').focus()}
 };
 controls();
})();
