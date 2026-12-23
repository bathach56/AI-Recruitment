import site from '../dist/server/index.js';
import {env} from './preview.mjs';
import assert from 'node:assert/strict';
const ask=(p,headers={},body)=>site.fetch(new Request('https://local.test/api/'+p,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...headers},body:body?JSON.stringify(body):undefined}),env);
const owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':env.REVIEW_OWNER};
assert.equal((await ask('results')).status,401);
assert.equal((await ask('results',{...owner,'oai-authenticated-user-email':'other@example.test'})).status,403);
assert.equal((await ask('form',{},{})).status,403);
for(const slot of ['A','B']){
 const headers={'X-Review-Invite':env['INVITE_'+slot]};
 const {tasks,version}=await (await ask('form',headers,{})).json();
 assert.equal(tasks.length,38);
 const completed={version,slot,reviewer:'NC-'+slot,submission_id:crypto.randomUUID(),rows:tasks.map(t=>({pair_id:t.id,label:'uncertain',domain_evidence:'fixture',skill_evidence:'fixture',experience_evidence:'fixture',notes:'fixture'}))};
 const send=body=>ask('submit',headers,body);
 assert.equal((await send({...completed,rows:completed.rows.slice(1)})).status,422);
 assert.equal((await send({...completed,slot:'other'})).status,422);
 assert.equal((await send(completed)).status,201);
 assert.equal((await send(completed)).status,200);
 assert.equal((await send({...completed,submission_id:crypto.randomUUID()})).status,409);
 assert.deepEqual(await (await ask('form',headers,{})).json(),{slot,closed:true});
}
const data=await (await ask('results',owner)).json();
assert.equal(data.submissions.length,2);
assert(data.submissions.every(s=>s.rows.length===38));
console.log('PASS: D1 schema, A/B invites, 38 rows, incomplete, duplicate, retry, owner access and isolation.');
