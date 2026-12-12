// Cloudflare Pages: node scripts/build-pages.cjs
// Publish only explicit public assets, never the entire repository.
const fs=require('node:fs');
const path=require('node:path');
// Preserve only public launch labels, not arbitrary query data.
function launchRedirect(id,search){
 const allowed={utm_source:['instagram','tiktok','whatsapp'],utm_medium:['organic_social'],utm_campaign:['launch']};
 const found={};
 for(const part of String(search||'').replace(/^\?/,'').split('&')){
  const pos=part.indexOf('=');if(pos<0)continue;
  try{const key=decodeURIComponent(part.slice(0,pos)),value=decodeURIComponent(part.slice(pos+1));if(Object.prototype.hasOwnProperty.call(allowed,key)&&allowed[key].includes(value)&&!Object.prototype.hasOwnProperty.call(found,key))found[key]=value;}catch(e){}
 }
 const query=Object.keys(allowed).filter(k=>found[k]).map(k=>k+'='+encodeURIComponent(found[k])).join('&');
 return '../../'+(query?'?'+query:'')+'#ikilem-'+id;
}
function preparePreview(content,id){
 const old="<script>location.replace('../../#ikilem-"+id+"');</script>";
 const next='<script>const target=('+launchRedirect.toString()+')('+id+',location.search);const link=document.querySelector(\'a[href="../../#ikilem-'+id+'"]\');if(link)link.setAttribute("href",target);location.replace(target);</script>';
 return content.replace(old,next);
}
function build(root, io=fs){
 const out=path.join(root,'dist');
 const old='https://kimhakli.github.io/kim-hakli/';
 const domain='https://kafadengi.app/';
 const index=io.readFileSync(path.join(root,'index.html'),'utf8');
 const match=index.match(/const previewStoryIds=new Set\(\[([\d,\s]+)\]\);/);
 if(!match)throw Error('Preview manifest missing');
 const ids=match[1].split(',').map(x=>Number(x.trim()));
 if(!ids.length||ids.some(id=>!Number.isSafeInteger(id)||id<1)||new Set(ids).size!==ids.length)throw Error('Invalid preview IDs');
 const textFiles=['index.html','robots.txt','sitemap.xml','ads.txt','gizlilik.html','iletisim.html','grup.html',...ids.map(id=>'ikilem/'+id+'/index.html')];
 const assets=['assets/favicon.svg','assets/social-cover.png','assets/kafadengi-scenes-v1.avif'];
 const files=[...textFiles,...assets];
 // Preflight before touching the build output. Reject links and non-files.
 for(const rel of files){
  let current=root;
  for(const segment of rel.split('/')){
   current=path.join(current,segment);
   if(io.lstatSync(current).isSymbolicLink())throw Error('Unexpected symlink: '+rel);
  }
  if(!io.lstatSync(current).isFile())throw Error('Missing public file: '+rel);
 }
 if(io.existsSync(out)&&io.lstatSync(out).isSymbolicLink())throw Error('Output is a symlink');
 const texts=textFiles.map(rel=>{
  let content=io.readFileSync(path.join(root,rel),'utf8');
  if(rel.startsWith('ikilem/')) {
   // Only replace known old absolute domain references; keep relative navigation intact.
   content=content.split(old).join(domain);
   content=preparePreview(content,Number(rel.split('/')[1]));
   if(!content.includes('rel="canonical" href="'+domain+rel.replace('index.html','')+'"'))throw Error('Unexpected canonical: '+rel);
  }
  return {rel,content};
 });
 io.rmSync(out,{recursive:true,force:true});
 for(const {rel,content} of texts){
  const dest=path.join(out,rel);io.mkdirSync(path.dirname(dest),{recursive:true});io.writeFileSync(dest,content,'utf8');
 }
 for(const rel of assets){
  const dest=path.join(out,rel);io.mkdirSync(path.dirname(dest),{recursive:true});io.copyFileSync(path.join(root,rel),dest);
 }
 return files.length;
}
if(require.main===module)console.log('Cloudflare Pages: '+build(path.resolve(__dirname,'..'))+' public files prepared.');
module.exports={build,launchRedirect,preparePreview};
