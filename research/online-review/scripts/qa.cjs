const {chromium}=require('playwright'), assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true});
 try{
 for(const slot of ['a','b']){
   const p=await b.newPage({viewport:{width:slot==='a'?390:1360,height:860}}),errors=[];
   p.setDefaultTimeout(5000);
   p.on('pageerror',e=>errors.push(e.message));
   await p.goto('http://127.0.0.1:57491/phieu#'+slot.repeat(32));
   await p.click('#begin');
   await p.fill('#notes','fixture');
   await p.reload();await p.click('#begin');
   assert.equal(await p.inputValue('#notes'),'fixture');
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await p.screenshot({path:'../../.cache/online-'+slot+'.png'});
   await p.click('#next');assert(await p.locator('#err').innerText());
   await p.evaluate(()=>{
     for(let i=0;i<38;i++){
       document.querySelector('[value=uncertain]').click();
       for(const t of document.querySelectorAll('textarea')){t.value='Test local only';t.dispatchEvent(new Event('input'))}
       document.querySelector('#next').click();
     }
   });
   await p.click('#send');
   await p.getByText('Đã nhận phiếu '+slot.toUpperCase()).waitFor();
   await p.reload();await p.getByText('Phiếu đã được nộp').waitFor();
   await p.goto('http://127.0.0.1:57491/ket-qua');
   await p.getByText('Đăng nhập bằng ChatGPT').waitFor();
   assert.deepEqual(errors,[]);console.log('PASS: '+slot+' draft, 38 pairs, submit once, owner gate');
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,410));process.exitCode=1});
