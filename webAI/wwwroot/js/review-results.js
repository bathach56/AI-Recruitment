(() => {
 'use strict';
 const $=id=>document.getElementById(id), history=$('reviewHistory');
 if(!history)return;
 let active=new URLSearchParams(location.search).get('batch'),busy=false,pending=false,polling=false,detailVersion=0,historyVersion=0,previewVersion=0,selectionVersion=0;
 const queueLabels={Idle:'Chưa đưa vào hàng đợi',Queued:'Đang chờ máy chủ',Running:'Đang xét nền',Paused:'Đã tạm dừng',Complete:'Đã xử lý xong'};
 const labels={Queued:'Chưa xét',Running:'Đang xét',Complete:'Có điểm tổng',Incomplete:'Thiếu dữ liệu',Error:'Lỗi'};
 const sources={Application:'Ứng tuyển',ExcelOrText:'Excel / văn bản',Upload:'Tệp tải lên'};
 function node(tag,text='',className=''){const n=document.createElement(tag);n.textContent=text;n.className=className;return n}
 function score(v,assessment){
  if(typeof v!=='number')return '—';
  // A score just below the cutoff must not look like an exact pass after rounding.
  if(assessment?.meetsThreshold===false&&Number(v.toFixed(1))===assessment.threshold)return '< '+assessment.threshold+'%';
  return v.toFixed(1)+'%';
 }
 const yearFormat=new Intl.NumberFormat('vi-VN',{maximumFractionDigits:2});
 function experiencePending(item){return item.experienceScoreSource==='Provisional'||(item.experienceScoreSource==='AI'&&item.canReviewExperience)}
 function resultState(item){return experiencePending(item)&&item.score!=null?'Điểm tạm · Chờ HR':labels[item.state]||item.state}
 async function api(path,options={}){
  if(options.method){const s=await fetch('/api/account/session',{cache:'no-store'});if(!s.ok)throw Error('Không tải được phiên đăng nhập.');const session=await s.json();options.headers={...options.headers,'X-CSRF-TOKEN':session.token}}
  const response=await fetch('/api/recruiter/reviews'+path,{...options,cache:'no-store'});const data=await response.json().catch(()=>null);
  if(!response.ok)throw Error(data?.message|| (response.status===404?'Không tìm thấy đợt xét của công ty bạn.':'Không tải được kết quả. Kiểm tra đăng nhập và thử lại.'));return data;
 }
 function filter(){const p=new URLSearchParams();if($('reviewQuery').value.trim())p.set('q',$('reviewQuery').value.trim());p.set('state',$('reviewState').value);p.set('sort',$('reviewOrder').value);if($('reviewMinimum').value!=='')p.set('min',$('reviewMinimum').value);return p.toString()}
 function experienceEvidence(content,item,batchId,explanation){
  const passages=explanation.experience_review_evidence??explanation.experience_evidence?.evidence??[];
  const section=node('section','','review-experience-evidence');
  section.append(node('h3','Bằng chứng kinh nghiệm'));
  if(!passages.length) {
   section.append(node('p',Array.isArray(explanation.experience_review_evidence)
    ?'Chưa tìm thấy đoạn kinh nghiệm đủ rõ. Mở CV gốc để kiểm tra.'
    :'Lần xét này chưa lưu trích đoạn kinh nghiệm. Có thể mở CV gốc để kiểm tra.'));
  }
  const pages=new Map();
  for(const passage of passages){
   const page=/^page:([1-9]\d*)$/.exec(passage.location||'')?.[1];
   if(!pages.has(page))pages.set(page,[]);
   pages.get(page).push(passage);
  }
  const kinds={duration:'Thời lượng được đề cập',scoped_duration:'Thời lượng theo kỹ năng hoặc phạm vi riêng',work_period:'Mốc thời gian làm việc',work_section:'Trích đoạn mục kinh nghiệm',date_needs_review:'Mốc thời gian cần xác minh'};
  let hasPageLink=false;
  for(const [page, group] of pages){
   const row=node('div','','review-evidence-page');
   const header=node('div','','review-evidence-page-header');
   header.append(node('strong',page?'Trang '+page:'Trích từ CV'));
   if(page&&item.fileName){
    hasPageLink=true;
    const link=node('a','Mở CV gốc tại trang '+page,'review-evidence-link');
    link.href='/api/recruiter/reviews/'+encodeURIComponent(batchId)+'/items/'+item.id+'/document?inline=true#page='+page;
    link.target='_blank';link.rel='noopener';header.append(link);
   }
   row.append(header);
   const primary=group.filter(p=>!p.kind||p.kind==='explicit');
   const extra=group.filter(p=>p.kind&&p.kind!=='explicit');
   for(const passage of primary){
    row.append(node('blockquote',passage.text||passage.matched_text||''));
   }
   if(extra.length){
    const excerpts=node('details','','review-evidence-excerpts');
    excerpts.open=extra.length===1&&!primary.length;
    excerpts.append(node('summary','Xem '+extra.length+' trích đoạn'+(primary.length?' khác':'')));
    const byKind=new Map();
    for(const passage of extra){
     if(!byKind.has(passage.kind))byKind.set(passage.kind,[]);
     byKind.get(passage.kind).push(passage);
    }
    for(const [kind, items] of byKind){
     excerpts.append(node('small',kinds[kind]||'Trích đoạn kinh nghiệm'));
     for(const passage of items)excerpts.append(node('blockquote',passage.text||passage.matched_text||''));
    }
    row.append(excerpts);
   }
   if(group.some(p=>p.extraction==='ocr'))row.append(node('small','Văn bản OCR. Đối chiếu với CV gốc.'));
   section.append(row);
  }
  if(!hasPageLink){
   const view=node('button',item.fileName?'Xem CV gốc':'Xem nội dung CV','button secondary small mt');
   view.type='button';view.onclick=()=>previewCv(item,batchId);section.append(view);
  }
  content.append(section);
 }
 function experienceForm(content,item,batchId,version,latest,expectedReviewCount,cancel){
  const form=node('form','','experience-review-form');
  const field=node('label','Điểm kinh nghiệm HR chấm (0–100)','field');
  const input=node('input');input.type='number';input.min='0';input.max='100';input.step='any';input.required=true;
  const reviewingAi=item.experienceScoreSource==='AI';
  if(latest||reviewingAi)input.value=String(item.experienceScore);
  field.append(input);
  const yearField=node('label','Số năm HR xác nhận (không bắt buộc)','field');
  const yearsInput=node('input');yearsInput.type='number';yearsInput.min='0';yearsInput.max='100';yearsInput.step='any';
  if(typeof latest?.confirmedYears==='number')yearsInput.value=String(latest.confirmedYears);
  yearField.append(yearsInput);
  const submit=node('button','Lưu điểm kinh nghiệm','button small mt');submit.type='submit';
  const feedback=node('p','','mt');feedback.setAttribute('role','status');
  const fields=node('div','','experience-review-fields');fields.append(field,yearField);
  const actions=node('div','','experience-review-actions');actions.append(submit);
  const title=latest?'Chấm lại kinh nghiệm':reviewingAi?'Rà soát điểm AI':'Chấm kinh nghiệm';
  const instruction=reviewingAi?'Đối chiếu CV với JD, sau đó lưu để xác nhận hoặc thay đổi điểm AI.':'Đối chiếu bằng chứng trong CV với JD trước khi chấm.';
  form.append(node('h3',title),node('p',instruction),fields,actions);
  let back;
  if(cancel){
   back=node('button','Hủy','button secondary small mt');back.type='button';back.onclick=cancel;actions.append(back);
  }
  form.append(feedback);
  form.onsubmit=async event=>{
   event.preventDefault();
   if(submit.disabled)return;
   const score=Number(input.value);
   if(input.value.trim()===''||!Number.isFinite(score)||score<0||score>100){feedback.textContent='Nhập điểm từ 0 đến 100.';return}
   const confirmedYears=yearsInput.value.trim()===''?null:Number(yearsInput.value);
   if(confirmedYears!==null&&(!Number.isFinite(confirmedYears)||confirmedYears<0||confirmedYears>100)){
    feedback.textContent='Nhập số năm kinh nghiệm từ 0 đến 100.';return;
   }
   submit.disabled=true;if(back)back.disabled=true;feedback.textContent='Đang lưu điểm…';
   try{
    const saved=await api('/'+encodeURIComponent(batchId)+'/items/'+item.id+'/experience-score',{
     method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({score,expectedReviewCount,confirmedYears})
    });
    if(previewVersion===version&&$('mainDialog').open){
     evidence(saved,batchId,saved.score==null?'Đã lưu điểm HR. Vẫn thiếu thành phần khác để tính điểm tổng.':'Đã lưu điểm HR và cập nhật điểm tổng.');
    }
    await loadDetail().catch(e=>{$('reviewActivity').textContent=e.message});
   }catch(e){feedback.textContent=e.message}finally{submit.disabled=false;if(back)back.disabled=false}
  };
  content.append(form);
  return input;
 }
 function experienceReview(content,item,batchId,version,message){
  const panel=node('section','','experience-review-panel');
  content.append(panel);
  const latest=item.result?.recruiter_experience_review;
  if(!latest){
   if(item.experienceScoreSource!=='AI'){
    experienceForm(panel,item,batchId,version,null,0);
    return;
   }
   const review=node('button','Rà soát điểm AI','button small');review.type='button';
   const pending=node('div','','experience-review-header');
   const info=node('div');info.append(node('h3','Chờ HR xác nhận'),node('p','Điểm AI '+score(item.experienceScore),'experience-review-value'));
   pending.append(info,review);panel.append(pending);
   review.onclick=()=>{
    panel.replaceChildren();
    experienceForm(panel,item,batchId,version,null,0,()=>{
     panel.replaceChildren(pending);review.focus?.();
    }).focus?.();
   };
   return;
  }
  const savedHistory=item.result?.recruiter_experience_review_history;
  const history=Array.isArray(savedHistory)&&savedHistory.length?savedHistory:[latest];
  const reviewer=entry=>entry.reviewerName||(entry.reviewer?'HR #'+entry.reviewer:'HR');
  const when=entry=>entry.reviewedAt?new Date(entry.reviewedAt).toLocaleString('vi-VN'):'';
  const confirmed=entry=>typeof entry.confirmedYears==='number'?'Xác nhận '+yearFormat.format(entry.confirmedYears)+' năm':'';
  function showSaved(){
   const summary=node('div');
   const header=node('div','','experience-review-header');
   const info=node('div');info.append(node('h3','Đã chấm kinh nghiệm'),node('p',score(latest.score)+' · '+reviewer(latest),'experience-review-value'));
   if(when(latest))info.append(node('small',when(latest)));
   if(confirmed(latest))info.append(node('small',confirmed(latest)));
   const revise=node('button','Chấm lại','button secondary small');revise.type='button';
   revise.onclick=()=>{
    panel.replaceChildren();
    experienceForm(panel,item,batchId,version,latest,history.length,()=>showSaved().focus?.()).focus?.();
   };
   header.append(info,revise);summary.append(header);
   if(history.length>1){
    const details=node('details','','experience-review-history');
    const list=node('ol');
    for(const entry of [...history].reverse()){
     const line=node('li');line.append(node('strong',score(entry.score)+' · '+reviewer(entry)));
     if(when(entry))line.append(node('small',when(entry)));
     if(confirmed(entry))line.append(node('small',confirmed(entry)));
     list.append(line);
    }
    details.append(node('summary','Lịch sử chấm ('+history.length+' lượt)'),list);
    summary.append(details);
   }
   const status=node('p',message);status.setAttribute('role','status');status.tabIndex=-1;
   if(message)summary.append(status);
   panel.replaceChildren(summary);
   if(message)status.focus?.();
   return revise;
  }
  showSaved();
 }
 function aiExperienceHistory(content,item,experience,reason){
  if(!experience)return;
  const hasScore=typeof experience.score==='number';
  const details=node('details','','experience-review-panel experience-ai-history');
  details.append(node('summary','Lịch sử AI chấm kinh nghiệm'),node('strong',hasScore?'Điểm AI '+score(experience.score):'AI chưa chấm được điểm kinh nghiệm'));
  if(item.analyzedAt)details.append(node('small',new Date(item.analyzedAt).toLocaleString('vi-VN')));
  if(typeof experience.candidate_years==='number')details.append(node('p','Tổng kinh nghiệm AI đọc được: '+yearFormat.format(experience.candidate_years)+' năm.'));
  if(experience.required_years>0)details.append(node('p','Yêu cầu trong JD: '+yearFormat.format(experience.required_years)+' năm.'));
  if(hasScore)details.append(node('p','Điểm AI dựa trên tổng số năm CV khai báo. HR có thể mở bằng chứng để đối chiếu mức độ liên quan với công việc.'));
  else if(reason)details.append(node('p',reason));
  else if(experience.status==='no_requirement')details.append(node('p','JD chưa có mức số năm để AI đối chiếu.'));
  content.append(details);
 }
 function evidence(item,batchId,message=''){
  const version=++previewVersion,modal=$('mainDialog');
  modal.classList.remove('cv-detail-dialog');modal.setAttribute('aria-label','Đánh giá và bằng chứng CV');
  const content=$('dialogContent');content.replaceChildren(node('h2',item.name));content.append(node('p',`${sources[item.source]||item.source} · ${resultState(item)}`));
  const manual=item.experienceScoreSource==='Recruiter',automatic=item.experienceScoreSource==='AI';
  const explanation=item.result?.explanation;
  const experience=explanation?.experience;
  const conflicting=experience?.status==='conflicting';
  const scoped=explanation?.experience_review_evidence?.some?.(entry=>entry.kind==='scoped_duration')||
   explanation?.experience_evidence?.scopes?.relevant?.status==='explicit';
  const experienceReason=conflicting?'CV có các số năm kinh nghiệm mâu thuẫn.':scoped
   ?'CV có số năm gắn với một phạm vi riêng. AI chưa xác nhận được số năm phù hợp với JD.'
   :'AI chưa xác định được tổng số năm kinh nghiệm.';
  const provisional=item.experienceScoreSource==='Provisional'||(!manual&&!automatic&&item.canReviewExperience&&(conflicting||experience?.status==='unknown'));
  const experienceLabel=manual?'Kinh nghiệm - HR chấm':automatic?'Kinh nghiệm - AI chấm':'Kinh nghiệm';
  const scores=node('div','','review-evidence-scores');
  const totalNote=provisional&&item.score==null?'Chưa xác định được điểm tổng. Chờ HR cập nhật.':item.hybridAssessment?.label;
  const experienceNote=provisional?'Điểm tạm · Chờ HR cập nhật':automatic&&item.canReviewExperience?'Điểm tạm · Chờ HR xác nhận':'';
  [
   ['Điểm tổng',item.score,totalNote,item.hybridAssessment],
   ['Ngữ nghĩa / từ vựng',item.semanticScore],
   ['Kỹ năng',item.skillScore],
   [experienceLabel,provisional?0:item.experienceScore,experienceNote]
  ].forEach(([label,value,note,assessment])=>{
   const cell=node('div');cell.append(node('small',label),node('strong',score(value,assessment)));
   if(note)cell.append(node('small',note));
   scores.append(cell);
  });
  content.append(scores);
  if(item.error)content.append(node('p',item.error,'error-text'));
  for(const warning of item.result?.document?.warnings||[])content.append(node('p',warning,'batch-disclaimer'));
  if(provisional)content.append(node('p',experienceReason,'status'));
  const missing=(Array.isArray(explanation?.missing_components)?explanation.missing_components:[]).filter(key=>!(manual||provisional)||key!=='experience');
  if(missing.length){
   content.append(node('p','Chưa tính được điểm tổng vì thiếu dữ liệu: '+missing.map(k=>({semantic:'ngữ nghĩa',skills:'kỹ năng',experience:'kinh nghiệm'})[k]||k).join(', '),'status'));
   if(missing.includes('experience')){
    const status=explanation.experience?.status;
    content.append(node('p',status==='no_requirement'?'JD chưa có mức số năm để AI đối chiếu.':status==='conflicting'?'Các thông tin số năm kinh nghiệm trong CV mâu thuẫn nhau.':'AI chưa trích được tổng số năm kinh nghiệm từ CV.'));
   }
  }
  if(explanation&&(item.canReviewExperience||explanation.experience||Array.isArray(explanation.experience_review_evidence)))experienceEvidence(content,item,batchId,explanation);
  aiExperienceHistory(content,item,experience,item.canReviewExperience?experienceReason:'');
  if(item.canReviewExperience)experienceReview(content,item,batchId,version,message);
  const requirements=explanation?.skills?.requirements;
  if(Array.isArray(requirements)&&requirements.length){content.append(node('h3','Yêu cầu và bằng chứng CV'));requirements.forEach(r=>{const section=node('section','','review-evidence-row');section.append(node('strong',r.requirement||r.normalized||'Kỹ năng'),node('p',({matched:'Đã đề cập',not_found:'Chưa tìm thấy',needs_review:'Cần rà soát'})[r.status]||'Chưa xác định'));(r.evidence||[]).forEach(e=>section.append(node('blockquote',e.context||e.matched_text||'')));content.append(section)})}
  if(item.result?.document?.raw_text){const details=node('details');details.append(node('summary','Văn bản trích xuất từ CV'),node('pre',item.result.document.raw_text));content.append(details)}
  content.append(node('p','Điểm hỗ trợ rà soát hồ sơ. Quyết định tuyển dụng thuộc về nhà tuyển dụng.','batch-disclaimer'));if(!modal.open)modal.showModal();
 }
 async function previewCv(item,batchId){
  const version=++previewVersion,content=$('dialogContent'),modal=$('mainDialog');modal.classList.add('cv-detail-dialog');modal.setAttribute('aria-label','Xem CV đã lưu trong đợt xét');content.replaceChildren(node('h2','CV: '+(item.name||item.fileName||'Chưa cung cấp tên')),node('p','Đang tải hồ sơ…'));if(!modal.open)modal.showModal();
  const path='/'+encodeURIComponent(batchId)+'/items/'+item.id;
  try{const data=await api(path+'/preview');if(previewVersion!==version||!modal.open)return;
   content.replaceChildren(node('h2',item.source==='Upload'?'CV tải lên: '+(item.fileName||item.name):'CV: '+(item.name||'Chưa cung cấp tên')),node('p','Email người gửi: '+(item.email||'Chưa cung cấp')));
   if(item.fileName){const link=node('a','Tải tệp gốc','button secondary small');link.href='/api/recruiter/reviews'+path+'/document';content.append(link)}
   if(data.kind==='pdf'){const frame=node('iframe','','review-cv-preview');frame.title='Nội dung CV đã lưu';frame.src='/api/recruiter/reviews'+path+'/document?inline=true';content.append(frame,node('p','Nếu trình duyệt không hiển thị PDF, dùng Tải tệp gốc để xem.'))}
   else if(data.kind==='text'){content.append(node('p',data.note||''),node('pre',data.text,'review-cv-text'))}
   else throw Error('Định dạng xem CV chưa được hỗ trợ.');
  }catch(e){if(previewVersion===version&&modal.open){content.replaceChildren(node('h2','Chưa mở được CV'),node('p',e.message,'error-text'));if(item.fileName){const link=node('a','Tải tệp gốc','button secondary');link.href='/api/recruiter/reviews'+path+'/document';content.append(link)}}}
 }
 $('mainDialog').addEventListener('close',()=>{previewVersion++});
 async function loadDetail(){
  if(!active)return;const id=active,query=filter(),version=++detailVersion;const batch=await api('/'+id+'?'+query);if(active!==id||query!==filter()||version!==detailVersion)return;
  pending=['Queued','Running'].includes(batch.queueState);
  $('resumeReview').disabled=busy||pending||(batch.completed===batch.total&&!batch.errors);
  $('pauseReview').disabled=busy||!pending;
  $('reviewDetail').hidden=false;$('reviewTitle').textContent=batch.title;$('reviewMeta').textContent=`${window.RecruitVietnamese?.modelName(batch.model)||batch.model} · ${queueLabels[batch.queueState]||''} · ${batch.completed??0}/${batch.total??batch.items.length} đã có kết quả · ${batch.errors??0} lỗi · ${batch.items.length} hiển thị`;
  $('reviewSelectionStatus').textContent='Đang xem: '+batch.title+' · '+new Date(batch.createdAt).toLocaleString('vi-VN');
  $('reviewJDText').textContent=batch.configuration?.job_description||'Đợt cũ chưa lưu nội dung JD.';
  $('exportReviews').href='/api/recruiter/reviews/'+id+'/excel?'+query;
  const jobId=Number(batch.configuration?.job_id);if($('reviewFeedbackLink'))$('reviewFeedbackLink').href='/Recruiter?tab=notifications'+(Number.isSafeInteger(jobId)&&jobId>0?'&job='+jobId:'');
  $('reviewRows').replaceChildren();$('reviewEmpty').hidden=batch.items.length>0;
  for(const item of batch.items){const row=node('tr'),name=node('td');name.append(node('strong',item.source==='Upload'?'Chưa cung cấp tên người gửi':item.name||'Chưa cung cấp tên'),node('small',item.email||'Email: chưa cung cấp'));if(item.fileName)name.append(node('small','Tệp: '+item.fileName));
   const scoreSource=({Recruiter:' · HR',AI:' · AI',Provisional:' · Tạm'})[item.experienceScoreSource]||'';
   const total=node('td',score(item.score,item.hybridAssessment),'batch-score');
   if(item.hybridAssessment)total.append(node('small',item.hybridAssessment.label));
   row.append(name,node('td',sources[item.source]||item.source),node('td',new Date(batch.createdAt).toLocaleString('vi-VN')),node('td',resultState(item)),total,...['semanticScore','skillScore','experienceScore'].map(key=>node('td',score(item[key])+(key==='experienceScore'?scoreSource:''),'batch-score')));
   const action=node('td'),actions=node('div','','review-row-actions'),cv=node('button','Xem CV','button secondary small'),button=node('button','Xem đánh giá AI','button secondary small');cv.type=button.type='button';cv.onclick=()=>previewCv(item,id);button.onclick=()=>evidence(item,id);actions.append(cv,button);action.append(actions);row.append(action);$('reviewRows').append(row)}
  window.RecruitPagination?.refresh();
 }
 async function chooseBatch(id){
  if(busy)return;active=id||null;detailVersion++;pending=false;$('reviewDetail').hidden=true;$('reviewRows').replaceChildren();window.RecruitPagination?.reset($('reviewRows'));$('resumeReview').disabled=$('pauseReview').disabled=true;$('reviewActivity').textContent='';historyState();
  $('reviewSelectionStatus').textContent=active?'Đang tải hồ sơ của đợt đã chọn…':'';
  const version=++selectionVersion;try{await loadDetail()}catch(e){if(selectionVersion===version)$('reviewSelectionStatus').textContent=e.message}
 }
 async function loadHistory(){
  const query=new URLSearchParams(),from=$('batchFrom').value,to=$('batchTo').value;
  if(from&&to&&from>to)throw Error('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
  if($('batchQuery').value.trim())query.set('q',$('batchQuery').value.trim());
  if(from)query.set('from',new Date(from+'T00:00:00').toISOString());if(to){const until=new Date(to+'T00:00:00');until.setDate(until.getDate()+1);query.set('to',until.toISOString())}
  if($('batchArchived').checked)query.set('includeArchived','true');
  const version=++historyVersion;$('batchSearchStatus').textContent='Đang tìm đợt xét…';const batches=await api(query.size?'?'+query:'');if(version!==historyVersion)return;history.replaceChildren();
  $('batchSearchStatus').textContent=batches.length?`${batches.length} đợt phù hợp${batches.length===200?' (tối đa 200 đợt mới nhất; hãy thu hẹp tên hoặc ngày để tìm đợt cũ hơn)':''}.`:'Không có đợt phù hợp.';
  const label=node('label','Chọn đợt xét'),select=node('select');select.className='review-batch-select';select.setAttribute('aria-label','Chọn đợt xét đã lưu');
  const placeholder=node('option','— Chọn một đợt xét —');placeholder.value='';select.append(placeholder);
  batches.forEach(b=>{const option=node('option',`${b.title} · ${window.RecruitVietnamese?.modelName(b.model)||b.model} · ${b.completed}/${b.total} đã xét · ${new Date(b.createdAt).toLocaleString('vi-VN')}`);option.value=b.id;select.append(option)});
  if(active&&!batches.some(b=>b.id===active)){const current=node('option','Đợt đang mở (ngoài bộ lọc hiện tại)');current.value=active;select.append(current)}select.value=active||'';
  select.onchange=async()=>{if(busy){select.value=active||'';return}await chooseBatch(select.value)};
  label.append(select);history.append(label);
 }
 function historyState(){window.history.replaceState(null,'','/ReviewResults'+(active?'?batch='+encodeURIComponent(active):''))}
 $('batchSearchForm').onsubmit=async event=>{event.preventDefault();try{await loadHistory()}catch(e){$('batchSearchStatus').textContent=e.message}};
 $('reviewFilters').onsubmit=async event=>{event.preventDefault();try{await loadDetail();window.RecruitPagination?.reset($('reviewRows'))}catch(e){$('reviewActivity').textContent=e.message}};
 $('resumeReview').onclick=async()=>{
  if(busy||!active)return;busy=true;$('resumeReview').disabled=true;
  try{const result=await api('/'+active+'/queue',{method:'POST'});$('reviewActivity').textContent=result.message;}
  catch(e){$('reviewActivity').textContent=e.message}finally{busy=false;await loadDetail().catch(e=>$('reviewActivity').textContent=e.message)}
 };
 $('pauseReview').onclick=async()=>{if(busy||!active)return;busy=true;try{const result=await api('/'+active+'/pause',{method:'POST'});$('reviewActivity').textContent=result.message}catch(e){$('reviewActivity').textContent=e.message}finally{busy=false;await loadDetail().catch(e=>$('reviewActivity').textContent=e.message)}};
 if($('exportReviewJson'))$('exportReviewJson').onclick=async()=>{if(!active)return;const button=$('exportReviewJson'),id=active;button.disabled=true;try{const data=await api('/'+id+'?'+filter()),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='ket-qua-cv-'+id+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){$('reviewActivity').textContent=e.message}finally{button.disabled=false}};
 const timer=setInterval(async()=>{if(!pending||busy||polling||document.hidden)return;polling=true;try{await loadDetail()}catch(e){$('reviewActivity').textContent='Chưa cập nhật được tiến độ. '+e.message}finally{polling=false}},3000);
 window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
 if(active)void chooseBatch(active);
 loadHistory().catch(e=>{$('batchSearchStatus').textContent=e.message+' Bấm Tìm đợt xét để thử lại.';});
})();
