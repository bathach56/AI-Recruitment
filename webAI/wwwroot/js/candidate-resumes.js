(()=>{
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const primaryId=rows=>rows.find(r=>r.isPrimary)?.id??rows[0]?.id;
 function previewMarkup(preview,id){
  if(preview.kind==='pdf')return `<iframe class="resume-document" title="Nội dung CV PDF" src="/api/workspace/resumes/${Number(id)}?inline=true"></iframe><p>Nếu trình duyệt không hiển thị PDF, chọn Tải xuống để xem tệp gốc.</p>`;
  return `<p>${esc(preview.note||'Nội dung CV')}</p><pre class="resume-text">${esc(preview.text)}</pre>`;
 }
 async function mount(root,{api,isCurrent,toast,refresh}){
  const rows=await api('workspace/resumes');if(!isCurrent())return;
  root.innerHTML=`<section class="panel section-card"><div class="card-heading"><div><h2>CV của tôi</h2><p>Chọn một CV chính để tìm việc theo kỹ năng trong hồ sơ của bạn.</p></div><a class="button secondary small" href="/Candidate?tab=builder">Thêm CV</a></div>${rows.length?`<label for="resumeChoice">CV đã lưu (${rows.length})</label><select id="resumeChoice">${rows.map(r=>`<option value="${r.id}" ${r.id===primaryId(rows)?'selected':''}>${esc(r.name)}${r.isPrimary?' — CV chính':''}</option>`).join('')}</select><div id="resumeActions" class="resume-actions"></div><div id="resumeDocument" aria-live="polite"></div>`:'<p>Chưa có CV. Vào Tạo CV mới để tải PDF, Word (.docx) hoặc nhập thông tin.</p>'}</section>`;
  if(!rows.length)return;
  let version=0;
  async function show(){
   const current=++version,id=Number(root.querySelector('#resumeChoice').value),r=rows.find(x=>x.id===id);
   const actions=root.querySelector('#resumeActions'),content=root.querySelector('#resumeDocument');
   actions.innerHTML=`<p>${r.isPrimary?'<strong class="primary-resume-label">CV chính</strong>':'Chưa chọn làm CV chính'} · ${esc(new Date(r.updatedAt).toLocaleString('vi-VN'))} · ${Math.ceil(r.size/1024)} KiB</p><div class="row"><button type="button" class="button small" id="setPrimaryResume" ${r.isPrimary?'disabled':''}>${r.isPrimary?'Đang dùng làm CV chính':'Chọn làm CV chính'}</button><a class="button secondary small" href="/api/workspace/resumes/${id}">Tải xuống</a><button type="button" class="button secondary small" id="deleteResume">Xóa CV</button></div><p id="resumeActionStatus" role="status"></p>`;
   async function action(button,task){button.disabled=true;try{await task()}catch(error){if(isCurrent()&&current===version)root.querySelector('#resumeActionStatus').textContent=error.message}finally{if(button.isConnected)button.disabled=false}}
   actions.querySelector('#setPrimaryResume').onclick=e=>action(e.currentTarget,async()=>{await api(`workspace/resumes/${id}/primary`,'PUT');toast('Đã chọn CV chính. Trang tìm việc sẽ dùng CV này để gợi ý.');if(isCurrent())await refresh()});
   actions.querySelector('#deleteResume').onclick=e=>action(e.currentTarget,async()=>{if(!confirm(`Xóa “${r.name}”?${r.isPrimary?' Sau khi xóa, bạn cần chọn CV chính khác.':''}`))return;await api(`workspace/resumes/${id}`,'DELETE');if(isCurrent())await refresh()});
   content.innerHTML='<p>Đang mở nội dung CV…</p>';
   try{const preview=await api(`workspace/resumes/${id}/preview`);if(isCurrent()&&current===version)content.innerHTML=previewMarkup(preview,id)}
   catch(error){if(isCurrent()&&current===version)content.innerHTML=`<p role="alert">${esc(error.message)}</p>`}
  }
  root.querySelector('#resumeChoice').onchange=show;await show();
 }
 function enhanceBuilder(root,{api,toast,isCurrent}){
  root.insertAdjacentHTML('afterbegin',`<section class="panel section-card"><h2>Tải CV có sẵn</h2><p>Chọn một hoặc nhiều tệp PDF, Word (.docx), tối đa 10 MiB mỗi tệp, 20 tệp mỗi lần. Với Word .doc, hãy lưu thành .docx trước.</p><form id="resumeUploadForm"><div class="field"><label for="resumeUploadFiles">Tệp CV</label><input id="resumeUploadFiles" type="file" accept=".pdf,.docx" multiple required></div><button type="submit" class="button mt">Tải và lưu CV</button></form><ul id="resumeUploadStatus" aria-live="polite"></ul><a href="/Candidate?tab=resumes">Xem CV đã lưu và chọn CV chính</a></section>`);
  const form=root.querySelector('#cvBuilder');
  form.closest('section').querySelector('h2').textContent='Nhập thông tin để tạo CV';
  form.closest('section').querySelector('.card-heading p').textContent='Xem trước, lưu CV vào tài khoản dưới dạng Word hoặc in thành PDF.';
  form.querySelectorAll('textarea').forEach(t=>t.maxLength=({cvSummary:2000,cvExperience:6000,cvEducation:3000,cvSkills:2000})[t.id]);
  form.querySelector('#cvName').maxLength=150;
  form.querySelector('.form-actions').insertAdjacentHTML('beforeend','<button type="button" class="button secondary" id="saveBuiltResume">Lưu CV vào tài khoản</button>');
  form.insertAdjacentHTML('afterend','<p id="resumeDraftStatus" role="status"></p>');
  const save=root.querySelector('#saveBuiltResume');let saving=false;
  save.onclick=async()=>{
   if(saving||!form.reportValidity())return;saving=true;save.disabled=true;
   const status=root.querySelector('#resumeDraftStatus'),values=Object.fromEntries(new FormData(form));
   try{const result=await api('workspace/resumes/draft','POST',{fullName:values.cvName,title:values.cvTitle,email:values.cvEmail,phone:values.cvPhone,summary:values.cvSummary,experience:values.cvExperience,education:values.cvEducation,skills:values.cvSkills});if(!isCurrent())return;status.innerHTML=`Đã lưu ${esc(result.name)}. <a href="/Candidate?tab=resumes">Xem và chọn làm CV chính</a>`;toast('Đã lưu CV Word vào tài khoản.');}
   catch(error){if(isCurrent())status.textContent=error.message;save.disabled=false}
   finally{saving=false}
  };
  form.addEventListener('input',()=>{save.disabled=false;root.querySelector('#resumeDraftStatus').textContent=''});
  const upload=root.querySelector('#resumeUploadForm'),input=root.querySelector('#resumeUploadFiles'),status=root.querySelector('#resumeUploadStatus');
  let uploaded=new Set();input.onchange=()=>{uploaded=new Set();status.innerHTML=''};
  upload.onsubmit=async event=>{
   event.preventDefault();const files=[...input.files];
   if(files.length>20){status.textContent='Chọn tối đa 20 tệp mỗi lần.';return}
   const submit=upload.querySelector('button');submit.disabled=true;input.disabled=true;status.innerHTML='';
   try{for(const file of files){
    if(!isCurrent())break;
    const item=document.createElement('li');status.append(item);
    if(uploaded.has(file)){item.textContent=file.name+' — Đã lưu';continue}
    if(!/\.(pdf|docx)$/i.test(file.name)||file.size<=0||file.size>10485760){item.textContent=file.name+' — Chỉ nhận PDF/DOCX có nội dung, tối đa 10 MiB.';continue}
    item.textContent=file.name+' — Đang tải…';
    try{const body=new FormData();body.append('file',file);await api('workspace/resumes','POST',body);uploaded.add(file);item.textContent=file.name+' — Đã lưu'}
    catch(error){item.textContent=file.name+' — '+error.message}
   }}finally{submit.disabled=false;input.disabled=false}
  };
 }
 window.CandidateResumes={mount,enhanceBuilder,previewMarkup,primaryId};
})();
