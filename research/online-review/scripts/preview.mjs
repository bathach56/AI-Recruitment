import { DatabaseSync } from 'node:sqlite';
import {readFileSync} from 'node:fs';
import http from 'node:http';
import site from '../dist/server/index.js';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync('drizzle/0000_reviews.sql','utf8'));
export const env={DB:{prepare(sql){let stmt=db.prepare(sql),args=[];return {bind(...a){args=a;return this},first(){return stmt.get(...args)},all(){return {results:stmt.all(...args)}},run(){return {meta:stmt.run(...args)}}}}},
  REVIEW_OWNER:'preview@example.test',INVITE_A:'a'.repeat(32),INVITE_B:'b'.repeat(32)};
const server=http.createServer(async(req,res)=>{
  const headers=new Headers(req.headers);for(const k of [...headers.keys()])if(k.startsWith('oai-'))headers.delete(k);
  let data=[];for await(const part of req)data.push(part);
  const url='http://127.0.0.1:57491'+req.url;
  const result=await site.fetch(new Request(url,{method:req.method,headers,body:data.length?Buffer.concat(data):undefined}),env);
  res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
});
if(process.argv[1]?.endsWith('preview.mjs')){
 server.listen(57491,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:57491/phieu#'+env.INVITE_A));
 setTimeout(()=>server.close(),900000).unref();
}
