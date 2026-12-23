const fields=['domain_evidence','skill_evidence','experience_evidence','notes'];
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'};
const json=(value,status=200)=>Response.json(value,{status,headers});
const error=(status,message)=>json({message},status);
function authorized(req,env){
  const user=req.headers.get('oai-authenticated-user-id');
  const email=req.headers.get('oai-authenticated-user-email');
  return Boolean(user&&email&&env.REVIEW_OWNER&&email.trim().toLowerCase()===env.REVIEW_OWNER.trim().toLowerCase());
}
function validate(body,slot){
  if(!body||body.version!==dataset.version||body.slot!==slot||
     !/^[a-f0-9-]{36}$/i.test(body.submission_id||'')||typeof body.submission_id!=='string'||
     typeof body.reviewer!=='string'||!/^[-\p{L}\p{M}\d_]{2,40}$/u.test(body.reviewer.trim())||
     body.reviewer.trim().toLowerCase()==='ai_draft'||!Array.isArray(body.rows)||body.rows.length!==38)return null;
  const rows=[];
  for(const [i,r] of body.rows.entries()){
    if(!r||r.pair_id!==dataset.orders[slot][i]||!['0','1','uncertain'].includes(r.label)) return null;
    const row={pair_id:r.pair_id,label:r.label};
    for(const k of fields){
      if(typeof r[k]!=='string'||r[k].length>1200||!r[k].trim())return null;
      row[k]=r[k].trim();
    }
    rows.push(row);
  }
  return {slot,version:dataset.version,reviewer:body.reviewer.trim(),rows};
}
async function handle(req,env){
  const url=new URL(req.url),path=url.pathname;
  if(req.method==='GET'&&['/','/ket-qua','/phieu'].includes(path)){
    const nonce=crypto.randomUUID().replaceAll('-','');
    return new Response(renderPage(nonce),{headers:{...headers,'Content-Type':'text/html; charset=utf-8',
     'Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
  }
  if(path==='/api/results'&&req.method==='GET'){
    if(!authorized(req,env))return error(req.headers.has('oai-authenticated-user-id')?403:401,'Chỉ chủ phiếu có thể xem kết quả.');
    const {results}=await env.DB.prepare('SELECT slot,submitted_at,payload FROM submissions ORDER BY slot').all();
    return json({links:{A:env.INVITE_A,B:env.INVITE_B},submissions:results.map(r=>({at:r.submitted_at,...JSON.parse(r.payload)}))});
  }
  if(path==='/favicon.ico')return new Response(null,{status:204});
  if(!['/api/form','/api/submit'].includes(path)||req.method!=='POST')return error(404,'Không tìm thấy trang.');
  if(req.headers.get('Origin')&&req.headers.get('Origin')!==url.origin)return error(403,'Nguồn yêu cầu không hợp lệ.');
  const key=req.headers.get('X-Review-Invite');
  const slot=key&&key===env.INVITE_A?'A':key&&key===env.INVITE_B?'B':null;
  if(!slot)return error(403,'Liên kết chưa đúng hoặc đã hết hạn. Vui lòng mở lại đường dẫn đầy đủ.');
  const find=()=>env.DB.prepare('SELECT submission_id,submitted_at FROM submissions WHERE slot=?').bind(slot).first();
  if(path==='/api/form'){
    const prior=await find();
    if(prior)return json({slot,closed:true});
    return json({slot,version:dataset.version,tasks:dataset.orders[slot].map(id=>{
      const [cv,jd]=dataset.pairs[id];return {id,cv:dataset.profiles[cv],job:dataset.jobs[jd]};
    })});
  }
  if(!req.headers.get('content-type')?.startsWith('application/json'))return error(415,'Dữ liệu không đúng định dạng.');
  if(Number(req.headers.get('content-length'))>900000)return error(413,'Phiếu quá dài.');
  let body;
  try{body=await req.json()}catch{return error(400,'Dữ liệu không hợp lệ.')}
  const payload=validate(body,slot);
  if(!payload)return error(422,'Kiểm tra mã người chấm và 38 cặp trước khi nộp.');
  const now=new Date().toISOString();
  const res=await env.DB.prepare('INSERT INTO submissions(slot,submission_id,submitted_at,payload) VALUES(?,?,?,?) ON CONFLICT DO NOTHING')
    .bind(slot,body.submission_id,now,JSON.stringify(payload)).run();
  if(res.meta.changes===1)return json({ok:true,at:now},201);
  const prior=await find();
  if(prior?.submission_id===body.submission_id)return json({ok:true,at:prior.submitted_at});
  return error(409,'Liên kết đã nhận một bài. Bài đã nộp được giữ nguyên.');
}
export default {async fetch(req,env){
  try{return await handle(req,env)}catch{return error(503,'Máy chủ chưa phản hồi. Hãy thử lại sau.')}
}};

