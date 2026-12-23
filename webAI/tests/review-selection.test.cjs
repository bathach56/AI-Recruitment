const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
class Element{
 constructor(tag='div'){this.tagName=tag;this.value='';this.textContent='';this.children=[];this.hidden=false;this.events={};this.open=false;this.classList={add(){},remove(){}}}
 append(...children){this.children.push(...children)}replaceChildren(...children){this.children=[...children]}setAttribute(name,value){this[name]=value}addEventListener(name,fn){this.events[name]=fn}showModal(){this.open=true}close(){this.open=false;this.events.close?.()}
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const childrenOf=node=>[node,...node.children.flatMap(childrenOf)];
const batch=(id='a',name='Đợt A')=>({id,title:name,model:'TF-IDF',queueState:'Complete',createdAt:'2026-11-11T04:00:00Z',configuration:{job_id:25},completed:1,total:1,errors:0,items:[{id:7,name:'Nguyễn An',email:'an@example.test',source:'Application',fileName:'CV.pdf',state:'Complete',score:0}]});
function setup({search='',respond}={}){
 const elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id)};get('reviewDetail').hidden=true;get('reviewState').value='all';get('reviewOrder').value='desc';
 const requests=[],location={search},context={URLSearchParams,location,document:{getElementById:get,createElement:tag=>new Element(tag),hidden:false},window:{history:{replaceState:(_,__,url)=>location.search=new URL(url,'http://localhost').search},addEventListener(){}},setInterval(){return 1},clearInterval(){},fetch:async(url,options)=>{requests.push(url);const result=await(respond?.(url,options)??(url==='/api/recruiter/reviews'?[batch(),batch('b','Đợt B')]:url.includes('/preview')?{kind:'pdf'}:batch(url.includes('/b?')?'b':'a')));return {ok:true,json:async()=>result}}};
 vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(__dirname,'../wwwroot/js/review-results.js'),'utf8'),context);
 return {get,requests,location,select:()=>get('reviewHistory').children[0].children[0]};
}
test('Hybrid labels use the server assessment in the results table and evidence dialog',async()=>{
 const data=batch();data.model='Hybrid';
 const base=data.items[0];
 data.items=[
  {...base,score:70.999,hybridAssessment:{threshold:71,meetsThreshold:false,label:'Dưới ngưỡng 71'}},
  {...base,id:8,score:71,hybridAssessment:{threshold:71,meetsThreshold:true,label:'Đạt ngưỡng 71'}},
  {...base,id:9,score:null,state:'Incomplete',hybridAssessment:null}
 ];
 const s=setup({search:'?batch=a',respond:url=>url.includes('/a?')?data:undefined});
 await tick();
 const rows=s.get('reviewRows').children;
 assert.equal(rows.length,3);
 assert.equal(rows[0].children[4].textContent,'< 71%');
 assert.equal(rows[0].children[4].children[0].textContent,'Dưới ngưỡng 71');
 assert.equal(rows[1].children[4].children[0].textContent,'Đạt ngưỡng 71');
 assert.equal(rows[2].children[4].children.length,0);
 rows[1].children.at(-1).children[0].children[1].onclick();
 assert.ok(childrenOf(s.get('dialogContent')).some(el=>el.textContent==='Đạt ngưỡng 71'));
});
test('no automatic first selection; clearing selection hides results and keeps CV/AI actions separate',async()=>{
 const s=setup();await tick();assert.equal(s.get('reviewDetail').hidden,true);assert.deepEqual(s.requests,['/api/recruiter/reviews']);
 const select=s.select();assert.equal(select.value,'');select.value='a';await select.onchange();assert.equal(s.get('reviewDetail').hidden,false);
 const actions=s.get('reviewRows').children[0].children.at(-1).children[0].children;assert.equal(actions[0].textContent,'Xem CV');assert.equal(actions[1].textContent,'Xem đánh giá AI');
 await actions[0].onclick();assert.ok(s.requests.includes('/api/recruiter/reviews/a/items/7/preview'));assert.equal(s.get('mainDialog').open,true);assert.ok(s.get('dialogContent').children.some(n=>n.tagName==='iframe'&&n.src.endsWith('/items/7/document?inline=true')));
 select.value='';await select.onchange();assert.equal(s.get('reviewDetail').hidden,true);assert.equal(s.location.search,'');
});
test('rapid batch changes cannot display the previous company batch response under a new selection',async()=>{
 let release;const s=setup({respond:url=>url.includes('/a?')?new Promise(resolve=>release=resolve):url.includes('/b?')?batch('b','Đợt B'):undefined});await tick();const select=s.select();select.value='a';const first=select.onchange();select.value='b';await select.onchange();assert.equal(s.get('reviewTitle').textContent,'Đợt B');
 release(batch('a','STALE A'));await first;assert.equal(s.get('reviewTitle').textContent,'Đợt B');
});
test('batch search sends title, inclusive local date range and archive preference to the server',async()=>{
 const s=setup({respond:url=>url.startsWith('/api/recruiter/reviews?')?[]:undefined});await tick();s.get('batchQuery').value='Kỹ sư dữ liệu';s.get('batchFrom').value='2026-11-10';s.get('batchTo').value='2026-11-11';s.get('batchArchived').checked=true;
 await s.get('batchSearchForm').onsubmit({preventDefault(){}});const url=new URL(s.requests.at(-1),'http://localhost');assert.equal(url.searchParams.get('q'),'Kỹ sư dữ liệu');assert.equal(url.searchParams.get('includeArchived'),'true');assert.equal(new Date(url.searchParams.get('to'))-new Date(url.searchParams.get('from')),2*86400000);assert.match(s.get('batchSearchStatus').textContent,/Không có đợt/);
 const count=s.requests.length;s.get('batchFrom').value='2026-11-12';await s.get('batchSearchForm').onsubmit({preventDefault(){}});assert.equal(s.requests.length,count);assert.match(s.get('batchSearchStatus').textContent,/Ngày bắt đầu/);
});
test('direct batch URL opens saved results and text CV preview preserves input without inventing a file',async()=>{
 const value=batch();value.items[0]={id:8,name:'Hồ sơ Excel',email:'',source:'ExcelOrText',state:'Queued',score:null};
 const s=setup({search:'?batch=a',respond:url=>url.includes('/preview')?{kind:'text',text:'<script>CV nguyên văn</script>',note:'Nội dung nhập'}:url.includes('/a?')?value:undefined});await tick();assert.equal(s.get('reviewDetail').hidden,false);const actions=s.get('reviewRows').children[0].children.at(-1).children[0].children;await actions[0].onclick();const content=s.get('dialogContent').children;assert.ok(content.some(n=>n.tagName==='pre'&&n.textContent==='<script>CV nguyên văn</script>'));assert.ok(!content.some(n=>n.tagName==='a'));assert.ok(content.some(n=>n.textContent==='Email người gửi: Chưa cung cấp'));
});
test('a direct review link loads even if batch history is unavailable',async()=>{
 const s=setup({search:'?batch=a',respond:url=>url==='/api/recruiter/reviews'?Promise.reject(Error('History unavailable')):undefined});
 await tick();assert.equal(s.get('reviewDetail').hidden,false);assert.equal(s.get('reviewTitle').textContent,'Đợt A');
 assert.match(s.get('batchSearchStatus').textContent,/History unavailable/);
});
test('an automatic experience score of zero stays visible while HR reviews it',async()=>{
 const value=batch();
 value.model='Hybrid';
 value.items[0]={...value.items[0],experienceScore:0,experienceScoreSource:'AI',canReviewExperience:true,
  result:{explanation:{experience:{candidate_years:0,required_years:3,score:0},experience_review_evidence:[]}}};
 const s=setup({search:'?batch=a',respond:url=>url.includes('/a?')?value:undefined});await tick();
 const row=s.get('reviewRows').children[0];
 assert.equal(row.children.at(-2).textContent,'0.0% · AI');
 assert.equal(row.children[3].textContent,'Điểm tạm · Chờ HR');
 row.children.at(-1).children[0].children[1].onclick();
 const content=s.get('dialogContent').children;
 const history=content.find(n=>n.className.includes('experience-ai-history'));
 assert.ok(history.children.some(n=>n.textContent==='Điểm AI 0.0%'));
 assert.ok(history.children.some(n=>n.textContent==='Tổng kinh nghiệm AI đọc được: 0 năm.'));
 assert.ok(history.children.some(n=>n.textContent==='Yêu cầu trong JD: 3 năm.'));
 assert.ok(!childrenOf(s.get('dialogContent')).some(n=>n.tagName==='form'));
 const experience=content.find(n=>n.className==='review-evidence-scores').children[3];
 assert.equal(experience.children[0].textContent,'Kinh nghiệm - AI chấm');
 assert.equal(experience.children[1].textContent,'0.0%');
 assert.equal(experience.children[2].textContent,'Điểm tạm · Chờ HR xác nhận');
 const find=text=>childrenOf(s.get('dialogContent')).find(n=>n.textContent===text);
 find('Rà soát điểm AI').onclick();
 const form=childrenOf(s.get('dialogContent')).find(n=>n.tagName==='form');
 const [points,years]=childrenOf(form).filter(n=>n.tagName==='input');
 assert.equal(points.value,'0');
 assert.equal(years.value??'','');
 find('Hủy').onclick();
 assert.ok(find('Rà soát điểm AI'));
});
test('provisional zero keeps the total visible and the HR review form available',async()=>{
 const value=batch();
 value.model='Hybrid';
 value.items[0]={...value.items[0],score:55,experienceScore:0,experienceScoreSource:'Provisional',canReviewExperience:true,
  result:{explanation:{experience:{status:'unknown',candidate_years:null,required_years:3},missing_components:['experience'],
   experience_review_evidence:[
    {kind:'scoped_duration',text:'HTML - 6 years of professional experience',location:'page:2'},
    {kind:'scoped_duration',text:'jQuery - 3 years of professional experience',location:'page:2'}
   ]}}};
 const s=setup({search:'?batch=a',respond:url=>url.includes('/a?')?value:undefined});await tick();
 const row=s.get('reviewRows').children[0];
 assert.equal(row.children[3].textContent,'Điểm tạm · Chờ HR');
 assert.equal(row.children[4].textContent,'55.0%');
 row.children.at(-1).children[0].children[1].onclick();
 const content=s.get('dialogContent').children;
 assert.ok(childrenOf(s.get('dialogContent')).some(n=>n.tagName==='form'));
 const [total,,,experience]=content.find(n=>n.className==='review-evidence-scores').children;
 assert.equal(total.children[0].textContent,'Điểm tổng');
 assert.equal(experience.children[0].textContent,'Kinh nghiệm');
 assert.equal(experience.children[1].textContent,'0.0%');
 assert.equal(experience.children[2].textContent,'Điểm tạm · Chờ HR cập nhật');
 assert.ok(content.some(n=>n.textContent.includes('CV có số năm gắn với một phạm vi riêng')));
 const [heading,page]=content.find(n=>n.className==='review-experience-evidence').children;
 assert.equal(heading.textContent,'Bằng chứng kinh nghiệm');
 const [header,excerpts]=page.children;
 assert.equal(header.children[0].textContent,'Trang 2');
 assert.equal(header.children[1].href,'/api/recruiter/reviews/a/items/7/document?inline=true#page=2');
 assert.equal(excerpts.open,false);
 assert.equal(excerpts.children[0].textContent,'Xem 2 trích đoạn');
 assert.equal(excerpts.children[1].textContent,'Thời lượng theo kỹ năng hoặc phạm vi riêng');
 assert.equal(excerpts.children[3].textContent,'jQuery - 3 years of professional experience');
});
test('a saved HR score replaces the provisional value in the experience card',async()=>{
 for(const status of ['conflicting','unknown']){
  const value=batch();
  value.model='Hybrid';
  value.items[0]={...value.items[0],score:73,experienceScore:90,experienceScoreSource:'Recruiter',canReviewExperience:true,
   result:{explanation:{experience:{status,candidate_years:null,required_years:3},missing_components:['experience']}}};
  const s=setup({search:'?batch=a',respond:url=>url.includes('/a?')?value:undefined});await tick();
  s.get('reviewRows').children[0].children.at(-1).children[0].children[1].onclick();
  const [total,,,experience]=s.get('dialogContent').children.find(n=>n.className==='review-evidence-scores').children;
  assert.equal(total.children[0].textContent,'Điểm tổng');
  assert.equal(experience.children[0].textContent,'Kinh nghiệm - HR chấm');
  assert.equal(experience.children[1].textContent,'90.0%');
  assert.equal(experience.children.length,2);
 }
});
test('an unavailable total shows a waiting message and zero temporary experience points',async()=>{
 const value=batch();
 value.model='Hybrid';
 value.items[0]={...value.items[0],state:'Incomplete',score:null,experienceScore:null,canReviewExperience:true,
  result:{explanation:{experience:{status:'conflicting',candidate_years:null,required_years:3},missing_components:['experience','skills']}}};
 const s=setup({search:'?batch=a',respond:url=>url.includes('/a?')?value:undefined});await tick();
 s.get('reviewRows').children[0].children.at(-1).children[0].children[1].onclick();
 const [total,,,experience]=s.get('dialogContent').children.find(n=>n.className==='review-evidence-scores').children;
 assert.equal(total.children[1].textContent,'—');
 assert.equal(total.children[2].textContent,'Chưa xác định được điểm tổng. Chờ HR cập nhật.');
 assert.equal(experience.children[0].textContent,'Kinh nghiệm');
 assert.equal(experience.children[1].textContent,'0.0%');
 assert.equal(experience.children[2].textContent,'Điểm tạm · Chờ HR cập nhật');
});
test('saving locks the form and regrading keeps both reviews and the confirmed years',async()=>{
 const value=batch();
 const item=value.items[0]={...value.items[0],score:36.3,experienceScore:0,experienceScoreSource:'Provisional',canReviewExperience:true,
  result:{explanation:{experience:{status:'unknown',candidate_years:null,required_years:8},missing_components:['experience']}}};
 const reviews=[];
 const s=setup({search:'?batch=a',respond:(url,options)=>{
  if(url==='/api/account/session')return {token:'fixture'};
  if(url.endsWith('/experience-score')){
   const request=JSON.parse(options.body);
   assert.equal(request.expectedReviewCount,reviews.length);
   const review={score:request.score,confirmedYears:request.confirmedYears,reviewerName:'hr'+(reviews.length+1)+'@example.test'};
   reviews.push(review);
   Object.assign(item,{experienceScore:review.score,experienceScoreSource:'Recruiter',score:36.3+review.score*.2});
   item.result.recruiter_experience_review=review;
   item.result.recruiter_experience_review_history=[...reviews];
   return item;
  }
  if(url.includes('/a?'))return value;
 }});
 await tick();
 s.get('reviewRows').children[0].children.at(-1).children[0].children[1].onclick();
 const find=(text)=>childrenOf(s.get('dialogContent')).find(n=>n.textContent===text);
 const form=()=>childrenOf(s.get('dialogContent')).find(n=>n.tagName==='form');
 const save=async (score,years)=>{
  const editing=form();
  const inputs=childrenOf(editing).filter(n=>n.tagName==='input');
  inputs[0].value=score;inputs[1].value=years;
  await editing.onsubmit({preventDefault(){}});
 };
 await save('60','');
 assert.equal(form(),undefined);
 assert.ok(find('60.0% · hr1@example.test'));
 find('Chấm lại').onclick();
 assert.ok(form());
 find('Hủy').onclick();
 assert.equal(form(),undefined);
 assert.equal(reviews.length,1);
 find('Chấm lại').onclick();
 await save('72','4.5');
 assert.equal(form(),undefined);
 assert.ok(find('Lịch sử chấm (2 lượt)'));
 assert.ok(find('60.0% · hr1@example.test'));
 assert.ok(find('72.0% · hr2@example.test'));
 assert.ok(find('Xác nhận 4,5 năm'));
 assert.ok(find('AI chưa chấm được điểm kinh nghiệm'));
 assert.ok(find('50.7%'));
});
