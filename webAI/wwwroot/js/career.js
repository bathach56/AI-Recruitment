/* Recruitment UI backed by cookie authentication and SQL Server workspace APIs. */
(() => {
 'use strict';
 const paths={search:'circle cx="10.8" cy="10.8" r="7"/><path d="m16 16 4.5 4.5"',location:'path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"',arrow:'path d="M4 12h16m-6-6 6 6-6 6"', 'arrow-up-right':'path d="M6 18 18 6M6 6h12v12"',moon:'path d="M21 13A9 9 0 0 1 11 3 9 9 0 1 0 21 13Z"',sun:'circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"',menu:'path d="M4 6h16M4 12h16M4 18h16"',x:'path d="m6 6 12 12M6 18 18 6"',briefcase:'rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12a24 24 0 0 0 18 0M10 12v3h4v-3"',code:'path d="m8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18"',chart:'path d="M4 3v17h17M8 16v-5m5 5V7m5 9V4"',pen:'path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14v6Z"',megaphone:'path d="m4 9 14-5v16L4 15V9Zm0 0H2v6h2m3 1 2 6h4l-2-5m10-9v8"',people:'circle cx="9" cy="8" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 4a3 3 0 0 1 0 6m3 4a6 6 0 0 1 3 5v2"',wallet:'rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 8V4h15v1m3 7h-6v5h6m-3-2.5h.01"',bookmark:'path d="M6 3h12v19l-6-4-6 4V3Z"',clock:'circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"',document:'path d="M14 2H5v20h14V7l-5-5Zm0 0v5h5M8 12h8m-8 4h6"',check:'path d="m5 12 4 4L20 5"',shield:'path d="m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6l9-4Z"/><path d="m8 12 3 3 5-6"',filter:'path d="M3 5h18M6 12h12M10 19h4"',user:'circle cx="12" cy="8" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"',bell:'path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 9h18c0-1-3-2-3-9M9 21h6"',upload:'path d="M12 16V3m-5 5 5-5 5 5M3 16v5h18v-5"',download:'path d="M12 3v13m-5-5 5 5 5-5M3 17v4h18v-4"',plus:'path d="M12 4v16M4 12h16"',mail:'rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 5 10 8L22 5"',building:'path d="M4 22V3h12v19m0-14h5v14H1M8 7h4M8 11h4M8 15h4m-4 7v-3h4v3"',info:'circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"',chevron:'path d="m9 5 7 7-7 7"',spark:'path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z"',eye:'path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"',trash:'path d="M3 6h18M9 6V3h6v3M5 6l1 16h12l1-16M10 10v8m4-8v8"',grid:'rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"'};
 const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true"><${paths[name]||paths.briefcase}/></svg>`;
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const $=(s,root=document)=>root.querySelector(s), $$=(s,root=document)=>[...root.querySelectorAll(s)];
 const params=new URLSearchParams(location.search), app=$('#careerApp');
 let jobs=[],jobsError='',selectedFile=null,toastTimer;
 const savedJobIds=new Set(),pendingSaves=new Set();let savedJobsReady=false;
 function saveButton(job,iconOnly=false){const saved=savedJobIds.has(job.id);return `<button type="button" class="${iconOnly?'save-job':'button secondary'} ${saved?'is-saved':''}" data-save="${job.id}" aria-pressed="${saved}" aria-label="${saved?'Hủy lưu':'Lưu'} việc ${esc(job.title)}" ${pendingSaves.has(job.id)?'disabled aria-busy="true"':''}>${icon('bookmark')}${iconOnly?'':`<span>${saved?'Đã lưu':'Lưu tin'}</span>`}</button>`}
 async function loadSavedJobs(){const list=await api('workspace/saved');savedJobIds.clear();list.forEach(j=>savedJobIds.add(j.id));savedJobsReady=true}
 function syncSaveButtons(){
  $$('[data-save]').forEach(b=>{const id=Number(b.dataset.save),saved=savedJobIds.has(id),busy=pendingSaves.has(id),job=jobs.find(j=>j.id===id);b.classList.toggle('is-saved',saved);b.setAttribute('aria-pressed',String(saved));b.setAttribute('aria-label',(saved?'Hủy lưu':'Lưu')+' việc '+(job?.title||'này'));b.disabled=busy;if(busy)b.setAttribute('aria-busy','true');else b.removeAttribute('aria-busy');const label=$('span',b);if(label)label.textContent=saved?'Đã lưu':'Lưu tin'});
 }
 async function toggleSavedJob(id){
  if(!requireCandidate()||pendingSaves.has(id))return;
  pendingSaves.add(id);syncSaveButtons();
  try{if(!savedJobsReady)await loadSavedJobs();const wasSaved=savedJobIds.has(id);await api('workspace/saved/'+id,wasSaved?'DELETE':'POST');wasSaved?savedJobIds.delete(id):savedJobIds.add(id);toast(wasSaved?'Đã hủy lưu việc làm.':'Đã lưu việc làm.');if($('#homeSidebar'))void loadHomeSidebar()}
  catch(error){toast(error.message)}finally{pendingSaves.delete(id);syncSaveButtons()}
 }
 const salary=job=>job.salaryMin==null?'Thỏa thuận':`${job.salaryMin} – ${job.salaryMax} triệu`;
 const logo=c=>`<span class="company-logo ${esc(c.color)}" aria-hidden="true">${esc(c.initials)}</span>`;
 const button=(label,href,kind='')=>`<a class="button ${kind}" href="${href}">${label}</a>`;
 const empty=(name,title,copy,action='')=>`<div class="empty-state"><div class="empty-icon">${icon(name)}</div><h3>${title}</h3><p>${copy}</p>${action}</div>`;
 const notice=(text,kind='')=>`<div class="notice ${kind}">${icon('info')}<div>${text}</div></div>`;
 const field=(name,label,placeholder='',type='text',wide=false,required=false)=>`<div class="field ${wide?'wide':''}"><label for="${name}">${label}${required?' <span class="required">*</span>':''}</label><input id="${name}" name="${name}" type="${type}" placeholder="${placeholder}" ${required?'required':''} maxlength="${({fullName:150,email:150,authEmail:150,authName:150,phone:30,cvPhone:30,legalName:200,taxCode:30,companyWebsite:300,jobDistrict:150,jobExperience:150,requiredSkills:450})[name]||(type==='email'?150:200)}"></div>`;
 const area=(name,label,placeholder,required=false)=>`<div class="field wide"><label for="${name}">${label}${required?' <span class="required">*</span>':''}</label><textarea id="${name}" name="${name}" placeholder="${placeholder}" maxlength="12000" ${required?'required':''}></textarea></div>`;
 const cityOptions='<option value="">Tất cả tỉnh / thành phố</option><option>Hồ Chí Minh</option><option>Hà Nội</option><option>Đà Nẵng</option>';
 function toast(text){clearTimeout(toastTimer);$('#toast').textContent=text;$('#toast').hidden=false;toastTimer=setTimeout(()=>$('#toast').hidden=true,6500)}
 function dialog(html){$('#dialogContent').innerHTML=html;const title=$('#dialogContent h2');if(title){title.id='dialogTitle';$('#mainDialog').setAttribute('aria-labelledby','dialogTitle')}else $('#mainDialog').setAttribute('aria-label','Thông tin chi tiết');$('#mainDialog').showModal()}
 function initShell(){
  window.addEventListener('beforeunload',event=>{if(document.querySelector('[data-dirty=true]')){event.preventDefault();event.returnValue=''}});
  $$('[data-icon]').forEach(n=>n.innerHTML=icon(n.dataset.icon));
  const theme=$('#themeToggle');
  const sync=()=>{const dark=document.documentElement.dataset.theme==='dark';theme.innerHTML=icon(dark?'sun':'moon');theme.setAttribute('aria-label',`Chuyển giao diện ${dark?'sáng':'tối'}`);theme.setAttribute('aria-pressed',String(dark))};sync();
  theme.onclick=()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem('recruitai-career-theme',document.documentElement.dataset.theme)}catch{}sync()};
  $('#menuToggle').onclick=()=>{const open=$('#mainNav').classList.toggle('open');$('#menuToggle').setAttribute('aria-expanded',String(open))};
  $('#closeDialog').onclick=()=>$('#mainDialog').close();
  $('#mainDialog').addEventListener('click',e=>{if(e.target===$('#mainDialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()}});
  $$('[data-nav]').forEach(a=>{if(a.dataset.nav===app?.dataset.page){a.classList.add('active');a.setAttribute('aria-current','page')}});
  document.addEventListener('click',e=>{const gate=e.target.closest('[data-auth]');if(gate)authGate(gate.dataset.auth)});
 }
 async function loadJobs(){
  try{const response=await fetch('/api/jobs',{headers:{Accept:'application/json'}});if(!response.ok)throw new Error('Không tải được việc làm từ SQL Server.');const data=await response.json();if(!Array.isArray(data))throw new Error('Dữ liệu việc làm chưa đúng định dạng.');jobs=data;jobsError=''}
  catch(error){jobs=[];jobsError=error.message}
 }
 function card(job){return `<article class="job-card"><div class="job-card-head">${logo(job.company)}<div><a class="job-title" href="/Jobs/${job.id}">${esc(job.title)}</a><p class="company-name">${esc(job.company.name)}</p></div></div>${saveButton(job,true)}<div class="job-meta"><span class="salary">${icon('wallet')}${salary(job)}</span><span>${icon('location')}${esc(job.city)}</span><span>${icon('briefcase')}${esc(job.experience)}</span></div><div class="tags">${job.skills.split(',').slice(0,3).map(s=>`<span class="tag">${esc(s)}</span>`).join('')}<span class="tag">${esc(job.workMode)}</span></div><div class="cv-job-hint">${resumeMatches.has(job.id)?`Kỹ năng phù hợp: ${resumeMatches.get(job.id).matchedSkills.map(esc).join(", ")}`:""}</div><div class="job-card-bottom"><span>${job.urgent?'<span class="urgent">Đang cần nhân lực</span>':`${icon('clock')} Còn ${Math.max(0,Math.ceil((new Date(job.deadline)-Date.now())/86400000))} ngày ứng tuyển`}</span><span class="demo-mini">${job.isDemo?'Tin minh họa':'Đang tuyển'}</span><a href="/Jobs/${job.id}" class="text-link" style="min-height:20px;font-size:10px">Xem chi tiết ${icon('chevron')}</a></div></article>`}
 let resumeMatches=new Map();
 async function loadResumeRecommendations(){
  if(session?.role!=='Candidate')return;
  const status=$('#resumeRecommendationStatus');if(!status)return;
  status.textContent='Đang tìm việc theo CV chính…';
  try{
   const result=await api('workspace/recommended-jobs');
   if(!result.resumeId){status.innerHTML='Chọn CV chính để xem việc làm phù hợp. <a href="/Candidate?tab=resumes">Chọn CV chính</a>';return}
   resumeMatches=new Map(result.matches.map((match,index)=>[match.jobId,{...match,rank:index}]));
   status.innerHTML='Gợi ý từ <strong>'+esc(result.resumeName)+'</strong> dựa trên kỹ năng trùng với yêu cầu tuyển dụng. <a href="/Candidate?tab=resumes">Đổi CV chính</a>'+(result.matches.length?'':'<p>Chưa có tin đang tuyển trùng kỹ năng trong CV. Bạn vẫn có thể xem tất cả việc làm.</p>');
   const sort=$('#sortJobs');if(!sort.querySelector('option[value="recommended"]'))sort.insertAdjacentHTML('afterbegin','<option value="recommended">Phù hợp CV chính</option>');
   if((params.get('sort')==='recommended'||!params.has('sort')&&sort.value==='newest')&&result.matches.length)sort.value='recommended';
   filterJobs(false);
  }catch(error){status.innerHTML=esc(error.message)+' <button type="button" class="plain-button text-link" id="retryResumeRecommendations">Thử lại</button>';$('#retryResumeRecommendations').onclick=loadResumeRecommendations}
 }
 function companySpotlight(){
  const groups=new Map();
  for(const job of jobs){
   // /api/jobs already returns only published, unexpired jobs; its DTO has no status.
   if(job.isDemo||!job.company?.id)continue;
   const key=job.company.id;if(!groups.has(key))groups.set(key,{company:job.company,jobs:[]});groups.get(key).jobs.push(job);
  }
  const companies=[...groups.values()].sort((a,b)=>b.jobs.length-a.jobs.length||a.company.name.localeCompare(b.company.name,'vi')).slice(0,3);
  return `<section class="panel home-side-card home-company-promo"><div class="home-company-kicker">${icon('building')} Khám phá nhà tuyển dụng</div><h3>Công ty đang tuyển</h3><p>Tìm hiểu nơi bạn có thể bắt đầu chặng đường tiếp theo.</p>${companies.length?companies.map(({company,jobs:list})=>`<article class="home-company-item"><div class="home-company-identity">${logo(company)}<div><strong>${esc(company.name)}</strong><small>${esc(company.industry)}</small></div></div><div class="home-company-vacancies">${list.length} tin đang tuyển</div><a class="home-company-job" href="/Jobs/${Number(list[0].id)}">${esc(list[0].title)}</a><a class="home-side-link" href="/?q=${encodeURIComponent(company.name)}">Xem việc làm ${icon('arrow')}</a></article>`).join(''):`<p>${jobsError?'Chưa tải được thông tin công ty. Vui lòng tải lại trang.':'Chưa có công ty có tin tuyển dụng đang mở.'}</p>`}<div class="home-company-cta"><strong>Bạn đang tìm nhân sự?</strong><a class="home-side-link" href="/Recruiter?tab=create">Đăng tin tuyển dụng ${icon('arrow')}</a></div></section>`;
 }
 async function loadHomeSidebar(){
  const root=$('#homeSidebar');if(!root)return;
  const spotlight=companySpotlight();
  if(!session?.authenticated||session.role!=='Candidate'){
   root.innerHTML=spotlight;
   return;
  }
  const candidateCard=`<section class="panel home-side-card home-cv-card"><span class="home-side-icon">${icon('document')}</span><h3>Chuẩn bị cho cơ hội mới</h3><p>Tạo CV, lưu việc quan tâm và theo dõi hồ sơ trong tài khoản ứng viên.</p>${button('Hồ sơ của bạn '+icon('arrow'),'/Candidate','full')}</section>`;
  root.innerHTML=spotlight+candidateCard+['CV chính của bạn','Hồ sơ ứng tuyển','Việc đã lưu'].map((title,i)=>`<section class="panel home-side-card" id="homeSide${i}" aria-live="polite"><h3>${title}</h3><p>Đang tải…</p></section>`).join('');
  const sections=[
   ['workspace/resumes',list=>{
    const cv=list.find(r=>r.isPrimary);
    return `<span class="home-side-icon">${icon('document')}</span><h3>CV chính của bạn</h3>${cv?`<span class="home-side-badge">Đang dùng để gợi ý việc</span><strong class="home-cv-name">${esc(cv.name)}</strong><p>Chọn CV phù hợp với hướng đi tiếp theo của bạn.</p>${button('Xem CV '+icon('arrow'),'/Candidate?tab=resumes','full')}<a class="home-side-link" href="/Candidate?tab=resumes">Đổi CV chính</a>`:`<p>${list.length?'Bạn chưa chọn CV chính. Chọn một CV để nhận gợi ý việc làm.':'Thêm CV để bắt đầu tìm công việc phù hợp với kỹ năng của bạn.'}</p>${button(list.length?'Chọn CV chính':'Tạo / tải CV lên',list.length?'/Candidate?tab=resumes':'/Candidate?tab=builder','full')}`}`;
   }],
   ['workspace/applications',list=>`<h3>Hồ sơ ứng tuyển</h3><div class="home-application-stats">${[[list.length,'Đã gửi'],[list.filter(a=>a.status==='Reviewing').length,'Đang xem xét'],[list.filter(a=>a.status==='Interview').length,'Mời phỏng vấn']].map(([count,label])=>`<div><strong>${count}</strong><span>${label}</span></div>`).join('')}</div>${!list.length?'<p>Hành trình ứng tuyển của bạn bắt đầu từ một công việc phù hợp.</p>':''}<a class="home-side-link" href="/Candidate?tab=applications">Xem hồ sơ đã gửi ${icon('arrow')}</a>`],
   ['workspace/saved',list=>`<div class="home-side-heading"><h3>Việc đã lưu</h3><span class="home-side-count">${list.length}</span></div>${list.length?`<div class="home-saved-list">${list.slice(0,3).map(j=>`<a href="/Jobs/${Number(j.id)}"><strong>${esc(j.title)}</strong><span>${icon('location')}${esc(j.city)}</span></a>`).join('')}</div><a class="home-side-link" href="/Candidate?tab=saved">Xem tất cả ${icon('arrow')}</a>`:'<p>Bấm biểu tượng lưu trên tin bạn quan tâm để xem lại tại đây.</p>'}`]
  ];
  await Promise.all(sections.map(async([path,render],i)=>{
   const target=$('#homeSide'+i);try{const list=await api(path);if(root.isConnected&&target?.isConnected){target.innerHTML=render(list);if(i===0)target.classList.add('home-cv-card')}}
   catch(error){if(target?.isConnected){target.innerHTML='<h3>'+['CV chính của bạn','Hồ sơ ứng tuyển','Việc đã lưu'][i]+'</h3><p>Chưa tải được dữ liệu. Vui lòng thử lại.</p><button type="button" class="plain-button home-side-link">Thử lại</button>';$('button',target).onclick=()=>loadHomeSidebar()}}
  }));
 }
 async function home(){
  app.innerHTML=`<section class="hero"><div class="container hero-inner"><div class="hero-copy"><div class="hero-kicker"><span class="tiny-dot"></span>Khởi đầu mới, từ công việc phù hợp</div><h1>Cơ hội tiếp theo của bạn<br>bắt đầu từ đây.</h1><p>Khám phá việc làm, tìm hiểu nhà tuyển dụng và tự tin gửi CV.<br>Để mỗi ngày đi làm là một bước tiến.</p><form class="search-form" id="jobSearch"><div class="search-field">${icon('search')}<label class="sr-only" for="keyword">Tên công việc, kỹ năng hoặc công ty</label><input id="keyword" placeholder="Vị trí, kỹ năng hoặc tên công ty" value="${esc(params.get('q')||'')}"></div><div class="search-field location">${icon('location')}<label class="sr-only" for="city">Địa điểm làm việc</label><select id="city">${cityOptions}</select></div><button class="button" type="submit">${icon('search')} Tìm việc làm</button></form><div class="popular"><span>Tìm kiếm phổ biến:</span>${['Lập trình viên giao diện','Tiếp thị','Phân tích','Thực tập sinh'].map(q=>`<button type="button" data-keyword="${q}">${q}</button>`).join('')}</div></div><div class="hero-art" aria-hidden="true"><div class="orbit"></div><div class="art-card"><div class="art-icon">${icon('briefcase')}</div><div class="art-lines"><strong>Công việc bạn đang tìm</strong><span>Gần hơn một bước.</span></div></div><span class="art-check">${icon('check')}</span><div class="art-card second"><div class="art-icon">${icon('document')}</div><div class="art-lines"><strong>CV của riêng bạn</strong><span>Sẵn sàng cho cơ hội mới.</span></div></div></div></div></section><div class="container"><div class="category-strip" aria-label="Ngành nghề">${[['code','Công nghệ','Phần mềm & kỹ thuật'],['megaphone','Tiếp thị','Nội dung & thương hiệu'],['chart','Kinh doanh','Bán hàng & phát triển'],['pen','Thiết kế','Sáng tạo & sản phẩm'],['grid','Dữ liệu','Phân tích & vận hành'],['people','Tất cả ngành','Khám phá cơ hội mới']].map(([i,n,t])=>`<button class="category" data-category="${n==='Tất cả ngành'?'':n}" aria-pressed="false"><span class="category-icon">${icon(i)}</span><span><strong>${n}</strong><small>${t}</small></span></button>`).join('')}</div><div class="section-top"><div><h2>Việc làm dành cho bạn <span class="live-dot"></span></h2><p>Khám phá những vị trí phù hợp với hành trình của bạn.</p></div><button class="plain-button text-link" id="nearMe">${icon('location')} Chọn nơi bạn muốn làm</button></div><div class="discovery"><aside class="panel filter-panel" id="filterPanel"><div class="filter-heading"><strong>${icon('filter')} Bộ lọc tìm kiếm</strong><button class="plain-button" id="resetFilters">Đặt lại</button><button class="plain-button filter-expand" id="expandFilters" aria-expanded="false" style="display:none">Mở bộ lọc</button></div><div class="filter-groups"><div class="filter-group"><label class="filter-title" for="categoryFilter">Ngành nghề</label><select id="categoryFilter"><option value="">Tất cả ngành nghề</option>${['Công nghệ','Tiếp thị','Kinh doanh','Thiết kế','Dữ liệu','Khác'].map(s=>`<option>${s}</option>`).join('')}</select></div><div class="filter-group"><fieldset><legend>Hình thức làm việc</legend>${['Tại văn phòng','Kết hợp tại văn phòng và từ xa','Từ xa'].map(s=>`<label class="check"><input type="checkbox" name="mode" value="${s}">${s}</label>`).join('')}</fieldset></div><div class="filter-group"><label class="filter-title" for="salaryFilter">Mức lương</label><select id="salaryFilter"><option value="0">Tất cả mức lương</option><option value="10">Từ 10 triệu</option><option value="15">Từ 15 triệu</option><option value="20">Từ 20 triệu</option><option value="30">Từ 30 triệu</option></select></div><div class="filter-group"><label class="filter-title" for="experienceFilter">Kinh nghiệm</label><select id="experienceFilter"><option value="">Tất cả kinh nghiệm</option><option>Không yêu cầu</option><option>Thực tập sinh</option><option>1–3 năm</option><option>2–4 năm</option></select></div><div class="filter-group"><label class="check"><input type="checkbox" id="urgentOnly">Đang cần nhân lực</label></div></div></aside><section aria-label="Danh sách việc làm"><div class="results-toolbar"><span id="resultCount" role="status">Đang tải việc làm…</span><label>Sắp xếp: <select id="sortJobs" aria-label="Sắp xếp việc làm"><option value="newest">Mới nhất</option><option value="salary">Lương cao nhất</option><option value="urgent">Cần nhân lực</option></select></label></div><div class="job-list" id="jobList"><div class="panel load-state">Đang kết nối dữ liệu việc làm…</div></div><div class="demo-banner">Bản xem trước: các tin có nhãn “Tin minh họa” là dữ liệu mẫu trong SQL Server, không phải tin tuyển dụng thực tế.</div></section><aside class="side-column home-sidebar" id="homeSidebar" aria-label="Hồ sơ và việc làm của bạn"></aside></div></div><section class="employer-banner"><div class="container"><div><h2>Đội ngũ tiếp theo của bạn đang ở đây.</h2><p>Đăng tin, nhận hồ sơ và đối chiếu CV với JD trong cùng một không gian.</p></div>${button(`Dành cho nhà tuyển dụng ${icon('arrow')}`,'/Recruiter','secondary')}</div></section>`;
  if(session?.role==='Candidate')$('.results-toolbar').insertAdjacentHTML('beforebegin','<div class="cv-job-hint" id="resumeRecommendationStatus" role="status"></div>');
  if(params.get('city'))$('#city').value=params.get('city');
  $('#jobSearch').onsubmit=e=>{e.preventDefault();filterJobs();$('#jobList').scrollIntoView({block:'start',behavior:'smooth'})};
  $$('#filterPanel input,#filterPanel select,#sortJobs').forEach(n=>n.onchange=filterJobs);
  $$('[data-keyword]').forEach(b=>b.onclick=()=>{$('#keyword').value=b.dataset.keyword;filterJobs()});
  $$('[data-category]').forEach(b=>b.onclick=()=>{$('#categoryFilter').value=b.dataset.category;filterJobs()});
  $('#resetFilters').onclick=()=>{$('#jobSearch').reset();$$('#filterPanel input').forEach(n=>n.checked=false);$$('#filterPanel select').forEach(n=>n.selectedIndex=0);filterJobs()};
  $('#nearMe').onclick=()=>{$('#city').focus();toast('Chọn tỉnh/thành phố bạn muốn làm việc. Chưa sử dụng vị trí GPS hoặc khoảng cách thực tế.')};
  $('#expandFilters').onclick=()=>{const open=$('#filterPanel').classList.toggle('expanded');$('#expandFilters').setAttribute('aria-expanded',String(open));$('#expandFilters').textContent=open?'Thu gọn':'Mở bộ lọc'};
  await loadJobs();
  const experienceSelect=$('#experienceFilter');experienceSelect.innerHTML='<option value="">Tất cả kinh nghiệm</option>'+[...new Set(jobs.map(j=>normalizeExperience(j.experience)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi')).map(v=>`<option>${esc(v)}</option>`).join('');
  restoreSearch();filterJobs(false);
  window.addEventListener('popstate',()=>{if(app?.dataset.page==='home'){restoreSearch();filterJobs(false)}});
  void loadHomeSidebar();
  await loadResumeRecommendations();
 }
 function normalizeExperience(value){return String(value||'').trim().replace(/(\d)\s*[-–—]\s*(\d)/g,'$1–$2').replace(/\s+/g,' ')}
 function restoreSearch(){
  const state=window.RecruitUX?.searchState(new URLSearchParams(location.search));if(!state)return;
  for(const [id,key] of [['keyword','q'],['city','city'],['categoryFilter','category'],['salaryFilter','salary'],['experienceFilter','experience'],['sortJobs','sort']])$('#'+id).value=state[key];
  $$('input[name=mode]').forEach(n=>n.checked=state.modes.includes(n.value));$('#urgentOnly').checked=state.urgent;
 }
 function filterJobs(save=true){
  const norm=window.RecruitUX.normalize;
  const q=norm($('#keyword').value.trim()),city=$('#city').value,category=$('#categoryFilter').value;
  const modes=$$('input[name=mode]:checked').map(n=>n.value),minimum=Number($('#salaryFilter').value),experience=$('#experienceFilter').value;
  let filtered=jobs.filter(j=>(!q||norm([j.title,j.company.name,j.skills].join(' ')).includes(q))&&(!city||j.city===city)&&(!category||j.category===category)&&(!modes.length||modes.includes(j.workMode))&&(!minimum||j.salaryMin>=minimum)&&(!experience||normalizeExperience(j.experience)===experience)&&(!$('#urgentOnly').checked||j.urgent));
  if(save&&window.RecruitUX){const query=window.RecruitUX.searchQuery({q:$('#keyword').value,city,category,modes,salary:minimum,experience,sort:$('#sortJobs').value,urgent:$('#urgentOnly').checked});history.replaceState(null,'',location.pathname+(query?'?'+query:''))}
  if($('#sortJobs').value==='recommended')filtered=filtered.filter(j=>resumeMatches.has(j.id)).sort((a,b)=>resumeMatches.get(a.id).rank-resumeMatches.get(b.id).rank);
  if($('#sortJobs').value==='salary')filtered.sort((a,b)=>(b.salaryMax??0)-(a.salaryMax??0));
  if($('#sortJobs').value==='urgent')filtered.sort((a,b)=>Number(b.urgent)-Number(a.urgent));
  $('#resultCount').innerHTML=`Tìm thấy <strong>${filtered.length} việc làm</strong>${city?` tại ${esc(city)}`:''}`;
  $('#jobList').innerHTML=jobsError?empty('info','Chưa tải được việc làm',esc(jobsError),'<button class="button" id="retryJobs">Thử lại</button>'):filtered.length?filtered.map(card).join(''):empty('search','Chưa có công việc phù hợp','Thử đổi từ khóa, địa điểm hoặc giảm bớt bộ lọc.','<button class="button secondary" id="clearSearch">Xóa bộ lọc</button>');
  window.RecruitPagination?.refresh();window.RecruitPagination?.reset($('#jobList'));
  $('#clearSearch')?.addEventListener('click',()=>$('#resetFilters').click());
  $('#retryJobs')?.addEventListener('click',async()=>{await loadJobs();filterJobs()});
  $$('[data-category]').forEach(b=>{const on=b.dataset.category===category;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))});
 }
 async function jobDetail(){
  app.innerHTML='<div class="container load-state">Đang tải thông tin công việc…</div>';
  let job;try{job=await api('jobs/'+Number(location.pathname.split('/').pop()))}catch(error){jobsError=error.message}
  if(!job){app.innerHTML=`<div class="container">${empty('search',jobsError?'Chưa tải được công việc':'Không tìm thấy công việc',jobsError||'Tin này có thể đã hết hạn hoặc không còn hiển thị.',button('Khám phá việc làm','/'))}</div>`;return}
  document.title=`${job.title} · RecruitAI`;
  app.innerHTML=`<div class="container"><div class="page-heading"><div class="breadcrumbs"><a href="/">Việc làm</a>${icon('chevron')}<span>${esc(job.category)}</span></div></div><div class="detail-grid"><div class="content-stack"><section class="panel job-detail-head"><div class="row">${logo(job.company)}<div><strong>${esc(job.company.name)}</strong><p>${esc(job.company.industry)}</p></div><span class="spacer"></span>${job.urgent?'<span class="urgent">Đang cần nhân lực</span>':''}</div><h1>${esc(job.title)}</h1><div class="job-meta"><span class="salary">${icon('wallet')}${salary(job)}</span><span>${icon('location')}${esc(job.district)}, ${esc(job.city)}</span><span>${icon('clock')}Hạn nộp ${new Date(job.deadline).toLocaleDateString('vi-VN')}</span></div><div class="tags">${job.skills.split(',').map(s=>`<span class="tag">${esc(s)}</span>`).join('')}</div><div class="detail-actions"><button class="button" id="applyJob">${icon('upload')}Ứng tuyển ngay</button>${saveButton(job)}</div></section>${job.isDemo?notice('Tin minh họa cho bản thiết kế. Không tiếp nhận hồ sơ hoặc gửi CV đến doanh nghiệp này.'):''}${[['Mô tả công việc',job.description],['Yêu cầu ứng viên',job.requirements],['Quyền lợi',job.benefits]].map(([title,text])=>`<section class="panel detail-section"><h2>${title}</h2><p>${esc(text)}</p></section>`).join('')}</div><aside class="panel detail-summary"><h3>Thông tin chung</h3>${[['wallet','Mức lương',salary(job)],['briefcase','Kinh nghiệm',job.experience],['clock','Hình thức',job.employmentType],['building','Cách làm việc',job.workMode],['people','Số lượng tuyển',`${job.vacancies} người`],['location','Địa điểm',`${job.district}, ${job.city}`]].map(([i,l,v])=>`<div class="fact">${icon(i)}<div><small>${l}</small><strong>${esc(v)}</strong></div></div>`).join('')}<div class="safe-note">${icon('shield')}<span>Không thu phí ứng tuyển. Hãy kiểm tra thông tin trước khi gửi hồ sơ.</span></div></aside></div></div>`;
  const canPreviewApplication=job.isDemo&&jobState(job)==='Published';
  if(canPreviewApplication)$('#applyJob').textContent='Xem trước ứng tuyển';
  else if(job.canApply===false){$('#applyJob').disabled=true;$('#applyJob').textContent='Tin đã ngừng nhận hồ sơ'}
  $('#applyJob').onclick=()=>{if(!requireCandidate())return;if(job.isDemo){dialog(`<h2>Chuẩn bị hồ sơ ứng tuyển</h2><p>${esc(job.title)} · ${esc(job.company.name)}</p>${notice('Đây là tin minh họa. Hồ sơ sẽ không được gửi.')}<p>Bạn có thể tạo CV hoặc xem trước luồng lựa chọn hồ sơ.</p><label class="cv-upload" for="applyFile">${icon('upload')}<strong>Chọn CV PDF hoặc DOCX</strong><span>Tối đa 10 MiB · Chỉ xem trước trên thiết bị</span></label><input type="file" id="applyFile" class="sr-only" accept=".pdf,.docx"><p id="applyFileStatus" role="status"></p><div class="field mt"><label for="coverLetter">Lời giới thiệu</label><textarea id="coverLetter" placeholder="Chia sẻ ngắn gọn vì sao bạn phù hợp…" maxlength="4000"></textarea></div><div class="row mt">${button('Tạo CV','/Candidate?tab=builder','secondary')}<button class="button" disabled>Gửi hồ sơ (chưa khả dụng)</button></div>`);$('#applyFile').onchange=e=>{const f=e.target.files[0],error=validateFile(f);$('#applyFileStatus').textContent=error||(f?`${f.name} · Đã chọn trên thiết bị, chưa gửi`:'Chưa chọn CV')}}else applyDialog(job)};
 }
 const candidateTabs=[['profile','user','Thông tin cá nhân'],['resumes','document','CV của tôi'],['builder','pen','Tạo CV mới'],['applications','briefcase','Việc đã ứng tuyển'],['saved','bookmark','Việc đã lưu'],['notifications','bell','Thông báo']];
 const recruiterTabs=[['overview','grid','Tổng quan'],['jobs','briefcase','Tin tuyển dụng'],['create','plus','Đăng tin mới'],['applications','people','Hồ sơ ứng tuyển'],['verification','shield','Xác minh doanh nghiệp'],['notifications','mail','Gửi phản hồi']];
 function workspace(role){
  const recruiter=role==='recruiter',tabs=recruiter?recruiterTabs:candidateTabs;
  const title=recruiter?'Không gian AI xét CV':'Hồ sơ của bạn, cơ hội của bạn.';
  app.innerHTML=`<div class="container"><div class="page-heading"><div class="breadcrumbs"><a href="/">Trang chủ</a>${icon('chevron')}<span>${recruiter?'Nhà tuyển dụng':'Ứng viên'}</span></div><h1>${title}</h1><p>${recruiter?'Đối chiếu CV với JD, rà soát bằng chứng và gửi kết quả cho ứng viên.':'Chuẩn bị một hồ sơ chỉn chu và theo dõi từng bước ứng tuyển.'}</p></div><div class="workspace"><aside class="panel workspace-sidebar"><div class="sidebar-person"><span class="avatar">${icon(recruiter?'building':'user')}</span><strong>${recruiter?'Doanh nghiệp của bạn':'Chào bạn!'}</strong><small>${esc(session.email)}</small></div><nav class="side-nav" aria-label="${recruiter?'Quản lý tuyển dụng':'Quản lý hồ sơ'}">${tabs.map(([key,i,text])=>`<button data-worktab="${key}">${icon(i)}${text}</button>`).join('')}${recruiter?'<a href="/Matching">'+icon('spark')+'Công cụ đối chiếu CV</a><a href="/ReviewResults">'+icon('chart')+'Kết quả xét CV</a>':''}</nav><div class="sidebar-help">${icon('shield')} Thông tin của bạn chỉ được gửi khi bạn chủ động xác nhận.</div></aside><div class="content-stack" id="workspaceContent"></div></div></div>`;
  $$('[data-worktab]').forEach(b=>b.onclick=()=>selectTab(b.dataset.worktab,recruiter));
  selectTab(params.get('tab')||(recruiter?'overview':'profile'),recruiter);
 }
 function workspaceTabUrl(tab){
  const query=new URLSearchParams({tab}),current=new URLSearchParams(location.search),id=current.get('application');
  if(current.get('tab')===tab&&['applications','notifications'].includes(tab)&&/^[1-9]\d*$/.test(id||''))query.set('application',id);
  if(current.get('tab')===tab&&tab==='notifications'&&/^[1-9]\d*$/.test(current.get('job')||''))query.set('job',current.get('job'));
  if(current.get('tab')===tab)for(const key of ['edit','copy','appJob','appStatus','appQ','jobQ','jobState'])if(current.has(key))query.set(key,current.get(key));
  return location.pathname+'?'+query;
 }
 function selectTab(tab,recruiter){
  if(document.querySelector('[data-dirty=true]')&&!window.confirm('Tin tuyển dụng có thay đổi chưa lưu. Bạn có muốn rời mục này?'))return;
  const allowed=(recruiter?recruiterTabs:candidateTabs).map(t=>t[0]);if(!allowed.includes(tab))tab=allowed[0];
  $$('[data-worktab]').forEach(b=>{const on=b.dataset.worktab===tab;b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
  history.replaceState(null,'',workspaceTabUrl(tab));
  syncMainNav();
  if(!recruiter){const labels={profile:['Hồ sơ cá nhân','Cập nhật thông tin để nhà tuyển dụng hiểu rõ hơn về bạn.'],resumes:['CV của tôi','Quản lý CV và chuẩn bị hồ sơ cho cơ hội tiếp theo.'],builder:['Tạo CV mới','Trình bày kinh nghiệm và kỹ năng của bạn trong một CV rõ ràng.'],applications:['Việc đã ứng tuyển','Theo dõi trạng thái và phản hồi cho từng hồ sơ bạn đã gửi.'],saved:['Việc đã lưu','Những cơ hội bạn muốn quay lại.'],notifications:['Thông báo','Cập nhật hồ sơ và phản hồi mới từ nhà tuyển dụng.']};const [title,description]=labels[tab];$('.page-heading h1').textContent=title;$('.page-heading>p').textContent=description;document.title=title+' · RecruitAI'}
  recruiter?recruiterPanel(tab):candidatePanel(tab);
 }
 let workspaceRequestVersion=0;
 function profileFields(){return `${field('fullName','Họ và tên','Nguyễn Văn An','text',false,true)}${field('email','Email liên hệ','ban@example.com','email',false,true)}${field('phone','Số điện thoại','Số điện thoại của bạn','tel')}${field('desiredTitle','Vị trí mong muốn','VD: Lập trình viên giao diện')}<div class="field"><label for="profileCity">Tỉnh / thành phố</label><select id="profileCity" name="profileCity">${cityOptions}</select></div>${field('portfolio','Trang web / Hồ sơ năng lực','https://','url')}${area('summary','Giới thiệu bản thân','Kinh nghiệm, điểm mạnh và mục tiêu nghề nghiệp của bạn.')}`}
 function previewCandidatePanel(tab){
  const root=$('#workspaceContent');
  if(tab==='profile'){
   root.innerHTML=`${notice('Bạn đang xem trước hồ sơ. Đăng nhập sẽ được mở khi API xác thực sẵn sàng.')}<section class="panel section-card"><div class="card-heading"><div><h2>Thông tin cá nhân</h2><p>Giúp nhà tuyển dụng hiểu rõ hơn về bạn.</p></div><span class="status-pill">Bản nháp</span></div><form id="profileForm"><div class="form-grid">${profileFields()}</div><div class="form-actions"><p>Thông tin chưa được gửi hoặc lưu vào tài khoản.</p><button class="button" type="submit">Xem trước hồ sơ</button></div></form></section>`;
   $('#profileForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);dialog(`<h2>${esc(f.get('fullName'))}</h2><p>${esc(f.get('desiredTitle'))}</p><p>${esc(f.get('email'))} · ${esc(f.get('phone'))}</p><p style="white-space:pre-line">${esc(f.get('summary'))}</p>${notice('Bản xem trước trên thiết bị, chưa lưu vào tài khoản.')}<button class="button mt" data-auth="lưu hồ sơ">Lưu vào tài khoản</button>`)};
  } else if(tab==='resumes'){
   root.innerHTML=`<section class="panel section-card"><div class="card-heading"><div><h2>CV của tôi</h2><p>Chuẩn bị CV sẵn sàng cho cơ hội tiếp theo.</p></div><button class="button small" id="goBuilder">${icon('plus')}Tạo CV</button></div><label class="cv-upload" for="resumeFile">${icon('upload')}<strong>Kéo thả hoặc chọn CV của bạn</strong><span>PDF, DOCX · Tối đa 10 MiB mỗi tệp</span><span>Chọn để xem trước, chưa tải lên máy chủ</span></label><input id="resumeFile" type="file" class="sr-only" accept=".pdf,.docx"><div id="resumeStatus" role="status"></div><div id="resumePreview"></div></section>${notice('CV và thông tin cá nhân không được lưu trong trình duyệt. Tính năng lưu CV vào tài khoản sẽ kết nối API sau.','neutral')}`;
   $('#goBuilder').onclick=()=>selectTab('builder',false);
   const input=$('#resumeFile'),drop=$('.cv-upload');input.onchange=()=>showResume(input.files[0]);
   ['dragover','drop'].forEach(event=>drop.addEventListener(event,e=>{e.preventDefault();if(event==='drop'){if(e.dataTransfer.files.length!==1){$('#resumeStatus').textContent='Vui lòng chọn một CV mỗi lần.';return}showResume(e.dataTransfer.files[0])}}));
  } else if(tab==='builder'){
   root.innerHTML=`${notice('Tạo CV và in thành PDF ngay trên thiết bị. Việc lưu vào tài khoản cần API xác thực.')}<section class="panel section-card"><div class="card-heading"><div><h2>Tạo một CV mang dấu ấn của bạn</h2><p>Điền thông tin, xem trước và chọn In / Lưu PDF.</p></div></div><form id="cvBuilder"><div class="form-grid">${field('cvName','Họ và tên','Họ và tên của bạn','text',false,true)}${field('cvTitle','Chức danh','Vị trí bạn hướng đến','text',false,true)}${field('cvEmail','Email','ban@example.com','email',false,true)}${field('cvPhone','Điện thoại','Số điện thoại')}${area('cvSummary','Giới thiệu','Tóm tắt kinh nghiệm và định hướng nghề nghiệp.')}${area('cvExperience','Kinh nghiệm làm việc','Công ty · Vị trí · Thời gian\nMô tả công việc và kết quả cụ thể.')}${area('cvEducation','Học vấn','Trường · Chuyên ngành · Thời gian')}${area('cvSkills','Kỹ năng','Các kỹ năng liên quan đến vị trí ứng tuyển')}</div><div class="form-actions"><button type="submit" class="button">${icon('eye')}Xem trước CV</button><button type="button" class="button secondary" id="printCV" disabled>${icon('download')}In / Lưu PDF</button></div></form><p class="preview-label" id="cvPreviewLabel" hidden>Bản xem trước · Chỉ có trên thiết bị này</p><article class="cv-preview" id="cvPreview" hidden></article></section>`;
   let fresh=false;$('#cvBuilder').addEventListener('input',()=>{fresh=false;$('#printCV').disabled=true});
   $('#cvBuilder').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);$('#cvPreview').innerHTML=`<h1>${esc(f.get('cvName'))}</h1><p>${esc(f.get('cvTitle'))}</p><p class="cv-contact">${esc(f.get('cvEmail'))} · ${esc(f.get('cvPhone'))}</p>${[['Giới thiệu','cvSummary'],['Kinh nghiệm làm việc','cvExperience'],['Học vấn','cvEducation'],['Kỹ năng','cvSkills']].filter(([,key])=>f.get(key)).map(([label,key])=>`<h2>${label}</h2><p>${esc(f.get(key))}</p>`).join('')}`;$('#cvPreview').hidden=false;$('#cvPreviewLabel').hidden=false;fresh=true;$('#printCV').disabled=false;$('#cvPreview').scrollIntoView({block:'start',behavior:'smooth'})};
   $('#printCV').onclick=()=>{if(fresh)window.print()};
  }else{
   const map={applications:['briefcase','Việc đã ứng tuyển','Theo dõi hồ sơ từ khi nộp đến khi nhận phản hồi.','Các trạng thái: Đã nộp → Đang xem xét → Mời phỏng vấn → Kết quả.'],saved:['bookmark','Việc làm đã lưu','Giữ lại những cơ hội bạn quan tâm.','Đăng nhập để lưu việc làm và tìm lại trên mọi thiết bị.'],notifications:['bell','Thông báo của bạn','Phản hồi từ nhà tuyển dụng sẽ xuất hiện tại đây.','Lời mời phỏng vấn và kết quả có thể được gửi trên web hoặc qua email.']};
   const [i,title,copy,hint]=map[tab];root.innerHTML=`<section class="panel section-card"><div class="card-heading"><div><h2>${title}</h2><p>${copy}</p></div></div>${tab==='applications'?'<div class="tabs mb"><button class="tab active">Tất cả</button><button class="tab" data-auth="xem hồ sơ đang xét">Đang xem xét</button><button class="tab" data-auth="xem lời mời phỏng vấn">Phỏng vấn</button></div>':''}${empty(i,'Đăng nhập để xem thông tin',hint,'<button class="button" data-auth="xem dữ liệu của bạn">Đăng nhập</button>')}</section>`;
  }
 }
 let previewURL='';
 function validateFile(file){if(!file)return 'Chưa chọn tệp.';if(!/\.(pdf|docx)$/i.test(file.name))return 'Chỉ hỗ trợ tệp PDF hoặc DOCX.';if(file.size===0||file.size>10*1024*1024)return 'Tệp phải có nội dung và không vượt quá 10 MiB.';return ''}
 function showResume(file){
  if(previewURL){URL.revokeObjectURL(previewURL);previewURL=''}const error=validateFile(file);selectedFile=error?null:file;$('#resumePreview').replaceChildren();
  if(error){$('#resumeStatus').innerHTML=`<p class="error-text">${error}</p>`;return}
  $('#resumeStatus').innerHTML=`<div class="cv-file">${icon('document')}<div><strong>${esc(file.name)}</strong><p>${Math.ceil(file.size/1024)} KiB · Chỉ chọn trên thiết bị, chưa gửi</p></div><button class="icon-button" id="removeResume" aria-label="Bỏ chọn CV">${icon('trash')}</button></div>`;
  $('#removeResume').onclick=()=>{if(previewURL)URL.revokeObjectURL(previewURL);previewURL='';selectedFile=null;$('#resumeFile').value='';$('#resumeStatus').replaceChildren();$('#resumePreview').replaceChildren()};
  if(/\.pdf$/i.test(file.name)){previewURL=URL.createObjectURL(file);const object=document.createElement('object');object.type='application/pdf';object.data=previewURL;object.style.cssText='width:100%;height:550px;margin-top:20px';object.setAttribute('aria-label',`Xem trước ${file.name}`);object.textContent='Trình duyệt chưa hỗ trợ xem PDF. Tệp vẫn được chọn trên thiết bị.';$('#resumePreview').append(object)}else $('#resumePreview').innerHTML='<p class="mt">Đã chọn DOCX. Trình xem trước hiện hỗ trợ PDF; nội dung tệp chưa được gửi lên máy chủ.</p>';
 }
 window.addEventListener('pagehide',()=>{if(previewURL)URL.revokeObjectURL(previewURL)});
 function previewRecruiterPanel(tab){
  const root=$('#workspaceContent');
  if(tab==='overview'){
   root.innerHTML=`${notice('Không gian xem trước. Kết nối tài khoản doanh nghiệp để quản lý dữ liệu tuyển dụng thực tế.')}<div class="stats">${[['briefcase','Tin đang tuyển'],['people','Hồ sơ nhận được'],['spark','Đã đối chiếu AI'],['mail','Lời mời phỏng vấn']].map(([i,label])=>`<div class="panel stat"><div class="stat-top">${label}${icon(i)}</div><strong>—</strong><small>Chưa kết nối tài khoản</small></div>`).join('')}</div><section class="panel section-card"><div class="card-heading"><div><h2>Xây dựng đội ngũ tiếp theo</h2><p>Bắt đầu bằng thông tin doanh nghiệp và vị trí cần tuyển.</p></div><button class="button small" data-goto="create">${icon('plus')}Đăng tin mới</button></div><div class="verification-list">${[['building','Hoàn thiện thông tin doanh nghiệp','Tên công ty, mã số thuế và giấy chứng nhận đăng ký doanh nghiệp.'],['document','Đăng tin tuyển dụng rõ ràng','Mô tả công việc, yêu cầu, quyền lợi và địa điểm.'],['spark','Xem hồ sơ với hỗ trợ của AI','Đối chiếu CV–JD, xem bằng chứng và xếp hạng mức độ phù hợp.']].map(([i,t,p])=>`<div class="verification-item">${icon(i)}<div><strong>${t}</strong><p>${p}</p></div></div>`).join('')}</div><button class="button secondary" data-goto="verification">${icon('shield')}Xác minh doanh nghiệp</button></section><section class="panel section-card"><div class="card-heading"><div><h2>Hồ sơ ứng tuyển gần đây</h2><p>Nhận CV và xem thứ tự phù hợp với từng vị trí.</p></div></div>${empty('people','Chưa có dữ liệu tài khoản','Đăng nhập để xem tin tuyển dụng và hồ sơ thuộc doanh nghiệp của bạn.','<button class="button" data-auth="quản lý tuyển dụng">Đăng nhập nhà tuyển dụng</button>')}</section>`;
  } else if(tab==='create'){
   root.innerHTML=`${notice('Soạn tin và xem trước ngay tại đây. Tin chỉ được đăng sau khi có tài khoản và doanh nghiệp được xác minh.')}<section class="panel section-card"><div class="card-heading"><div><h2>Tạo tin tuyển dụng</h2><p>Một JD rõ ràng giúp bạn tiếp cận đúng ứng viên.</p></div><span class="status-pill">Bản nháp</span></div><form id="jobForm"><div class="form-grid">${field('jobTitle','Tên vị trí tuyển dụng','VD: Lập trình viên giao diện','text',true,true)}${field('companyName','Tên doanh nghiệp','Tên doanh nghiệp của bạn','text',false,true)}<div class="field"><label for="jobCategory">Ngành nghề <span class="required">*</span></label><select id="jobCategory" name="jobCategory" required><option>Công nghệ</option><option>Tiếp thị</option><option>Kinh doanh</option><option>Thiết kế</option><option>Dữ liệu</option><option>Khác</option></select></div><div class="field"><label for="jobCity">Địa điểm <span class="required">*</span></label><select id="jobCity" name="jobCity" required>${cityOptions}</select></div>${field('jobDistrict','Quận / huyện','VD: Quận 3')}<div class="field"><label for="jobMode">Cách làm việc</label><select id="jobMode" name="jobMode"><option>Tại văn phòng</option><option>Kết hợp tại văn phòng và từ xa</option><option>Từ xa</option></select></div>${field('salaryMin','Lương từ (triệu VNĐ)','VD: 15','number')}${field('salaryMax','Lương đến (triệu VNĐ)','VD: 25','number')}${field('jobExperience','Kinh nghiệm','VD: 1–3 năm')}${field('vacancies','Số lượng tuyển','VD: 2','number')}${field('deadline','Hạn nộp hồ sơ','','date',false,true)}${field('requiredSkills','Kỹ năng yêu cầu','C#, SQL, JavaScript')}${area('jobDescription','Mô tả công việc (JD)','Trách nhiệm chính, công việc hàng ngày và mục tiêu của vị trí.',true)}${area('jobRequirements','Yêu cầu ứng viên','Kỹ năng, kinh nghiệm và kiến thức cần thiết.',true)}${area('jobBenefits','Quyền lợi','Lương, phúc lợi và môi trường làm việc.')}<label class="check-line"><input type="checkbox" name="urgent">Đang cần nhân lực</label></div><p id="jobValidation" class="error-text" role="status"></p><div class="form-actions"><p>Bản nháp chưa được lưu hoặc đăng công khai.</p><button type="submit" class="button secondary">${icon('eye')}Xem trước tin</button><button type="button" class="button" data-auth="đăng tin tuyển dụng">Đăng tin</button></div></form></section>`;
   $('#deadline').min=new Date().toLocaleDateString('en-CA');$$('#salaryMin,#salaryMax').forEach(n=>{n.min='0';n.max='1000'});$('#vacancies').min='1';$('#vacancies').max='10000';
   $('#jobForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);if(f.get('salaryMin')&&f.get('salaryMax')&&Number(f.get('salaryMin'))>Number(f.get('salaryMax'))){$('#jobValidation').textContent='Lương đến phải lớn hơn hoặc bằng lương từ.';return}$('#jobValidation').textContent='';dialog(`<span class="status-pill">Xem trước · Chưa đăng</span><h2>${esc(f.get('jobTitle'))}</h2><p>${esc(f.get('companyName'))} · ${esc(f.get('jobCity'))} · ${esc(f.get('jobMode'))}</p>${[['Mô tả công việc','jobDescription'],['Yêu cầu','jobRequirements'],['Quyền lợi','jobBenefits']].map(([l,k])=>`<h3 class="mt">${l}</h3><p style="white-space:pre-line">${esc(f.get(k))}</p>`).join('')}${notice('Tin chưa được đăng. Cần đăng nhập và xác minh doanh nghiệp.')}<button class="button mt" data-auth="đăng tin tuyển dụng">Đăng nhập nhà tuyển dụng</button>`)};
  } else if(tab==='verification'){
   root.innerHTML=`<section class="panel section-card"><div class="card-heading"><div><h2>Xác minh doanh nghiệp</h2><p>Tạo một môi trường tuyển dụng đáng tin cậy.</p></div><span class="status-pill">Chưa gửi hồ sơ</span></div><div class="progress-steps"><div class="progress-step active"><span>1</span>Thông tin doanh nghiệp</div><div class="progress-step"><span>2</span>Giấy tờ xác minh</div><div class="progress-step"><span>3</span>Chờ duyệt</div></div><form id="verifyForm"><div class="form-grid">${field('legalName','Tên doanh nghiệp','Tên theo giấy đăng ký doanh nghiệp','text',true,true)}${field('taxCode','Mã số thuế','Mã số thuế doanh nghiệp','text',false,true)}${field('companyWebsite','Website','https://','url')}${field('companyAddress','Địa chỉ trụ sở','Địa chỉ doanh nghiệp','text',true,true)}${field('contactName','Người đại diện / phụ trách tuyển dụng','Họ và tên','text',false,true)}${field('workEmail','Email doanh nghiệp','nhansu@congty.vn','email',false,true)}</div><div class="mt"><label class="cv-upload" for="businessDocument">${icon('shield')}<strong>Giấy chứng nhận đăng ký doanh nghiệp</strong><span>PDF, JPG hoặc PNG · Tối đa 10 MiB</span><span>Chọn xem thông tin tệp, chưa gửi lên máy chủ</span></label><input type="file" id="businessDocument" class="sr-only" accept=".pdf,.jpg,.jpeg,.png"><p id="businessStatus" role="status" class="mt"></p></div><div class="form-actions"><p>Thông tin sẽ chỉ được gửi qua API sau khi đăng nhập.</p><button class="button" type="submit">Gửi yêu cầu xác minh</button></div></form></section>${notice('Giấy tờ được kiểm tra thủ công. Chọn tệp không đồng nghĩa với việc doanh nghiệp đã được xác minh.','neutral')}`;
   $('#businessDocument').onchange=e=>{const f=e.target.files[0];$('#businessStatus').textContent=!f?'Chưa chọn tệp.':!(/\.(pdf|jpe?g|png)$/i.test(f.name))||!f.size||f.size>10485760?'Tệp không hợp lệ. Chọn PDF, JPG hoặc PNG có nội dung, tối đa 10 MiB.':`${f.name} · Đã chọn, chưa gửi`};
   $('#verifyForm').onsubmit=e=>{e.preventDefault();authGate('gửi hồ sơ xác minh doanh nghiệp')};
  } else if(tab==='applications'){
   root.innerHTML=`${notice('AI hỗ trợ xếp hạng theo mức độ phù hợp CV–JD; nhà tuyển dụng xem bằng chứng và đưa ra quyết định.')}<section class="panel section-card"><div class="card-heading"><div><h2>Hồ sơ ứng tuyển</h2><p>Xem, so sánh và phản hồi cho từng ứng viên.</p></div><button class="button secondary small" data-auth="xuất danh sách ứng viên ra Excel">${icon('download')}Xuất Excel</button></div><div class="row mb"><div class="field" style="flex:1"><label for="positionSelect">Vị trí tuyển dụng</label><select id="positionSelect" disabled><option>Đăng nhập để chọn tin tuyển dụng</option></select></div><div class="field"><label for="rankingSort">Sắp xếp</label><select id="rankingSort" disabled><option>Độ phù hợp: cao → thấp</option></select></div></div><div class="table-scroll"><table class="data-table"><thead><tr><th>Ứng viên</th><th>CV / Ngày nộp</th><th>Phù hợp AI</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody><tr><td colspan="5">${empty('people','Chưa có hồ sơ để hiển thị','Đăng nhập để xem danh sách thuộc doanh nghiệp của bạn. Điểm AI chỉ xuất hiện sau khi phân tích thành công.','<button class="button" data-auth="xem hồ sơ ứng tuyển">Đăng nhập</button>')}</td></tr></tbody></table></div></section><section class="panel section-card"><h3>Đã có CV cần đối chiếu?</h3><p class="mt">Công cụ đối chiếu hiện có nhận CV thực tế và gọi API AI. Không tạo điểm minh họa.</p><div class="mt">${button(`Mở công cụ đối chiếu ${icon('arrow')}`,'/Matching','secondary')}</div></section>`;
  } else if(tab==='notifications'){
   root.innerHTML=`<section class="panel section-card"><div class="card-heading"><div><h2>Phản hồi cho ứng viên</h2><p>Giữ ứng viên được cập nhật ở từng bước.</p></div></div><form id="feedbackForm"><div class="form-grid"><div class="field wide"><label for="recipient">Hồ sơ nhận phản hồi</label><select id="recipient" disabled><option>Đăng nhập để chọn ứng viên đã nộp hồ sơ</option></select></div><div class="field wide"><label for="feedbackType">Loại phản hồi</label><select id="feedbackType"><option>Mời phỏng vấn</option><option>Cập nhật tiến trình</option><option>Thông báo kết quả</option></select></div>${field('feedbackSubject','Tiêu đề','VD: Lời mời phỏng vấn vị trí Lập trình viên giao diện','text',true,true)}${area('feedbackContent','Nội dung phản hồi','Thời gian, địa điểm hoặc hình thức phỏng vấn và thông tin cần chuẩn bị.',true)}</div><div class="filter-group"><span class="filter-title">Kênh gửi</span><label class="check"><input type="checkbox" checked>Thông báo trên website</label><label class="check"><input type="checkbox" id="emailChannel">Email qua Gmail</label></div>${notice('Gửi trên web cần API tài khoản. Gửi Gmail cần kết nối OAuth và quyền gửi email; hiện chưa gửi được.')}<div class="form-actions"><button class="button" type="submit">${icon('mail')}Xem trước phản hồi</button></div></form></section>`;
   $('#feedbackForm').onsubmit=e=>{e.preventDefault();dialog(`<span class="status-pill">Bản xem trước</span><h2>${esc($('#feedbackSubject').value)}</h2><p style="white-space:pre-line">${esc($('#feedbackContent').value)}</p>${notice('Chưa có người nhận, chưa gửi thông báo hoặc email.')}<button class="button mt" data-auth="gửi phản hồi">Đăng nhập để tiếp tục</button>`)};
  } else {
   root.innerHTML=`<section class="panel section-card"><div class="card-heading"><div><h2>Tin tuyển dụng</h2><p>Quản lý tin nháp, tin đang tuyển và tin đã đóng.</p></div><button class="button small" data-goto="create">${icon('plus')}Đăng tin mới</button></div><div class="tabs"><button class="tab active">Tất cả</button><button class="tab" data-auth="xem tin đang tuyển">Đang tuyển</button><button class="tab" data-auth="xem bản nháp">Bản nháp</button><button class="tab" data-auth="xem tin đã đóng">Đã đóng</button></div>${empty('briefcase','Sẵn sàng cho tin tuyển dụng đầu tiên?','Soạn nội dung tuyển dụng hoặc đăng nhập để xem tin của doanh nghiệp.','<button class="button secondary" data-goto="create">Soạn tin mới</button>')}</section>`;
  }
  $$('[data-goto]',root).forEach(b=>b.onclick=()=>selectTab(b.dataset.goto,true));
 }
 function previewAuthPage(register){
  let role=params.get('role')==='recruiter'?'recruiter':'candidate';
  app.innerHTML=`<div class="auth-wrap"><section class="auth-story"><div><a class="wordmark" href="/">recruit<span class="brand-ai">ai</span><span class="brand-dot"></span></a><h1>Mở cánh cửa<br>cho bước tiến mới.</h1><p>Tìm công việc phù hợp với bạn, hoặc người đồng đội tiếp theo cho doanh nghiệp.</p><div class="mini-feature">${icon('search')}Khám phá việc làm theo địa điểm</div><div class="mini-feature">${icon('document')}Một hồ sơ, nhiều cơ hội</div><div class="mini-feature">${icon('bell')}Theo dõi phản hồi tuyển dụng</div></div><div class="auth-quote"><p>Mỗi hành trình nghề nghiệp đều bắt đầu bằng một kết nối.</p><span class="soft-label">RecruitAI · Kết nối cơ hội</span></div></section><section class="auth-form"><h2>${register?'Tạo tài khoản của bạn':'Chào mừng bạn trở lại'}</h2><p>${register?'Chọn vai trò để bắt đầu hành trình của bạn.':'Đăng nhập để tiếp tục với những cơ hội mới.'}</p><div class="role-select" aria-label="Vai trò tài khoản"><button class="role-option" data-role="candidate">${icon('user')}Ứng viên</button><button class="role-option" data-role="recruiter">${icon('building')}Nhà tuyển dụng</button></div><form id="authForm">${register?field('authName','Họ và tên','Họ và tên của bạn','text',false,true):''}${field('authEmail','Email',role==='recruiter'?'Email doanh nghiệp':'ban@example.com','email',false,true)}<div class="field"><label for="authPassword">Mật khẩu</label><div class="row" style="gap:6px"><input style="flex:1;min-width:0" id="authPassword" name="password" type="password" minlength="8" maxlength="128" required autocomplete="${register?'new-password':'current-password'}" placeholder="Tối thiểu 8 ký tự"><button type="button" class="icon-button" id="passwordToggle" aria-label="Hiện mật khẩu">${icon('eye')}</button></div></div>${register?'<label class="check-line"><input type="checkbox" required>Tôi đồng ý chuẩn bị tài khoản và hiểu rằng tính năng đăng ký đang chờ kết nối.</label>':'<div class="row mt"><label class="check-line" style="margin:0"><input type="checkbox">Ghi nhớ đăng nhập</label><span class="spacer"></span><button class="plain-button" type="button" id="forgotPassword">Quên mật khẩu?</button></div>'}<button class="button full mt" type="submit">${register?'Đăng ký':'Đăng nhập'}</button></form><button class="button secondary full auth-provider" id="oauthButton"><span class="provider-mark">◎</span>Tiếp tục với tài khoản liên kết</button>${notice('Tính năng xác thực đang được chuẩn bị. Chưa tạo tài khoản, chưa gửi hoặc lưu mật khẩu.')}<div class="auth-bottom">${register?'Đã có tài khoản? <a href="/Login">Đăng nhập</a>':'Chưa có tài khoản? <a href="/Register">Đăng ký miễn phí</a>'}</div><p id="roleHint" style="font-size:11px;text-align:center;margin-top:18px"></p></section></div>`;
  const setRole=value=>{role=value;$$('[data-role]').forEach(b=>{const on=b.dataset.role===role;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))});$('#roleHint').textContent=role==='recruiter'?'Nhà tuyển dụng sẽ bổ sung thông tin và giấy đăng ký doanh nghiệp sau khi đăng ký.':'Sau khi đăng ký thành công, bạn sẽ được đưa về trang tìm việc.';const next=new URLSearchParams(location.search);next.set('role',role);history.replaceState(null,'',location.pathname+'?'+next)};setRole(role);
  $$('[data-role]').forEach(b=>b.onclick=()=>setRole(b.dataset.role));
  $('#passwordToggle').onclick=()=>{const p=$('#authPassword');p.type=p.type==='password'?'text':'password';$('#passwordToggle').setAttribute('aria-label',p.type==='password'?'Hiện mật khẩu':'Ẩn mật khẩu')};
  $('#authForm').onsubmit=e=>{e.preventDefault();$('#authPassword').value='';toast('Chưa kết nối API xác thực. Không có tài khoản được tạo và không có thông tin đăng nhập được gửi.')};
  $('#oauthButton').onclick=()=>toast('Đăng nhập liên kết sẽ được kết nối sau khi bạn cung cấp cấu hình nhà cung cấp xác thực.');
  $('#forgotPassword')?.addEventListener('click',()=>toast('Khôi phục mật khẩu sẽ khả dụng sau khi kết nối API xác thực.'));
 }
 // Live account and workspace behavior.
 let session={authenticated:false};
 function syncMainNav(){
  const tab=new URLSearchParams(location.search).get('tab');
  const current=location.pathname.toLowerCase();
  const key=current==='/candidate'?(tab==='applications'?'applications':tab==='notifications'?null:'candidate'):current==='/recruiter'?'recruiter':current==='/matching'?'matching':current==='/reviewresults'?'reviews':current==='/interview'?'interview':current==='/admin'?'admin':current==='/'?'home':null;
  $$('[data-nav]').forEach(a=>{const active=a.dataset.nav===key;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 }
 let notifications=[];
 function notificationHref(n){const id=Number(n.applicationId);return Number.isSafeInteger(id)&&id>0?'/Candidate?tab=applications&application='+id:'/Candidate?tab=notifications'}
 function notificationTitle(n){return n.companyName||n.title||'Thông báo'}
 function notificationSummary(n){return n.applicationId?((['Offered','Rejected'].includes(n.applicationStatus)?'Đã gửi kết quả tuyển dụng':'Đã cập nhật hồ sơ ứng tuyển')+(n.jobTitle?' cho vị trí '+n.jobTitle:'.')):'Thông báo hệ thống'}
 function candidateNotificationsMarkup(list){return `<section class="panel section-card"><div class="card-heading"><div><h2>Thông báo của bạn</h2><p>Công ty nào vừa cập nhật hồ sơ? Mở thông báo để xem kết quả và phản hồi tại Việc đã ứng tuyển.</p></div><button class="button secondary small" id="pageReadAll" ${list.some(n=>!n.readAt)?'':'disabled'}>Đánh dấu tất cả đã đọc</button></div><div class="notification-list">${list.length?list.map(n=>`<article class="notification-card ${n.readAt?'':'unread'}"><div class="row"><h3>${esc(notificationTitle(n))}</h3>${n.readAt?'':'<span class="soft-label">Chưa đọc</span>'}</div><p>${esc(notificationSummary(n))}</p><time datetime="${esc(n.createdAt)}">${new Date(n.createdAt).toLocaleString('vi-VN')}</time>${n.applicationId?`<a class="button secondary small mt" href="${notificationHref(n)}" data-open-response="${n.id}">Xem kết quả & phản hồi</a>`:''}</article>`).join(''):empty('bell','Chưa có thông báo','Khi công ty phản hồi hồ sơ, bạn sẽ thấy thông báo tại đây.')}</div></section>`}
 function renderNotifications(){
  const toggle=$('#notificationToggle');if(!toggle)return;
  const unread=notifications.filter(n=>!n.readAt).length;
  const label=unread?`${unread} thông báo chưa đọc`:'Không có thông báo chưa đọc';
  toggle.setAttribute('aria-label','Thông báo: '+label);
  $('#notificationCount').textContent=unread>99?'99+':String(unread);$('#notificationCount').hidden=!unread;
  if($('#notificationAnnouncement').textContent!==label)$('#notificationAnnouncement').textContent=label;
  $('#readAllNotifications').disabled=!unread;
  $('#notificationPreview').innerHTML=notifications.length?notifications.slice(0,5).map(n=>`<a class="notification-item ${n.readAt?'':'unread'}" href="${notificationHref(n)}" data-notification="${n.id}"><span class="notification-dot" aria-hidden="true"></span><span><strong>${esc(notificationTitle(n))}</strong><span>${esc(notificationSummary(n))}</span><small>${new Date(n.createdAt).toLocaleString('vi-VN')}</small>${n.readAt?'':'<small class="notification-unread-label">Chưa đọc</small>'}</span></a>`).join(''):'<div class="notification-empty">'+icon('bell')+'<strong>Bạn đã cập nhật mọi thứ</strong><p>Phản hồi từ nhà tuyển dụng sẽ xuất hiện tại đây.</p></div>';
  $$('[data-notification]').forEach(a=>a.onclick=async e=>{e.preventDefault();try{await api('workspace/notifications/'+a.dataset.notification+'/read','POST');location.href=a.href}catch(error){toast(error.message)}});
 }
 async function refreshNotifications(){
  if(!$('#notificationToggle')||!session.authenticated)return;
  try{notifications=await api('workspace/notifications');renderNotifications()}
  catch{$('#notificationPreview').innerHTML='<p class="notification-placeholder">Chưa tải được thông báo. Đóng và mở chuông để thử lại.</p>';$('#notificationToggle').setAttribute('aria-label','Thông báo: chưa tải được dữ liệu')}
 }
 function initNotifications(){
  const toggle=$('#notificationToggle');if(!toggle)return;
  const close=()=>{$('#notificationPopover').hidden=true;toggle.setAttribute('aria-expanded','false')};
  toggle.onclick=()=>{const open=$('#notificationPopover').hidden;$('#notificationPopover').hidden=!open;toggle.setAttribute('aria-expanded',String(open));if(open)refreshNotifications()};
  document.addEventListener('click',e=>{if(!e.target.closest('.notification-hub'))close()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#notificationPopover').hidden){close();toggle.focus()}});
  $('#readAllNotifications').onclick=run(async()=>{await api('workspace/notifications/read-all','POST');await refreshNotifications();if(app?.dataset.page==='candidate'&&paramsTab()==='notifications')candidatePanel('notifications')});
  refreshNotifications();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshNotifications()});
  window.addEventListener('focus',refreshNotifications);
  setInterval(()=>{if(!document.hidden)refreshNotifications()},60000);
 }
 async function api(path,method='GET',body){
  const options={method,headers:{Accept:'application/json'}};
  if(method!=='GET')options.headers['X-CSRF-TOKEN']=session.token;
  if(body instanceof FormData)options.body=body;
  else if(body!==undefined){options.headers['Content-Type']='application/json';options.body=JSON.stringify(body)}
  let response;
  try{response=await fetch('/api/'+path,options)}
  catch(error){if(!(error instanceof TypeError))throw error;throw new Error('Không kết nối được máy chủ. Hãy kiểm tra web đang chạy, tải lại trang rồi thử lại. Nếu vẫn lỗi, kiểm tra SQL Server LocalDB và log khởi động web.')}
  const data=await response.json().catch(()=>null);
  if(!response.ok){const error=new Error(data?.message||(response.status===401?'Vui lòng đăng nhập.':response.status===403?'Tài khoản không có quyền thực hiện thao tác này.':response.status===429?'Bạn thử quá nhiều lần. Vui lòng chờ một phút.':'Không thực hiện được yêu cầu. Kiểm tra dữ liệu và thử lại.'));error.serverErrors=data?.errors||{};throw error}
  return data;
 }
 function run(action){return async e=>{e?.preventDefault();const target=e?.currentTarget;const button=target?.tagName==='FORM'?(e.submitter||$('button[type=submit],button:not([type])',target)):target?.tagName==='BUTTON'?target:null;if(button?.disabled||target?.dataset?.submitting==='true')return;try{if(target?.tagName==='FORM')target.dataset.submitting='true';if(button){button.disabled=true;button.setAttribute('aria-busy','true')}await action(e)}catch(error){if(target?.tagName==='FORM')window.RecruitUX?.fieldErrors(target,error.serverErrors);toast(error.message)}finally{if(target?.dataset)delete target.dataset.submitting;if(button?.isConnected){button.disabled=false;button.removeAttribute('aria-busy')}}}}
 function requireCandidate(){if(!session.authenticated){location.href='/Login?ReturnUrl='+encodeURIComponent(location.pathname+location.search);return false}if(session.role!=='Candidate'){toast('Thao tác này dành cho tài khoản ứng viên.');return false}return true}
 function loginDestination(role,value){
  const fallback={Recruiter:'/Recruiter',Candidate:'/',Admin:'/Admin'}[role]||'/';
  if(!value||!value.startsWith('/')||value.startsWith('//')||value.includes('\\'))return fallback;
  try{const url=new URL(value,location.origin),paths={Recruiter:['/Recruiter','/Matching','/ReviewResults'],Candidate:['/Candidate','/Results','/Interview'],Admin:['/Admin']};
   if(url.origin!==location.origin)return fallback;
   return url.pathname==='/'||/^\/Jobs\/\d+$/.test(url.pathname)||(paths[role]||[]).includes(url.pathname)?url.pathname+url.search+url.hash:fallback;
  }catch{return fallback}
 }
 function authPage(register){
  previewAuthPage(register);
  const switchLink=$('.auth-bottom a');if(switchLink){const next=new URL(switchLink.href,location.origin);const back=params.get('ReturnUrl');if(back)next.searchParams.set('ReturnUrl',back);if(params.get('role'))next.searchParams.set('role',params.get('role'));switchLink.href=next.pathname+next.search}
  $('.auth-form .notice').remove();$('#oauthButton').remove();$('#forgotPassword')?.remove();
  if(register)$('.check-line').lastChild.textContent='Tôi đồng ý tạo tài khoản với thông tin đã nhập.';
  if(!register){$('.role-select').remove();$('#roleHint').textContent='Đăng nhập bằng email đã đăng ký. Hệ thống tự mở đúng không gian tài khoản.'}
  window.RecruitUX?.prepareForm($('#authForm'));
  $('#authForm').insertAdjacentHTML('beforeend','<p id="authError" class="error-text" role="alert"></p>');
  $('#authForm').onsubmit=async e=>{
   e.preventDefault();const submit=$('button[type=submit]',e.target);submit.disabled=true;$('#authError').textContent='';
   try{
    const data={email:$('#authEmail').value,password:$('#authPassword').value,rememberMe:$('.check-line input')?.checked||false};
    if(register){data.name=$('#authName').value;data.role=$('[data-role].active').dataset.role==='recruiter'?'Recruiter':'Candidate'}
    const result=await api('account/'+(register?'register':'login'),'POST',data);
    const returnUrl=params.get('ReturnUrl');
    location.href=loginDestination(result.role,returnUrl);
   }catch(error){$('#authError').textContent=error.message;window.RecruitUX?.fieldErrors($('#authForm'),error.serverErrors);$('#authPassword').value=''}finally{submit.disabled=false}
  };
 }
 function authGate(action='tiếp tục'){
  if(session.authenticated){toast('Bạn đã đăng nhập. Hãy sử dụng chức năng trong trang quản lý tài khoản.');return}
  dialog(`<h2>Đăng nhập để ${esc(action)}</h2><p>Chọn đăng nhập hoặc đăng ký để sử dụng chức năng theo vai trò của bạn.</p><div class="row mt">${button('Đăng nhập','/Login?ReturnUrl='+encodeURIComponent(location.pathname+location.search))}${button('Đăng ký','/Register?ReturnUrl='+encodeURIComponent(location.pathname+location.search),'secondary')}</div>`);
 }
 const statuses={Submitted:'Đã nộp',Reviewing:'Đang xem xét',Interview:'Mời phỏng vấn',Offered:'Trúng tuyển',Rejected:'Không phù hợp',Draft:'Bản nháp',Published:'Đang tuyển',Closed:'Đã đóng',Expired:'Hết hạn'};
 function jobState(job){return window.RecruitUX?.jobState(job)||(job.status==='Published'&&new Date(job.deadline)<new Date()?'Expired':job.status)}
 async function candidatePanel(tab){
  if(paramsTab()!==tab)return;
  const version=++workspaceRequestVersion,isCurrent=()=>version===workspaceRequestVersion&&paramsTab()===tab;
  const root=$('#workspaceContent');root.innerHTML='<section class="panel section-card">Đang tải…</section>';
  try{
   if(tab==='builder'){previewCandidatePanel(tab);$('.notice',root).remove();window.CandidateResumes.enhanceBuilder(root,{api,toast,isCurrent});return}
   if(tab==='profile'){
    const p=await api('workspace/profile');if(!isCurrent())return;
    root.innerHTML=`<section class="panel section-card"><h2>Thông tin cá nhân</h2><form id="profileForm"><div class="form-grid">${profileFields()}</div><p class="mt">Thông tin được lưu vào tài khoản của bạn.</p><button class="button mt" type="submit">Lưu hồ sơ</button></form></section>`;
    const values={fullName:p.fullName,email:p.email,phone:p.phone,desiredTitle:p.desiredTitle,profileCity:p.city,summary:p.summary};
    window.RecruitUX?.prepareForm($('#profileForm'));
    Object.entries(values).forEach(([key,value])=>$('#'+key).value=value);$('#portfolio').closest('.field').remove();$('#summary').maxLength=450;
    $('#profileForm').onsubmit=run(async()=>{await api('workspace/profile','PUT',{fullName:$('#fullName').value,email:$('#email').value,phone:$('#phone').value,city:$('#profileCity').value,desiredTitle:$('#desiredTitle').value,summary:$('#summary').value});toast('Đã lưu hồ sơ.')});
   }else if(tab==='resumes'){
    await window.CandidateResumes.mount(root,{api,isCurrent,toast,refresh:()=>candidatePanel('resumes')});
   }else if(tab==='saved'){
    const saved=await api('workspace/saved');if(!isCurrent())return;
    root.innerHTML=`<section class="panel section-card"><h2>Việc đã lưu</h2>${saved.length?saved.map(j=>`<div class="cv-file"><a href="/Jobs/${j.id}">${esc(j.title)}</a><span>${esc(j.city)}</span><button class="button secondary small" data-unsave="${j.id}">Bỏ lưu</button></div>`).join(''):empty('bookmark','Chưa lưu việc làm','Bấm nút lưu trên tin tuyển dụng bạn quan tâm.')}</section>`;
    $$('[data-unsave]').forEach(b=>b.onclick=run(async()=>{await api('workspace/saved/'+b.dataset.unsave,'DELETE');savedJobIds.delete(Number(b.dataset.unsave));syncSaveButtons();candidatePanel('saved')}));
   }else if(tab==='applications'){
    await window.CandidateApplications.mount(root,{api,openCvDetail,statuses,toast,refreshNotifications});
   }else{
    const list=await api('workspace/notifications');if(!isCurrent())return;
    root.innerHTML=candidateNotificationsMarkup(list);
    $('#pageReadAll').onclick=run(async()=>{await api('workspace/notifications/read-all','POST');await refreshNotifications();candidatePanel('notifications')});
    $$('[data-open-response]').forEach(link=>link.onclick=run(async()=>{await api('workspace/notifications/'+link.dataset.openResponse+'/read','POST');location.href=link.href}));
   }
  }catch(error){if(isCurrent()){root.innerHTML=notice(esc(error.message))+'<button class="button secondary" id="retryWorkspace">Thử tải lại</button>';const retry=$('#retryWorkspace');if(retry)retry.onclick=()=>selectTab(tab,app.dataset.page==='recruiter')}}
 }
 function paramsTab(){return new URLSearchParams(location.search).get('tab')}
 async function openCvDetail(a){
  dialog(`<h2>${esc(a.fullName||a.name)}</h2><p>${a.jobId?esc(a.title)+' · JD #'+a.jobId:'CV cá nhân của bạn'}</p><p>${esc(a.email)}</p><p>${esc(a.coverLetter)}</p><div id="cvDetailPreview" aria-live="polite">Đang tải CV…</div><a class="button secondary mt" href="/api/workspace/resumes/${a.resumeId}">Tải CV gốc</a>`);
  const modal=$('#mainDialog'),preview=$('#cvDetailPreview');modal.classList.add('cv-detail-dialog');
  modal.addEventListener('close',()=>modal.classList.remove('cv-detail-dialog'),{once:true});
  try{const result=await api('workspace/resumes/'+a.resumeId+'/preview');if(!preview.isConnected)return;
   if(result.kind==='pdf'){const frame=document.createElement('iframe');frame.className='cv-inline-preview';frame.title='CV của '+a.fullName;frame.src=result.url;preview.replaceChildren(frame)}
   else{const note=document.createElement('p'),text=document.createElement('pre');note.textContent=result.note;text.className='cv-text-preview';text.textContent=result.text;preview.replaceChildren(note,text)}
  }catch(error){if(preview.isConnected)preview.textContent=error.message}
 }
 function recruiterApplicationsMarkup(list){
  return `<section class="panel section-card"><div class="card-heading"><div><h2>Hồ sơ ứng tuyển</h2><p>Đọc CV, đối chiếu theo tin tuyển dụng và quản lý tiến trình từng hồ sơ.</p></div><span class="soft-label">${list.length} hồ sơ</span></div>${list.length?list.map(a=>`<article class="application-review-card" data-application-row="${a.id}"><div class="application-review-heading"><div><h3>${esc(a.fullName)}</h3><p>${esc(a.title)} · JD #${a.jobId}</p><p>${esc(a.email)}</p></div><span class="application-status status-${esc(a.status)}">${esc(statuses[a.status]||a.status)}</span></div><p class="application-letter">${esc(a.coverLetter||'Ứng viên chưa gửi lời giới thiệu.')}</p><div class="application-links"><a class="button secondary small" href="/api/workspace/resumes/${a.resumeId}">Tải CV</a><a class="button secondary small" href="/Matching?job=${a.jobId}">Xét theo JD của tin</a><button class="button small" type="button" data-cv-detail="${a.id}">Chi tiết CV</button></div><form class="application-status-form" data-status-form="${a.id}"><div class="field"><label for="applicationStatus${a.id}">Trạng thái hồ sơ</label><select id="applicationStatus${a.id}" required><option value="" disabled ${['Reviewing','Interview','Offered','Rejected'].includes(a.status)?'':'selected'}>Chọn trạng thái mới</option>${['Reviewing','Interview','Offered','Rejected'].map(s=>`<option value="${s}" ${s===a.status?'selected':''}>${statuses[s]}</option>`).join('')}</select></div><button class="button secondary small" type="submit">Lưu trạng thái</button><small>Ứng viên nhận thông báo khi bạn lưu.</small></form></article>`).join(''):empty('people','Chưa nhận được hồ sơ','Hồ sơ nộp vào tin của công ty bạn sẽ xuất hiện tại đây.')}</section>`;
 }
 function recruiterFeedbackMarkup(list){return window.RecruiterFeedback.markup(list)}
 function mountInboxFilters(root,list){
  const jobs=[...new Map(list.map(a=>[a.jobId,a.title])).entries()],query=new URLSearchParams(location.search);
  root.insertAdjacentHTML('afterbegin',`<section class="panel workspace-filters" aria-label="Lọc hồ sơ ứng tuyển"><div class="filter-caption"><h2>Tìm đúng hồ sơ</h2><p>Lọc trên toàn bộ hồ sơ của công ty, không chỉ trang đang xem.</p></div><div class="workspace-filter-grid"><div class="field"><label for="inboxJob">Tin tuyển dụng</label><select id="inboxJob"><option value="">Tất cả tin</option>${jobs.map(([id,title])=>`<option value="${id}">${esc(title)}</option>`).join('')}</select></div><div class="field"><label for="inboxStatus">Trạng thái</label><select id="inboxStatus"><option value="">Tất cả trạng thái</option>${['Submitted','Reviewing','Interview','Offered','Rejected'].map(s=>`<option value="${s}">${statuses[s]}</option>`).join('')}</select></div><div class="field"><label for="inboxSearch">Tên, email hoặc vị trí</label><input id="inboxSearch" type="search" placeholder="Tìm ứng viên…" maxlength="150"></div><button class="button secondary" id="clearInboxFilters" type="button">Xóa bộ lọc</button></div><p id="inboxFilterCount" role="status"></p></section>`);
  $('.section-card',root).insertAdjacentHTML('beforeend','<div id="inboxNoMatches" class="empty-state" hidden><h3>Không có hồ sơ khớp bộ lọc</h3><p>Đổi tin tuyển dụng, trạng thái hoặc xóa từ khóa để xem lại danh sách.</p></div>');
  $('#inboxJob').value=query.get('appJob')||'';$('#inboxStatus').value=query.get('appStatus')||'';$('#inboxSearch').value=query.get('appQ')||'';
  const render=()=>{const state={job:$('#inboxJob').value,status:$('#inboxStatus').value,q:$('#inboxSearch').value},visible=new Set(window.RecruitUX.matchesApplications(list,state).map(a=>a.id));
   $$('[data-application-row]',root).forEach(row=>row.toggleAttribute('data-filter-hidden',!visible.has(Number(row.dataset.applicationRow))));
   $('#inboxFilterCount').textContent=`Hiển thị ${visible.size}/${list.length} hồ sơ`;$('#inboxNoMatches').hidden=visible.size>0||!list.length;
   const badge=$('.section-card .soft-label',root);if(badge)badge.textContent=`${visible.size} / ${list.length} hồ sơ`;
   const p=new URLSearchParams(location.search);for(const [key,value]of [['appJob',state.job],['appStatus',state.status],['appQ',state.q.trim()]])value?p.set(key,value):p.delete(key);history.replaceState(null,'',location.pathname+'?'+p);
   window.RecruitPagination?.refresh();const section=$('[data-application-row]',root)?.parentElement;if(section)window.RecruitPagination?.reset(section);
  };
  $('#inboxJob').onchange=render;$('#inboxStatus').onchange=render;$('#inboxSearch').oninput=render;
  $('#clearInboxFilters').onclick=()=>{$('#inboxJob').value='';$('#inboxStatus').value='';$('#inboxSearch').value='';render()};render();
 }
 function mountJobFilters(root,list){
  const query=new URLSearchParams(location.search);
  root.insertAdjacentHTML('afterbegin',`<section class="panel workspace-filters" aria-label="Lọc tin tuyển dụng"><div class="workspace-filter-grid"><div class="field"><label for="manageJobState">Trạng thái tin</label><select id="manageJobState"><option value="">Tất cả tin</option>${['Draft','Published','Expired','Closed'].map(s=>`<option value="${s}">${statuses[s]}</option>`).join('')}</select></div><div class="field"><label for="manageJobQuery">Tên vị trí hoặc địa điểm</label><input id="manageJobQuery" type="search" placeholder="Tìm tin tuyển dụng…"></div><button class="button secondary" id="clearJobFilters" type="button">Xóa bộ lọc</button></div><p id="manageJobCount" role="status"></p><p id="manageJobEmpty" hidden>Không có tin khớp bộ lọc. Thử đổi trạng thái hoặc từ khóa.</p></section>`);
  $('#manageJobState').value=query.get('jobState')||'';$('#manageJobQuery').value=query.get('jobQ')||'';
  const render=()=>{const state=$('#manageJobState').value,q=window.RecruitUX.normalize($('#manageJobQuery').value),ids=new Set(list.filter(j=>(!state||jobState(j)===state)&&(!q||window.RecruitUX.normalize(j.title+' '+j.city).includes(q))).map(j=>j.id));
   $$('[data-job-row]',root).forEach(row=>row.toggleAttribute('data-filter-hidden',!ids.has(Number(row.dataset.jobRow))));$('#manageJobCount').textContent=`Hiển thị ${ids.size}/${list.length} tin`;$('#manageJobEmpty').hidden=ids.size>0||!list.length;
   const p=new URLSearchParams(location.search);state?p.set('jobState',state):p.delete('jobState');q?p.set('jobQ',$('#manageJobQuery').value.trim()):p.delete('jobQ');history.replaceState(null,'',location.pathname+'?'+p);
   window.RecruitPagination?.refresh();const section=$('[data-job-row]',root)?.parentElement;if(section)window.RecruitPagination?.reset(section);
  };
  $('#manageJobState').onchange=render;$('#manageJobQuery').oninput=render;$('#clearJobFilters').onclick=()=>{$('#manageJobState').value='';$('#manageJobQuery').value='';render()};render();
 }
 async function mountJobEditor(root,company,isCurrent){
  const query=new URLSearchParams(location.search),editId=Number(query.get('edit')),copyId=Number(query.get('copy')),id=editId||copyId;
  const snapshot=id>0?await api('workspace/jobs/'+id):null;if(!isCurrent())return;
  if(editId&&!snapshot?.canEdit){root.innerHTML=`<section class="panel section-card"><h2>Tin này cần được giữ nguyên lịch sử</h2><p>${esc(snapshot?.reason||'Không thể sửa tin.')}</p><div class="row mt">${button('Nhân bản thành tin mới','/Recruiter?tab=create&copy='+id)}${button('Về danh sách tin','/Recruiter?tab=jobs','secondary')}</div></section>`;return}
  previewRecruiterPanel('create');$('.notice',root).remove();$('#companyName').value=company.name;$('#companyName').readOnly=true;
  const form=$('#jobForm'),title=$('h2',root);title.textContent=editId?'Sửa tin nháp':copyId?'Nhân bản tin tuyển dụng':'Tạo tin tuyển dụng';
  $('#jobCity').options[0].textContent='Chọn tỉnh / thành phố';
  $('.card-heading p',root).textContent=editId?'Cập nhật bản nháp trước khi đăng công khai.':copyId?'Bản gốc và kết quả cũ được giữ nguyên. Kiểm tra nội dung và hạn nộp của tin mới.':'Điền JD rõ ràng để nhận và đối chiếu đúng nhóm ứng viên.';
  if(snapshot){const j=snapshot.job,values={jobTitle:j.title,jobCity:j.city,jobDistrict:j.district,jobMode:j.workMode,jobCategory:j.category,salaryMin:j.salaryMin,salaryMax:j.salaryMax,jobExperience:j.experience,vacancies:j.vacancies,deadline:j.deadline.slice(0,10),requiredSkills:j.skills,jobDescription:j.description,jobRequirements:j.requirements,jobBenefits:j.benefits};
   for(const [key,value]of Object.entries(values)){const input=$('#'+key);if(input.tagName==='SELECT'&&value&&![...input.options].some(o=>o.value===value)){const option=document.createElement('option');option.value=value;option.textContent=value;input.append(option)}input.value=value??''}
   $('input[name=urgent]',form).checked=j.urgent;
  }
  $('.form-actions',root).innerHTML=`<p>${company.verificationStatus==='Verified'?'Lưu nháp để kiểm tra lại hoặc đăng công khai khi đã sẵn sàng.':'Doanh nghiệp chưa được xác minh: bạn có thể lưu và sửa bản nháp.'}</p><div class="row"><button class="button secondary" type="submit" value="draft">Lưu bản nháp</button><button class="button" type="submit" value="publish" ${company.verificationStatus==='Verified'?'':'disabled'}>Đăng công khai</button></div>`;
  window.RecruitUX?.prepareForm(form);form.addEventListener('input',()=>form.dataset.dirty='true');form.addEventListener('change',()=>form.dataset.dirty='true');
  form.onsubmit=run(async event=>{const data=new FormData(form),number=key=>data.get(key)!==''?Number(data.get(key)):null;
   const body={title:data.get('jobTitle'),city:data.get('jobCity'),district:data.get('jobDistrict'),workMode:data.get('jobMode'),category:data.get('jobCategory'),salaryMin:number('salaryMin'),salaryMax:number('salaryMax'),experience:data.get('jobExperience'),vacancies:number('vacancies')||1,deadline:data.get('deadline')+'T23:59:59+07:00',skills:data.get('requiredSkills'),description:data.get('jobDescription'),requirements:data.get('jobRequirements'),benefits:data.get('jobBenefits'),urgent:data.has('urgent'),publish:event.submitter?.value==='publish'};
   if(body.salaryMin!==null&&body.salaryMax!==null&&body.salaryMin>body.salaryMax){window.RecruitUX?.fieldErrors(form,{SalaryMax:['Lương đến phải lớn hơn hoặc bằng lương từ.']});return}
   if(!Number.isFinite(new Date(body.deadline).getTime())||new Date(body.deadline).getTime()<=Date.now()){window.RecruitUX?.fieldErrors(form,{Deadline:['Chọn hạn nộp còn hiệu lực.']});return}
   const result=await api('workspace/jobs'+(editId?'/'+editId:''),editId?'PUT':'POST',body);delete form.dataset.dirty;toast(result.status==='Draft'?'Đã lưu bản nháp.':'Đã đăng tin công khai.');selectTab('jobs',true);
  });
 }
 function coreWorkflow(){
  const steps=[['Chuẩn bị JD','Lưu yêu cầu, kỹ năng và kinh nghiệm của vị trí.','/Recruiter?tab=jobs'],['Chọn nhóm CV','Chọn hồ sơ đã nhận hoặc nhập PDF, DOCX và Excel.','/Matching'],['AI đối chiếu','Chọn phương pháp, tạo đợt và xử lý trên máy chủ.','/Matching'],['Rà soát bằng chứng','Lọc điểm, đọc kỹ năng và kinh nghiệm trước khi đánh giá.','/ReviewResults'],['Gửi kết quả','Nhà tuyển dụng chọn kết quả và phản hồi cho ứng viên.','/Recruiter?tab=notifications']];
  return `<nav class="core-workflow" aria-label="Quy trình AI xét CV"><ol>${steps.map(([title,description,url],i)=>`<li><a href="${url}"><span class="core-step-number" aria-hidden="true">${i+1}</span><strong>${title}</strong><p>${description}</p></a></li>`).join('')}</ol></nav><p class="core-scope-note">AI cung cấp mức độ tương đồng và bằng chứng trong CV. Nhà tuyển dụng rà soát và quyết định; điểm số không phải độ chính xác hoặc quyết định tuyển dụng tự động.</p>`;
 }
 async function recruiterPanel(tab){
  if(paramsTab()!==tab)return;
  const version=++workspaceRequestVersion,isCurrent=()=>version===workspaceRequestVersion&&paramsTab()===tab;
  const root=$('#workspaceContent');root.innerHTML='<section class="panel section-card">Đang tải…</section>';
  try{
   const company=await api('workspace/company');if(!isCurrent())return;
   if(tab==='create'){
    await mountJobEditor(root,company,isCurrent);
   }else if(tab==='verification'){
    root.innerHTML=`<section class="panel section-card"><h2>Thông tin & xác minh doanh nghiệp</h2><p>Trạng thái: <strong>${company.verificationStatus==='Verified'?'Đã xác minh':'Chờ xác minh'}</strong></p><form id="companyForm"><div class="form-grid">${field('legalName','Tên doanh nghiệp','','text',true,true)}${field('taxCode','Mã số thuế')}${field('companyWebsite','Website','','url')}</div><button class="button mt">Lưu thông tin</button></form><form id="verificationForm" class="mt"><div class="field"><label for="businessFile">Giấy đăng ký doanh nghiệp (PDF, JPG, PNG, tối đa 10 MiB)</label><input type="file" id="businessFile" accept=".pdf,.jpg,.jpeg,.png" required></div><button class="button mt">Gửi hồ sơ xác minh</button><p>Hồ sơ cần được duyệt thủ công trước khi đăng tin công khai.</p></form></section>`;
    window.RecruitUX?.prepareForm($('#companyForm'));
    $('#legalName').value=company.name;$('#taxCode').value=company.taxCode;$('#companyWebsite').value=company.website;
    $('#companyForm').onsubmit=run(async()=>{await api('workspace/company','PUT',{name:$('#legalName').value,taxCode:$('#taxCode').value,website:$('#companyWebsite').value});toast('Đã lưu thông tin doanh nghiệp.')});
    $('#verificationForm').onsubmit=run(async()=>{const f=new FormData();f.append('file',$('#businessFile').files[0]);await api('workspace/company/verification','POST',f);toast('Đã gửi hồ sơ, chờ duyệt.');recruiterPanel(tab)});
   }else if(tab==='applications'){
    const list=await api('workspace/applications');if(!isCurrent())return;
    root.innerHTML=recruiterApplicationsMarkup(list);
    mountInboxFilters(root,list);
    $$('[data-cv-detail]').forEach(b=>b.onclick=()=>openCvDetail(list.find(a=>a.id===Number(b.dataset.cvDetail))));
    $$('[data-status-form]').forEach(form=>form.onsubmit=run(async()=>{const select=$('select',form),submit=$('button',form);submit.disabled=true;try{await api('workspace/applications/'+form.dataset.statusForm+'/status','PUT',{status:select.value});toast('Đã cập nhật và thông báo cho ứng viên.');await recruiterPanel(tab)}finally{submit.disabled=false}}));
   }else if(tab==='notifications'){
    const list=await api('workspace/applications');if(!isCurrent())return;
    await window.RecruiterFeedback.mount(root,list,{api,dialog,toast,openCvDetail,statuses});
   }else{
    const [list,applications]=await Promise.all([api('workspace/jobs'),api('workspace/applications')]);if(!isCurrent())return;
    root.innerHTML=`${tab==='overview'?`<section class="recruiter-intro"><div><small>${esc(company.name)}</small><h2>Từ yêu cầu công việc đến bằng chứng phù hợp.</h2><p>Phân tích CV với JD bằng ba phương pháp NLP. Rà soát kỹ năng, kinh nghiệm và đoạn trích trước khi đưa ra đánh giá.</p></div>${button('Bắt đầu đối chiếu CV & JD '+icon('arrow'),'/Matching')}</section>${coreWorkflow()}<div class="recruiter-metrics"><div class="recruiter-metric"><strong>${list.filter(j=>jobState(j)==='Published').length}</strong><span>Tin đang tuyển</span></div><div class="recruiter-metric"><strong>${applications.length}</strong><span>Hồ sơ đã nhận</span></div><div class="recruiter-metric"><strong>${list.filter(j=>j.status==='Draft').length}</strong><span>Tin nháp đang chuẩn bị</span></div></div><div class="company-setup">${icon('shield')}<p>${company.verificationStatus==='Verified'?'Doanh nghiệp đã được xác minh. Bạn có thể đăng tin công khai.':'Hoàn thiện xác minh doanh nghiệp để đăng tin công khai. Bạn vẫn có thể dùng công cụ đối chiếu và lưu tin nháp.'}</p><a href="/Recruiter?tab=verification">Thông tin doanh nghiệp</a></div>`:''}<section class="panel section-card"><div class="card-heading"><div><h2>${tab==='overview'?'Tin tuyển dụng gần đây':'Quản lý tin tuyển dụng'}</h2><p>Theo dõi tin nháp, tin đang tuyển và tin đã đóng.</p></div>${button('Tạo tin mới','/Recruiter?tab=create','small')}</div>${list.length?list.slice(0,tab==='overview'?4:list.length).map(j=>`<article class="recruiter-job-row" data-job-row="${j.id}"><div class="row"><h3>${esc(j.title)}</h3><span class="spacer"></span><span class="job-state">${esc(statuses[jobState(j)]||j.status)}</span></div><p>${esc(j.city)} · Hạn nộp ${new Date(j.deadline).toLocaleDateString('vi-VN')}</p><div class="row mt">${button('Đối chiếu CV','/Matching?job='+j.id,'secondary small')}${j.status==='Published'?button('Xem tin','/Jobs/'+j.id,'secondary small'):''}${j.status==='Draft'?button('Sửa bản nháp','/Recruiter?tab=create&edit='+j.id,'secondary small'):''}${button('Nhân bản tin','/Recruiter?tab=create&copy='+j.id,'secondary small')}<button class="button small secondary" ${j.status!=='Published'&&new Date(j.deadline)<new Date()?'disabled title="Nhân bản tin để đặt hạn nộp mới"':''} data-job="${j.id}" data-next="${j.status==='Published'?'Closed':'Published'}">${j.status==='Published'?'Đóng tin':'Đăng công khai'}</button></div></article>`).join(''):empty('briefcase','Bắt đầu với tin tuyển dụng đầu tiên','Chuẩn bị mô tả vị trí cần tuyển và lưu bản nháp.',button('Soạn tin tuyển dụng','/Recruiter?tab=create','secondary'))}</section>`;
    $$('[data-job]').forEach(b=>b.onclick=run(async()=>{await api('workspace/jobs/'+b.dataset.job+'/status','PUT',{status:b.dataset.next});toast('Đã cập nhật tin.');recruiterPanel(tab)}));
    if(tab==='jobs')mountJobFilters(root,list);
   }
  }catch(error){if(isCurrent()){root.innerHTML=notice(esc(error.message))+'<button class="button secondary" id="retryWorkspace">Thử tải lại</button>';const retry=$('#retryWorkspace');if(retry)retry.onclick=()=>selectTab(tab,app.dataset.page==='recruiter')}}
 }
 async function applyDialog(job){
  if(!requireCandidate())return;
  try{
   const resumes=await api('workspace/resumes');
   if(!resumes.length){dialog(`<h2>Bạn chưa có CV</h2><p>Tải CV lên trước khi ứng tuyển.</p>${button('Quản lý CV','/Candidate?tab=resumes')}`);return}
   dialog(`<h2>Ứng tuyển ${esc(job.title)}</h2><form id="applicationForm"><div class="field"><label for="resumeChoice">CV của bạn</label><select id="resumeChoice">${resumes.map(r=>`<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select></div>${area('applicationLetter','Lời giới thiệu','Giới thiệu ngắn gọn về bạn')}<button class="button mt">Gửi hồ sơ</button></form>`);$('#applicationLetter').maxLength=450;
   $('#applicationForm').onsubmit=run(async()=>{await api('workspace/jobs/'+job.id+'/applications','POST',{resumeId:Number($('#resumeChoice').value),coverLetter:$('#applicationLetter').value});$('#mainDialog').close();toast('Đã gửi hồ sơ ứng tuyển.')});
  }catch(error){toast(error.message)}
 }
 async function start(){
  initShell();
  syncMainNav();
  try{session=await api('account/session')}catch(error){if(app)app.innerHTML=notice(esc(error.message));else toast(error.message);return}
  if(session.authenticated&&session.role==='Candidate'){try{await loadSavedJobs()}catch(error){toast('Chưa tải được việc đã lưu. '+error.message)}}
  initNotifications();
  $('#logoutButton')?.addEventListener('click',run(async()=>{await api('account/logout','POST');location.href='/'}));
  document.addEventListener('click',async e=>{
   const save=e.target.closest('[data-save]');if(!save)return;
   await toggleSavedJob(Number(save.dataset.save));
  });
  const page=app?.dataset.page;
  if(page==='home')await home();else if(page==='job')await jobDetail();else if(page==='candidate'||page==='recruiter')workspace(page);else if(page==='login'||page==='register')authPage(page==='register');
 }
 start().catch(error=>{app.innerHTML=notice(esc(error.message))});
})();
