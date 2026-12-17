// Offline direct story share regression, no network and no real clipboard.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const h=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const get=(a,b)=>{const start=h.indexOf(a),end=h.indexOf(b,start);assert.ok(start>=0&&end>start);return h.slice(start,end);};
const source=get('async function copyDilemmaShare(','function dilemmaSocialPanel(')+get('async function share(c,choice=null)','let toastTimer;');
function fixture(mode){
 const calls=[],toasts=[],usage=[],copied=[];
 const nav={};
 if(['native','cancel','denied'].includes(mode))nav.share=async p=>{calls.push(p);if(mode==='cancel')throw {name:'AbortError'};if(mode==='denied')throw Error('denied');};
 if(mode==='clipboard')nav.clipboard={writeText:async t=>copied.push(t)};
 if(mode==='failed')nav.clipboard={writeText:async()=>{throw Error('denied');}};
 let el;
 const doc={body:{append:x=>{el=x}},createElement:()=>({style:{},select(){},remove(){}}),execCommand:()=>{copied.push(el.value);return mode==='legacy';}};
 const api=new Function('navigator','document','showToast','recordUsage','dilemmaShareURL','dilemmaSocialText',source+'\nreturn {share};')(nav,doc,x=>toasts.push(x),x=>usage.push(x),c=>'https://kafadengi.app/ikilem/'+c.id+'/',(c,_,v)=>c.title+(v===null?'':' ANSWER '+v));
 return {api,calls,toasts,usage,copied};
}
(async()=>{
 const c={id:112,title:'Sence?'};
 for(const mode of ['native','clipboard','legacy','cancel','denied','failed']){
  const f=fixture(mode);await f.api.share(c,null);
  const ok=['native','clipboard','legacy'].includes(mode);assert.equal(f.usage.length,ok?1:0,mode);
  assert.ok(!JSON.stringify([...f.calls,...f.copied]).includes('ANSWER'),mode);
  if(mode==='native')assert.equal(f.calls[0].url,'https://kafadengi.app/ikilem/112/');
  if(['clipboard','legacy'].includes(mode))assert.ok(f.copied[0].endsWith('https://kafadengi.app/ikilem/112/'));
  if(mode==='cancel')assert.equal(f.toasts.length,0);
 }
 assert.ok(h.includes("el.querySelector('[data-friend-share]').addEventListener('click',()=>share(c,null));"));
 console.log('PASS one-tap neutral share, native cancellation, clipboard fallback, failed share not recorded');
})().catch(e=>{console.error(e);process.exitCode=1});
