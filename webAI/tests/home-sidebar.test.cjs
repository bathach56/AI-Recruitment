const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function spotlight(list){
 const context={window:{addEventListener(){}},location:{search:''},URLSearchParams,document:{querySelector:()=>null}};
 vm.createContext(context);
 const source=fs.readFileSync(path.join(__dirname,'../wwwroot/js/career.js'),'utf8').replace(/ start\(\)\.catch\(error=>\{app\.innerHTML=notice\(esc\(error.message\)\)\}\);/,'globalThis.render=(list)=>{jobs=list;return companySpotlight()};');
 vm.runInContext(source,context);return context.render(list);
}
test('company sidebar consumes public job DTO without status, groups by company and excludes demos',()=>{
 const company={id:1,name:'A & <Company>',industry:'Technology',initials:'A',color:''};
 const output=spotlight([{id:4,title:'Backend',company},{id:5,title:'Frontend',company},{id:6,isDemo:true,title:'Demo',company:{id:2,name:'Demo'}}]);
 assert.match(output,/2 tin đang tuyển/);assert.match(output,/A &amp; &lt;Company&gt;/);
 assert.match(output,/href="\/Jobs\/4"/);assert.equal((output.match(/home-company-item/g)||[]).length,1);
 assert.doesNotMatch(output,/Chưa có công ty/);
});
test('company sidebar distinguishes empty results from loading failure',()=>{
 assert.match(spotlight([]),/Chưa có công ty có tin tuyển dụng đang mở/);
});
test('only signed-in candidates see the profile callout and candidate sidebar data',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../wwwroot/js/career.js'),'utf8').replace(
  / start\(\)\.catch\(error=>\{app\.innerHTML=notice\(esc\(error.message\)\)\}\);/,
  'globalThis.renderSidebar=async value=>{session=value;await loadHomeSidebar()};');
 for(const session of [{authenticated:false},{authenticated:true,role:'Recruiter'},{authenticated:true,role:'Candidate'}]){
  const sidebar={innerHTML:'',isConnected:true};
  const calls=[];
  const context={window:{addEventListener(){}},location:{search:''},URLSearchParams,FormData,
   document:{querySelector:selector=>selector==='#homeSidebar'?sidebar:null},
   fetch:async url=>{calls.push(url);return {ok:true,json:async()=>[]}}};
  vm.createContext(context);
  vm.runInContext(source,context);
  await context.renderSidebar(session);
  assert.match(sidebar.innerHTML,/Công ty đang tuyển/);
  if(session.role==='Candidate'){
   assert.match(sidebar.innerHTML,/Chuẩn bị cho cơ hội mới/);
   assert.match(sidebar.innerHTML,/href="\/Candidate"[^>]*>Hồ sơ của bạn/);
   assert.equal(calls.length,3);
  }else{
   assert.doesNotMatch(sidebar.innerHTML,/Chuẩn bị cho cơ hội mới|Hồ sơ của bạn|homeSide0/);
   assert.deepEqual(calls,[]);
  }
 }
});
