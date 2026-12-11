// Offline sharing checks: node tests/share-flow.test.cjs
async function runShareTests(html){
 const prefixes=['function publicShareURL(){','function makeShareImage(','async function tryNativeImageShare(','function downloadShareImage(','async function shareMatchImage('];
 const source=prefixes.map(p=>{const a=html.split('\n').filter(l=>l.startsWith(p));if(a.length!==1)throw Error('Missing '+p);return a[0];}).join('\n');
 const factory=new Function('navigator','location','File','document','URL','setTimeout','showToast','recordUsage',source+'\nreturn {publicShareURL,makeShareImage,tryNativeImageShare,shareMatchImage};');
 const assert=(v,m)=>{if(!v)throw Error(m);};
 const scenarios=[];
 async function test(name,fn){await fn();scenarios.push(name);}
 function mock(nav={},FileClass=class {constructor(parts,name){this.name=name;}},path='/index.html'){
  const events=[];const a={click(){events.push('download:'+this.download);},remove(){events.push('removed');}};
  const api=factory(nav,{origin:'https://kafadengi.app',pathname:path,hash:'#uyum=PRIVATE',search:'?token=PRIVATE'},FileClass,{createElement:()=>a,body:{append(){}}},{createObjectURL:()=> 'blob:test',revokeObjectURL:()=>events.push('revoked')},fn=>fn(),m=>events.push(m),m=>events.push('usage:'+m));
  return {api,events,entry:api.makeShareImage({},'card.png')};
 }
 await test('public URL excludes private hash and query',()=>{const {api}=mock();assert(api.publicShareURL()==='https://kafadengi.app/','Public address');const old=mock({},undefined,'/kim-hakli/index.html');assert(old.api.publicShareURL()==='https://kafadengi.app/kim-hakli/','Subpath retained');});
 await test('native share sends only selected file',async()=>{let sent;const m=mock({canShare:()=>true,share:async p=>{sent=p;}});await m.api.shareMatchImage(m.entry);assert(Object.keys(sent).join()==='files'&&sent.files[0]===m.entry.file,'Only file shared');assert(m.events.includes('usage:match_share')&&!m.events.some(x=>x.startsWith('download:')),'Native success');});
 await test('cancel does not trigger download',async()=>{const m=mock({canShare:()=>true,share:async()=>{throw {name:'AbortError'};}});await m.api.shareMatchImage(m.entry);assert(m.events.length===0,'Cancel remains cancel');});
 await test('unsupported native sharing downloads image',async()=>{const m=mock({canShare:()=>false,share:async()=>{throw Error('must not call');}});await m.api.shareMatchImage(m.entry);assert(m.events.includes('download:card.png')&&m.events.includes('revoked'),'Download and cleanup');});
 await test('missing File constructor keeps PNG download',async()=>{const m=mock({},null);assert(!m.entry.file&&m.entry.blob,'Blob retained');await m.api.shareMatchImage(m.entry);assert(m.events.includes('download:card.png'),'Download without File');});
 await test('native share failure falls back to download',async()=>{const m=mock({canShare:()=>true,share:async()=>{throw Error('unsupported');}});await m.api.shareMatchImage(m.entry);assert(m.events.includes('download:card.png'),'Failure fallback');});
 await test('missing image does not download',async()=>{const m=mock();await m.api.shareMatchImage(null);assert(!m.events.some(x=>x.startsWith('download:')),'No false download');});
 return scenarios;
}
if(typeof module!=='undefined'&&require.main===module){const fs=require('node:fs'),path=require('node:path');runShareTests(fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8')).then(r=>{for(const name of r)console.log('PASS '+name);console.log(r.length+' sharing checks passed.');}).catch(e=>{console.error(e);process.exitCode=1;});}
