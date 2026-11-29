// Run on a dedicated runner VM, never on the App Factory host. Only this trusted supervisor invokes Docker.
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {timingSafeEqual,randomUUID} from 'node:crypto';
const exec=promisify(execFile),token=process.env.RUNNER_TOKEN;if(!token||token.length<32)throw Error('RUNNER_TOKEN mindestens 32 Zeichen');
const seccomp=process.env.RUNNER_SECCOMP_PROFILE;if(!seccomp||!seccomp.startsWith('/'))throw Error('RUNNER_SECCOMP_PROFILE (geprüftes absolutes Profil) erforderlich');await access(seccomp);
let busy=false;
function authorized(req){const a=Buffer.from(req.headers.authorization??''),b=Buffer.from('Bearer '+token);return a.length===b.length&&timingSafeEqual(a,b);}
async function readBody(req){let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>12*1024*1024)throw Error('Payload zu groß');chunks.push(chunk);}return JSON.parse(Buffer.concat(chunks).toString());}
async function runJob(payload){const dir=await mkdtemp(join(tmpdir(),'factory-run-'));const name='factory-'+randomUUID();try{await writeFile(join(dir,'job.json'),JSON.stringify(payload),{mode:0o644});const result=await exec('docker',['run','--rm','--name',name,'--network','none','--cap-drop','ALL','--security-opt','no-new-privileges','--security-opt','seccomp='+seccomp,'--pids-limit','256','--memory','2g','--cpus','2','--read-only','--tmpfs','/tmp:rw,nosuid,nodev,size=512m','--shm-size','256m','--mount',`type=bind,source=${join(dir,'job.json')},target=/job.json,readonly`,'app-factory-runner:1'],{timeout:540000,maxBuffer:15*1024*1024});return JSON.parse(result.stdout);}finally{await exec('docker',['rm','-f',name],{timeout:10000}).catch(()=>{});await rm(dir,{recursive:true,force:true});}}
const server=createServer(async(req,res)=>{if(req.method!=='POST'||req.url!=='/jobs'||!authorized(req)){res.writeHead(403).end();return;}if(busy){res.writeHead(429).end();return;}busy=true;try{const payload=await readBody(req);const report=await runJob(payload);res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(report));}catch{res.writeHead(500).end('Runner failed');}finally{busy=false;}});server.requestTimeout=600000;server.listen(Number(process.env.RUNNER_PORT??3100),process.env.RUNNER_BIND??'127.0.0.1');
