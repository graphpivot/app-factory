// Verify the actual deployed runner using a trusted offline fixture. Never logs the token.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const {RUNNER_URL:url,RUNNER_TOKEN:token}=process.env;
if(!url||!token||new URL(url).protocol!=='https:')throw Error('HTTPS runner credentials required');
const html='<!doctype html><meta charset="utf-8"><p id="answer">42</p>';
const plan={requirements:[{id:'R1',description:'42 anzeigen'}],datasets:[],cases:[{id:'positive',requirement:'R1',title:'Richtig',steps:[{action:'text',selector:'#answer',expected:'42'}]},{id:'negative-control',requirement:'R1',title:'Falschen Sollwert erkennen',steps:[{action:'text',selector:'#answer',expected:'43'}]}]};
const res=await fetch(url.replace(/\/$/,'')+'/jobs',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({html,plan,datasets:{}}),signal:AbortSignal.timeout(600000)});
assert.ok(res.ok,'Runner HTTP '+res.status);const report=await res.json();assert.equal(report.artifactHash,createHash('sha256').update(html).digest('hex'));assert.equal(report.results.length,4);
for(const b of ['chrome','firefox']){assert.ok(report.browsers[b]);assert.ok(report.results.some(r=>r.browser===b&&r.id==='positive'&&r.status==='passed'));assert.ok(report.results.some(r=>r.browser===b&&r.id==='negative-control'&&r.status==='failed'));}
console.log('Live runner smoke passed:',report.browsers);
