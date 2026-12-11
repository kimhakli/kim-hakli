// Offline social deep links: node tests/launch-links.test.cjs
function runLaunchLinkTests(buildSource,preview){
 const start=buildSource.indexOf('function launchRedirect('),end=buildSource.indexOf('function build(',start);
 const {launchRedirect,preparePreview}=new Function(buildSource.slice(start,end)+'\nreturn {launchRedirect,preparePreview};')();
 const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
 const query='?utm_source=instagram&utm_medium=organic_social&utm_campaign=launch';
 const checks=[
 ['Plain share link unchanged',()=>assert(launchRedirect(59,'')==='../../#ikilem-59','Plain link')],
 ['Instagram campaign survives redirect',()=>assert(launchRedirect(59,query)==='../../'+query+'#ikilem-59','Campaign')],
 ['TikTok supported',()=>assert(launchRedirect(60,'?utm_source=tiktok')==='../../?utm_source=tiktok#ikilem-60','TikTok')],
 ['Unknown fields and values dropped',()=>assert(launchRedirect(59,'?email=private%40example.com&utm_source=unknown&next=https://example.com&token=secret')==='../../#ikilem-59','Private data or external URL')],
 ['Malformed input handled',()=>assert(launchRedirect(59,'?utm_source=%ZZ&utm_campaign=launch')==='../../?utm_campaign=launch#ikilem-59','Malformed input')],
 ['Preserves correct story and drops malicious destination',()=>assert(launchRedirect(59,'?utm_source=instagram&redirect=https://example.com')==='../../?utm_source=instagram#ikilem-59','Safe destination')],
 ['Real preview script and fallback link',()=>{const out=preparePreview(preview,59);assert(out!==preview&&out.includes('href="../../#ikilem-59"'),'Fallback link');let redirect,href;const script=out.match(/<script>([\s\S]*?)<\/script>/)[1];new Function('location','document',script)({search:query,replace:x=>redirect=x},{querySelector:s=>({setAttribute:(k,v)=>href=v})});assert(redirect==='../../'+query+'#ikilem-59'&&href===redirect,'Browser redirect');}],
 ['Unrecognized preview remains intact',()=>assert(preparePreview('other markup',59)==='other markup','Safe fallback')]
 ];for(const [name,fn] of checks)fn();return checks.map(x=>x[0]);
}
if(typeof module!=='undefined'&&require.main===module){const fs=require('node:fs'),path=require('node:path'),read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');for(const name of runLaunchLinkTests(read('scripts/build-pages.cjs'),read('ikilem/59/index.html')))console.log('PASS '+name);}
