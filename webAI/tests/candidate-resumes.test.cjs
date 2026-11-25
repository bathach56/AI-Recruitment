const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync(__dirname+'/../wwwroot/js/candidate-resumes.js','utf8'),ctx);
const ui=ctx.window.CandidateResumes;
test('resume selector chooses primary over newer uploads and handles empty list',()=>{
 assert.equal(ui.primaryId([{id:2},{id:1,isPrimary:true}]),1);assert.equal(ui.primaryId([]),undefined);
});
test('resume preview escapes document text and uses owned preview route rather than response URL',()=>{
 const text=ui.previewMarkup({kind:'text',text:'<script>alert(1)</script>',note:'<img>'},7);
 assert.ok(!text.includes('<script>'));assert.ok(text.includes('&lt;script&gt;'));
 const pdf=ui.previewMarkup({kind:'pdf',url:'https://attacker.test'},7);
 assert.ok(pdf.includes('/api/workspace/resumes/7?inline=true'));assert.ok(!pdf.includes('attacker'));
});
test('multiple uploads isolate a failed file and retry without uploading successful files twice',async()=>{
 const nodes=new Map();const element=id=>{if(!nodes.has(id))nodes.set(id,{id,disabled:false,innerHTML:'',textContent:'',insertAdjacentHTML(){},addEventListener(){},append(){},querySelector:s=>element(s),querySelectorAll:()=>[],closest:()=>element('section')});return nodes.get(id)};
 const root={insertAdjacentHTML(){},querySelector:element};
 const context={window:{},document:{createElement:()=>({textContent:''})},FormData:class{append(key,value){this[key]=value}}};
 vm.createContext(context);vm.runInContext(fs.readFileSync(__dirname+'/../wwwroot/js/candidate-resumes.js','utf8'),context);
 const calls=[];let fail=true;
 context.window.CandidateResumes.enhanceBuilder(root,{isCurrent:()=>true,toast(){},api:async(path,method,data)=>{calls.push(data.file.name);if(data.file.name==='bad.docx'&&fail)throw Error('Lỗi tệp')}});
 element('#resumeUploadFiles').files=[{name:'good.pdf',size:100},{name:'bad.docx',size:100},{name:'blocked.exe',size:10}];
 await element('#resumeUploadForm').onsubmit({preventDefault(){}});
 assert.deepEqual(calls,['good.pdf','bad.docx']);assert.equal(element('#resumeUploadFiles').disabled,false);
 fail=false;await element('#resumeUploadForm').onsubmit({preventDefault(){}});
 assert.deepEqual(calls,['good.pdf','bad.docx','bad.docx']);
});
