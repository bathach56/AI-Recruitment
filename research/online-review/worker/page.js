function renderPage(nonce){
return `<!doctype html><html lang="vi"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Đánh giá CV và công việc · AI Recruitment</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f6fa;color:#18304a;font:1rem/1.55 "Segoe UI",Arial,sans-serif;--blue:#184fc2;--line:#d9e2ef}header{background:white;border-bottom:1px solid var(--line)}.wrap{width:min(1180px,93%);margin:auto}header .wrap,nav,.line,.bar{display:flex;align-items:center;gap:14px;flex-wrap:wrap;justify-content:space-between}header .wrap{height:72px}.brand{display:flex;align-items:center;gap:10px;font-size:1.15rem;font-weight:750;color:#112c51;letter-spacing:-.4px}.brand svg{width:38px;height:38px}main{padding:26px 0 50px}h1,h2,h3,p{margin:0}h1{font-size:clamp(1.45rem,3vw,2rem);line-height:1.22;letter-spacing:-.6px}h2{font-size:1.18rem;line-height:1.3}h3{font-size:1rem}p{margin:.45rem 0;color:#425972}small,.small{font-size:.9rem;color:#4b617b}.card,dialog{background:white;border:1px solid var(--line);border-radius:16px;padding:22px;box-shadow:0 3px 7px #1a386304;color:inherit}.card{margin-top:18px}.grid,.answers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.read{padding:0;overflow:hidden}.read h2{display:flex;align-items:center;gap:10px;padding:15px 20px;background:#e8effe;color:#163e93;font-size:1.06rem}.read:nth-child(2) h2{background:#ddf4ee;color:#086452}.read svg{width:22px;height:22px}.read article{padding:17px 21px;white-space:pre-wrap;max-height:375px;overflow:auto;scrollbar-width:thin;line-height:1.66;overflow-wrap:anywhere}.read strong{display:block;margin-bottom:8px;font-size:1.08rem}.tag{padding:5px 12px;background:#e9f0ff;color:#143f9b;border-radius:30px;font-weight:650;font-size:.9rem}button,a.btn,select,input,textarea{font:inherit;border-radius:9px;border:1px solid #bfcee1;padding:10px 14px;background:white;color:#18304a;max-width:100%}input,textarea{font-weight:400}button,.btn,select{cursor:pointer;font-weight:600;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;min-height:44px}button:hover,.btn:hover{background:#eef4ff}button:disabled{opacity:.52;cursor:default}button.primary,a.primary{background:var(--blue);border-color:var(--blue);color:#fff}button.primary:hover,a.primary:hover{background:#123e9f}.link{color:var(--blue);border:none;background:transparent;padding:5px}.quiet{color:#526b87}textarea{width:100%;display:block;resize:vertical;min-height:79px;margin-top:6px;line-height:1.4}label,legend,summary{font-weight:600}label{display:block}label input{margin-top:6px}button:focus-visible,textarea:focus,input:focus,select:focus,a:focus-visible,summary:focus-visible{outline:3px solid #8aafff;outline-offset:2px}select{appearance:none;padding-right:36px;background:white url("data:image/svg+xml,%3Csvg width='16' height='10' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M2 2l6 6 6-6' stroke='%23395477' fill='none' stroke-width='2'/%3E%3C/svg%3E") no-repeat right 12px center}progress{display:block;width:100%;height:8px;margin:14px 0 0;appearance:none;border:0;border-radius:8px;overflow:hidden;background:#dce4ef;accent-color:#087b66}progress::-webkit-progress-bar{background:#dce4ef}progress::-webkit-progress-value{background:#087b66;border-radius:8px}.intro{max-width:730px;margin:4vh auto;padding:30px}.intro p{margin:14px 0}.intro input{width:100%}.intro nav{margin-top:24px}.rules{padding:15px 18px;background:#f3f7fc;border-radius:10px;margin:20px 0}.rules p{margin:6px 0}.rules b{color:#183856}fieldset{padding:0;margin:0;border:0}legend{font-size:1.12rem;padding:0}.options{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:15px 0 20px}.options label{border-radius:12px;cursor:pointer;border:1px solid #cbd8e8;padding:12px;display:flex;gap:10px;align-items:center}.options input{margin:0;width:18px;height:18px;accent-color:var(--blue)}.options label:has(:checked){background:#eaf2ff;border-color:#316ada;color:#194ba6}.bar{margin-top:20px;gap:10px}.warn{color:#a33612}.ok{color:#08715c}dialog{width:min(92%,560px);max-height:92dvh}dialog::backdrop{background:#14274570}dialog nav{margin-top:18px}.space{margin-top:16px}.stack{display:flex;align-items:center;gap:10px;flex-wrap:wrap}details{margin:12px 0}summary{cursor:pointer;color:var(--blue);padding:6px 0}details p{white-space:pre-wrap;overflow-wrap:anywhere}hr{border:0;border-top:1px solid var(--line)}[hidden]{display:none!important}
@media(max-width:750px){.wrap{width:93%}header .wrap{height:62px}.brand{font-size:1rem}.brand svg{width:32px;height:32px}main{padding-top:16px}.grid,.answers,.options{grid-template-columns:minmax(0,1fr)}.grid{gap:0}.card{padding:16px;margin-top:13px}.read{padding:0}.read article{padding:14px 16px;max-height:none}.read h2{padding:12px 16px}.options{gap:8px}.options label{padding:11px}.intro{margin:0 auto}nav,.line{gap:8px}.bar{justify-content:space-between}.bar .small{width:100%;order:-1}.bar .primary{flex:1}.intro .primary{width:100%}#jump{max-width:55vw}.answers{gap:14px}.link{font-size:.93rem}}
</style></head><body>
<header><div class="wrap"><div class="brand"><svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#184fc2"/><path d="M11 10h18v20H11z" fill="white" stroke="white" stroke-width="2" stroke-linejoin="round"/><path d="M15 15h10M15 19h6M16 25l3 2 6-5" stroke="#184fc2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>AI Recruitment</div><span class="tag" id="badge">Đánh giá CV</span></div></header>
<main class="wrap" id="app"><p role="status">Đang mở phiếu…</p></main><dialog id="modal"></dialog>
<script nonce="${nonce}">(${client.toString()})()</script></body></html>`;
}
function client(){
 const $=id=>document.getElementById(id),app=$('app'),modal=$('modal');
 const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const fields=['domain_evidence','skill_evidence','experience_evidence','notes'];
 const titles=['Lĩnh vực và nhiệm vụ','Kỹ năng liên quan','Kinh nghiệm liên quan','Lý do chọn nhãn'];
 const hints=['Nhiệm vụ nào ở CV liên quan đến vị trí?','Nêu kỹ năng có bằng chứng hoặc còn thiếu.','Nêu số năm, phạm vi công việc hoặc điểm chưa rõ.','Giải thích kết luận bằng thông tin trong hồ sơ.'];
 const labels={'1':'Phù hợp','0':'Không phù hợp',uncertain:'Chưa rõ'};
 const rules='<div class="rules"><p><b>Phù hợp</b> khi có bằng chứng đáp ứng yêu cầu cốt lõi.</p><p><b>Không phù hợp</b> khi có bằng chứng rõ ràng về yêu cầu bắt buộc chưa đạt.</p><p><b>Chưa rõ</b> khi thông tin thiếu, mâu thuẫn hoặc chưa xác định được kinh nghiệm liên quan.</p></div><p>Không loại hồ sơ chỉ vì thiếu từ khóa. Kỹ năng ưu tiên là điểm cộng. Không cộng trùng thời gian hoặc dựa vào thông tin cá nhân.</p>';
 const fmt=t=>new Date(t).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
 const access=location.hash.slice(1);
 const key='cv-review-draft-v1-'+access.slice(-14);
 let draft,form,saved=false,done=false;
 function message(title,detail,action=''){app.innerHTML='<section class="card intro"><h1>'+title+'</h1><p>'+esc(detail)+'</p>'+action+'</section>'}
 function notice(html){modal.innerHTML=html+'<nav><button id="cancel">Đóng</button></nav>';$('cancel').onclick=()=>modal.close();modal.showModal()}
 async function api(route,body){
   const res=await fetch('/api/'+route,route==='results'?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json','X-Review-Invite':access},body:JSON.stringify(body||{})});
   const result=await res.json().catch(()=>null);
   if(!res.ok||!result){const err=new Error(result?.message||'Chưa kết nối được máy chủ. Hãy thử lại.');err.code=res.status;throw err}
   return result;
 }
 function localSave(){
   try{localStorage.setItem(key,JSON.stringify(draft));saved=true}catch{saved=false}
   if($('saveState'))$('saveState').textContent=saved?'Đã lưu nháp trên máy này':'Không lưu được nháp. Đừng đóng trang.';
 }
 function finished(row){return !!labels[row.label]&&fields.every(k=>row[k].trim())}
 function start(){
   const {slot,tasks,version}=form;
   $('badge').textContent='Phiếu '+slot;
   if(form.closed){message('Phiếu đã được nộp','Người phụ trách đã nhận một bài từ liên kết này. Bạn có thể đóng trang.');return}
   try{const old=JSON.parse(localStorage.getItem(key));if(old?.version===version&&old.slot===slot&&old.rows?.length===38&&old.rows.every((r,i)=>r.pair_id===tasks[i].id))draft=old}catch{}
   const restored=!!draft;
   if(!draft)draft={slot,version,submission_id:crypto.randomUUID(),reviewer:'NC-'+slot,pos:0,rows:tasks.map(t=>({pair_id:t.id,label:'',domain_evidence:'',skill_evidence:'',experience_evidence:'',notes:''}))};
   const count=draft.rows.filter(finished).length;
   app.innerHTML='<section class="card intro"><h1>Đánh giá mức độ phù hợp của CV</h1><p>Đọc từng hồ sơ và mô tả công việc. Chọn một kết luận, sau đó ghi bằng chứng vào bốn ô ngắn. Cả 38 cặp đều là dữ liệu giả lập.</p>'+rules+
   '<label for="reviewer">Mã người chấm</label><input id="reviewer" maxlength="40" autocomplete="off"><small>Dùng mã riêng của phiếu, không cần tên thật hoặc email.</small><p class="small">Chấm độc lập. Bản nháp chỉ lưu trên trình duyệt này. Khi bạn bấm nộp, chủ phiếu sẽ nhận mã và các câu trả lời để tổng hợp nghiên cứu. Không nhập thông tin cá nhân.</p>'+
   '<nav><span id="hint" role="status" class="ok">'+(restored?'Đã điền đủ '+count+'/38 cặp':'38 cặp CV và công việc')+'</span><button id="begin" class="primary">'+(restored?'Tiếp tục chấm':'Bắt đầu đánh giá')+'</button></nav></section>';
   $('reviewer').value=draft.reviewer;
   $('begin').onclick=()=>{
     const value=$('reviewer').value.trim();
     if(!/^[-\p{L}\p{M}\d_]{2,40}$/u.test(value)||value.toLowerCase()==='ai_draft'){$('hint').textContent='Dùng 2–40 chữ cái, số, gạch ngang hoặc gạch dưới.';$('hint').className='warn';return}
     draft.reviewer=value;show(draft.pos)
   };
 }
 function progress(){
   const n=draft.rows.filter(finished).length;
   $('count').textContent=n+'/38 cặp đã đủ thông tin';$('progress').value=n;
   draft.rows.forEach((r,i)=>$('jump').options[i].textContent='Cặp '+(i+1)+(finished(r)?'  ✓':''));
   $('next').textContent=n===38?'Kiểm tra và nộp':draft.pos===37?'Tìm cặp còn thiếu':'Cặp tiếp theo';
   localSave();
 }
 function show(i){
   draft.pos=i;
   const t=form.tasks[i],r=draft.rows[i];
   const paper='<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" aria-hidden="true"><rect x="4" y="2.5" width="16" height="19" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>';
   const person='<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a7 6 0 0 1 16 0v2z"/></svg>';
   function article(icon,title,txt){const [first,...rest]=txt.trim().split('\n');return '<section class="card read"><h2>'+icon+title+'</h2><article tabindex="0"><strong>'+esc(first)+'</strong>'+esc(rest.join('\n').trim())+'</article></section>'}
   app.innerHTML='<div class="line"><h1>Cặp '+(i+1)+' trên 38</h1><div class="stack"><button id="help" class="link">Cách chấm</button><select id="jump" aria-label="Chọn cặp">'+draft.rows.map((_,j)=>'<option value="'+j+'"></option>').join('')+'</select></div></div>'+
   '<progress max="38" id="progress" aria-label="Tiến độ"></progress><div class="line"><small class="ok" id="count"></small><small id="saveState"></small></div>'+
   '<div class="grid">'+article(paper,'Mô tả công việc',t.job)+article(person,'Hồ sơ ứng viên',t.cv)+'</div>'+
   '<section class="card"><fieldset><legend>Ứng viên có phù hợp để xem xét tiếp?</legend><div class="options">'+['1','0','uncertain'].map(v=>'<label><input type="radio" name="choice" value="'+v+'" '+(v===r.label?'checked':'')+'>'+labels[v]+'</label>').join('')+'</div></fieldset>'+
   '<div class="answers">'+fields.map((f,j)=>'<label>'+titles[j]+'<textarea id="'+f+'" maxlength="1200" placeholder="'+hints[j]+'" required></textarea></label>').join('')+'</div><p class="small">Cả bốn ô đều bắt buộc. Nếu thiếu bằng chứng, ghi rõ thông tin còn thiếu.</p><p id="err" class="warn" role="status"></p></section>'+
   '<div class="bar"><button id="prev">Cặp trước</button><button class="link small" id="todo">Tìm cặp chưa xong</button><button class="primary" id="next"></button></div>';
   $('jump').value=i;$('jump').onchange=e=>show(Number(e.target.value));
   $('help').onclick=()=>notice('<h2>Quy tắc đánh giá</h2>'+rules);
   $('prev').disabled=!i;$('prev').onclick=()=>show(i-1);
   for(const input of app.querySelectorAll('[name=choice]'))input.onchange=()=>{r.label=input.value;progress();$('err').textContent=''};
   for(const f of fields){$(f).value=r[f];$(f).oninput=()=>{r[f]=$(f).value;progress();$('err').textContent=''}}
   function missing(){const n=draft.rows.findIndex(x=>!finished(x));if(n>=0){if(n!==i)show(n);$('err').textContent='Hãy chọn kết luận và điền đủ bốn ô.';const current=draft.rows[n];(current.label?$(fields.find(f=>!current[f].trim())):app.querySelector('[name=choice]')).focus()}else confirmSubmit()}
   $('todo').onclick=missing;
   $('next').onclick=()=>{if(draft.rows.every(finished))return confirmSubmit();if(!finished(r)){ $('err').textContent='Cặp này còn thiếu thông tin. Bạn có thể dùng danh sách phía trên để chuyển cặp.';(r.label?$(fields.find(f=>!r[f].trim())):app.querySelector('[name=choice]')).focus();return }if(i===37)missing();else show(i+1)};
   progress();window.scrollTo(0,0);
 }
 function confirmSubmit(){
   modal.innerHTML='<h2>Nộp phiếu '+draft.slot+' cho người phụ trách?</h2><p>Đã điền đủ 38 cặp. Sau khi nộp, bạn sẽ không thể sửa câu trả lời.</p><p><b>Mã người chấm</b> '+esc(draft.reviewer)+'</p><p id="feedback" role="alert" class="warn"></p><nav><button id="cancel">Xem lại</button><button id="send" class="primary">Nộp phiếu</button></nav>';
   modal.showModal();$('cancel').onclick=()=>modal.close();
   $('send').onclick=async()=>{
     $('send').disabled=$('cancel').disabled=true;$('send').textContent='Đang nộp…';modal.oncancel=e=>e.preventDefault();
     try{const result=await api('submit',draft);if(!result.ok)throw Error('Hãy thử lại.');
       done=true;try{localStorage.removeItem(key)}catch{}
       modal.close();message('Đã nhận phiếu '+draft.slot,'Cảm ơn bạn đã đánh giá đủ 38 cặp. Kết quả được lưu lúc '+fmt(result.at)+' (giờ Việt Nam). Bạn có thể đóng trang.');
     }catch(e){$('feedback').textContent=e.code?e.message:'Mất kết nối. Hãy kiểm tra mạng và nộp lại.';$('send').disabled=$('cancel').disabled=false;$('send').textContent='Nộp lại'}
     finally{modal.oncancel=null}
   }
 }
 window.addEventListener('beforeunload',e=>{if(draft&&!saved&&!done){e.preventDefault();e.returnValue=''}});
 function download(data){
   const {version,slot,rows,reviewer}=data;
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({version,slot,rows,reviewer},null,2)],{type:'application/json'}));a.download=slot+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
 }
 let last,refreshing=false;
 async function results(){
   if(refreshing)return;refreshing=true;
   try{
     const data=await api('results');
     const marker=JSON.stringify(data.submissions.map(d=>d.at));
     if(marker===last){$('stamp').textContent='Vừa cập nhật lúc '+fmt(Date.now());return}
     last=marker;
     $('badge').textContent='Chủ phiếu';
     app.innerHTML='<div class="line"><h1>Kết quả đánh giá</h1><button id="reload">Làm mới</button></div>'+
       '<p>Đã nhận '+data.submissions.length+'/2 phiếu. Mỗi liên kết chỉ dùng cho một người và nhận một lần nộp.</p><small id="stamp">Tự động cập nhật mỗi 20 giây.</small><div class="grid" id="cards"></div>';
     $('reload').onclick=results;
     for(const slot of ['A','B']){
       const sub=data.submissions.find(x=>x.slot===slot);
       const link=location.origin+'/phieu#'+data.links[slot];
       const card=document.createElement('section');card.className='card';
       card.innerHTML='<div class="line"><h2>Phiếu '+slot+'</h2><span class="tag">'+(sub?'Đã nộp':'Chờ nộp')+'</span></div>';
       if(sub){
         card.innerHTML+='<p><b>'+esc(sub.reviewer)+'</b> · '+fmt(sub.at)+'</p><p>'+['1','0','uncertain'].map(l=>labels[l]+' ('+sub.rows.filter(r=>r.label===l).length+')').join(' · ')+'</p><button class="primary">Tải '+slot+'.json</button><details><summary>Xem 38 câu trả lời</summary>'+sub.rows.map((r,i)=>'<details><summary>Cặp '+(i+1)+' · '+esc(r.pair_id)+' · '+labels[r.label]+'</summary>'+fields.map((f,k)=>'<h3>'+titles[k]+'</h3><p>'+esc(r[f])+'</p>').join('')+'</details>').join('')+'</details>';
         card.querySelector('button').onclick=()=>download(sub);
       }else{
         card.innerHTML+='<p>Gửi riêng cho người chấm '+slot+'. Ai có liên kết đều có thể nộp phiếu.</p><input style="width:100%" readonly aria-label="Liên kết '+slot+'"><button class="primary space">Sao chép liên kết '+slot+'</button>';
         const box=card.querySelector('input');box.value=link;box.onclick=()=>box.select();
         card.querySelector('button').onclick=async e=>{const b=e.target;try{await navigator.clipboard.writeText(link);b.textContent='Đã sao chép'}catch{box.select();b.textContent='Hãy sao chép đường dẫn đã chọn'}};
       }
       $('cards').append(card)
     }
     app.insertAdjacentHTML('beforeend','<p class="small space">Giờ Việt Nam. Chỉ chia sẻ đường dẫn A và B. Các tệp JSON dùng cho bước tổng hợp và phân xử nhãn.</p>');
   }catch(e){
     last=null;
     if(e.code===401||e.code===403)message('Kết quả dành cho chủ phiếu','Đăng nhập bằng tài khoản ChatGPT đã tạo phiếu để xem các bài nộp.','<a class="btn primary" target="_top" href="/signin-with-chatgpt?return_to=%2Fket-qua">Đăng nhập bằng ChatGPT</a>');
     else message('Chưa cập nhật được kết quả','Hãy kiểm tra kết nối và làm mới trang.','<a class="btn" href="/ket-qua">Thử lại</a>');
   }finally{refreshing=false}
 }
 if(location.pathname==='/ket-qua'){
   results();setInterval(()=>{if(!document.hidden&&last!==null)results()},20000);
 }else if(/^[a-zA-Z0-9_-]{32}$/.test(access)){
   api('form').then(data=>{form=data;start()}).catch(e=>message('Chưa mở được phiếu',e.code?e.message:'Hãy kiểm tra kết nối rồi tải lại trang.','<p>Mở lại liên kết bạn đã nhận để thử lại.</p>'));
 }else message('Đánh giá CV và công việc','Hãy mở đường dẫn riêng do người phụ trách gửi để bắt đầu đánh giá 38 cặp hồ sơ giả lập.','<a class="btn" href="/ket-qua">Trang của chủ phiếu</a>');
 window.addEventListener('hashchange',()=>location.reload());
}
