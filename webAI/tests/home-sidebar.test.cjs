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
