// Offline social deep links: node tests/launch-links.test.cjs
function runLaunchLinkTests(buildSource,preview){
 const start=buildSource.indexOf('function launchRedirect('),end=buildSource.indexOf('function build(',start);
 const {launchRedirect,preparePreview}=new Function(buildSource.slice(start,end)+'\nreturn {launchRedirect,preparePreview};')();
 const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
 const query='?utm_source=instagram&utm_medium=organic_social&utm_campaign=launch';
 const checks=[
 ['Plain CTA opens same dilemma',()=>assert(launchRedirect(59,'')==='/#ikilem-59','Plain link')],
 ['Instagram campaign survives CTA navigation',()=>assert(launchRedirect(59,query)==='/'+query+'#ikilem-59','Campaign')],
 ['TikTok supported',()=>assert(launchRedirect(60,'?utm_source=tiktok')==='/?utm_source=tiktok#ikilem-60','TikTok')],
 ['Unknown fields and values dropped',()=>assert(launchRedirect(59,'?email=private%40example.com&utm_source=unknown&next=https://example.com&token=secret')==='/#ikilem-59','Private data or external URL')],
 ['Malformed input handled',()=>assert(launchRedirect(59,'?utm_source=%ZZ&utm_campaign=launch')==='/?utm_campaign=launch#ikilem-59','Malformed input')],
 ['Preserves correct story and drops malicious destination',()=>assert(launchRedirect(59,'?utm_source=instagram&redirect=https://example.com')==='/?utm_source=instagram#ikilem-59','Safe destination')],
 ['Real preview stays indexable; CTA and address use safe campaign only',()=>{
  const out=preparePreview(preview,59);
  assert(out!==preview&&out.includes('href="/#ikilem-59"'),'Fallback link');
  assert(!out.includes('location.replace('),'No automatic redirect');
  let href,clean;
  const script=out.match(/<script>([\s\S]*?)<\/script>/)[1];
  new Function('location','document','history',script)(
   {pathname:'/ikilem/59/',search:query+'&token=secret&email=private%40example.com',hash:'#private',replace:()=>{throw Error('Unexpected navigation');}},
   {querySelector:()=>({setAttribute:(k,v)=>href=v})},
   {replaceState:(_state,_title,url)=>clean=url}
  );
  assert(href==='/'+query+'#ikilem-59'&&clean==='/ikilem/59/'+query,'Safe story URL and CTA');
 }],
 ['Unrecognized preview stops build safely',()=>{let failed=false;try{preparePreview('other markup',59);}catch{failed=true;}assert(failed,'Fail closed');}]
 ];for(const [name,fn] of checks)fn();return checks.map(x=>x[0]);
}
if(typeof module!=='undefined'&&require.main===module){const fs=require('node:fs'),path=require('node:path'),read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');for(const name of runLaunchLinkTests(read('scripts/build-pages.cjs'),read('ikilem/59/index.html')))console.log('PASS '+name);}
