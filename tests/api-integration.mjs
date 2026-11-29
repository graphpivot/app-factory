// Run only with a disposable PostgreSQL database after npm run migrate and npm run build.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
const data=await mkdtemp(join(tmpdir(),'factory-http-'));
const origin='http://127.0.0.1:3199';
const server=spawn(process.execPath,['apps/api/main.ts'],{env:{...process.env,NODE_ENV:'test',APP_ORIGIN:origin,PORT:'3199',DATA_DIR:data,ADMIN_USERNAME:'test',ADMIN_PASSWORD:'disposable-test-password',SESSION_SECRET:'disposable-ci-session-secret-0123456789',PREVIEW_ORIGIN:'',PREVIEW_SECRET:''},stdio:'inherit'});
let cookie='';
async function request(path,method='GET',body,requestOrigin=origin){return fetch(origin+path,{method,headers:{Origin:requestOrigin,...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});}
try{
    let ready=false;for(let i=0;i<40;i++){try{ready=(await request('/health/ready')).ok;}catch{}if(ready)break;await sleep(250);}assert.ok(ready,'API readiness');
    assert.equal((await request('/api/projects')).status,401);
    assert.equal((await request('/api/login','POST',{username:'test',password:'wrong'})).status,401);
    const login=await request('/api/login','POST',{username:'test',password:'disposable-test-password'});assert.ok(login.ok);cookie=login.headers.get('set-cookie').split(';')[0];
    assert.equal((await request('/api/projects','POST',{name:'Wrong origin'},'https://invalid.example')).status,403);
    const created=await request('/api/projects','POST',{name:'CI test',mode:'modify',requirements:'Wert anzeigen',html:Buffer.from('<p>42</p>').toString('base64')});assert.equal(created.status,201);const project=await created.json();
    assert.ok((await request('/api/projects/'+project.id)).ok);assert.equal(await (await request('/api/projects/'+project.id+'/original')).text(),'<p>42</p>');
    assert.ok((await request('/api/system')).ok);
    assert.ok((await request('/api/logout','POST')).ok);assert.equal((await request('/api/session')).status,401,'stolen token revoked');
    console.log('HTTP + PostgreSQL smoke passed');
}finally{server.kill('SIGTERM');await Promise.race([new Promise(r=>server.once('exit',r)),sleep(3000)]);await rm(data,{recursive:true,force:true});}
