// Cloudflare Pages: node scripts/build-pages.cjs
// Publish only explicit public assets, never the entire repository.
const fs=require('node:fs');
const path=require('node:path');
const {displayStory}=require('../kafadengi-copy.js');
// Preserve only public launch labels, not arbitrary query data.
function launchRedirect(id,search){
 const allowed={utm_source:['instagram','tiktok','whatsapp','x'],utm_medium:['organic_social'],utm_campaign:['launch']};
 const found={};
 for(const part of String(search||'').replace(/^\?/,'').split('&')){
  const pos=part.indexOf('=');if(pos<0)continue;
  try{const key=decodeURIComponent(part.slice(0,pos)),value=decodeURIComponent(part.slice(pos+1));if(Object.prototype.hasOwnProperty.call(allowed,key)&&allowed[key].includes(value)&&!Object.prototype.hasOwnProperty.call(found,key))found[key]=value;}catch(e){}
 }
 const query=Object.keys(allowed).filter(k=>found[k]).map(k=>k+'='+encodeURIComponent(found[k])).join('&');
 return '/'+(query?'?'+query:'')+'#ikilem-'+id;
}
// Apply only to the Cloudflare build. Legacy checked-in share pages are left intact.
function preparePreview(content,id) {
 const old="<script>location.replace('../../#ikilem-"+id+"');</script>";
 if(content.split(old).length!==2)throw Error('Unexpected preview template: '+id);
 const fallback='href="../../#ikilem-'+id+'"';
 if(content.split(fallback).length!==2)throw Error('Preview vote link missing or duplicated: '+id);
 // Update the CTA, not the document location. Keep the published story indexable.
 // Replace unapproved query parameters and fragments in the address bar without a network navigation.
 const next='<script>const target=('+launchRedirect.toString()+')('+id+',location.search);const link=document.querySelector(\'a[data-kd-vote-link]\');if(link)link.setAttribute("href",target);const clean="/ikilem/'+id+'/"+target.slice(1,target.indexOf("#"));if(location.pathname+location.search+location.hash!==clean)history.replaceState(null,"",clean);</script>';
 return content.replace(fallback,'data-kd-vote-link href="/#ikilem-'+id+'"')
  .replace('href="../../assets/favicon.svg"','href="/assets/favicon.svg"')
  .replace('href="../../kafadengi-ui.css"','href="/kafadengi-ui.css"')
  .replace(old,next);
}
// Cloudflare serves .html files at extensionless routes. Keep built navigation and
// canonical declarations root-scoped, without changing the legacy source pages.
function rootPublicHTML(content){
 return content.replace(/\b(href|src)="\.\/([^"]*)"/g,(_,attr,rel)=>{
  const clean=attr==='href'?rel.replace(/^(gizlilik|iletisim|grup)\.html(?=$|#|\?)/,'$1'):rel;
  return attr+'="/'+clean+'"';
 }).replace(/(<link rel="canonical" href="https:\/\/kafadengi\.app\/(?:gizlilik|iletisim))\.html(">)/g,'$1$2');
}
function escapeHTML(v){return String(v).replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));}
function catalog(html){
 const from=html.indexOf('const cases=['),to=html.indexOf('\n];',from);if(from<0||to<0)throw Error('Missing catalog');
 const rows=JSON.parse(html.slice(from+'const cases='.length,to+2));
 if(!Array.isArray(rows)||!rows.length||rows.some(c=>!Number.isSafeInteger(c.id)||c.id<1||!/^\d{4}-\d{2}-\d{2}$/.test(c.publishedAt)||typeof c.title!=='string'||typeof c.story!=='string')||new Set(rows.map(c=>c.id)).size!==rows.length)throw Error('Invalid catalog');
 return rows;
}
function previewHTML(c,domain,scene){
 const picture=scene?.asset?'assets/'+scene.asset+'.webp':'assets/social-cover.png';
 const alt=escapeHTML(scene?.alt||'Kafadengi');

 const title=escapeHTML(c.title),desc=escapeHTML(displayStory(c.story)+' Sen hangi taraftasın?'),url=domain+'ikilem/'+c.id+'/',cover=domain+picture;
 return '<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' | Kafadengi</title><meta name="description" content="'+desc+'"><link rel="canonical" href="'+url+'"><meta property="og:type" content="article"><meta property="og:locale" content="tr_TR"><meta property="og:site_name" content="Kafadengi"><meta property="og:title" content="'+title+'"><meta property="og:description" content="'+desc+'"><meta property="og:url" content="'+url+'"><meta property="og:image" content="'+cover+'"><meta property="og:image:alt" content="'+alt+'"><meta name="twitter:image:alt" content="'+alt+'"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="'+title+'"><meta name="twitter:description" content="'+desc+'"><meta name="twitter:image" content="'+cover+'"><link rel="icon" href="../../assets/favicon.svg"><link rel="stylesheet" href="../../kafadengi-ui.css"><style>body{margin:0;background:var(--kd-page);color:var(--kd-ink);overflow-wrap:anywhere;font:16px/1.5 system-ui}main{max-width:640px;margin:auto;padding:20px}article{background:var(--kd-paper);border:1px solid var(--kd-edge);border-radius:14px;padding:18px;box-shadow:0 4px 0 var(--kd-depth)}h1{font-size:clamp(26px,6vw,38px);line-height:1.15}p.choice{padding:12px;border-radius:8px;background:var(--kd-a)}p.choice+ p.choice{background:var(--kd-b)}a{display:inline-block;background:var(--kd-action);color:var(--kd-action-ink);padding:12px 18px;border-radius:8px;font-weight:700;text-decoration:none}@media(prefers-color-scheme:dark){body{--kd-page:#171f1d;--kd-paper:#24332d;--kd-ink:#f4faf7;--kd-edge:#799587;--kd-depth:#34483e;--kd-a:#482c31;--kd-b:#392d52;--kd-action:#a8f5cf;--kd-action-ink:#183027}}body{font-family:"Bricolage Grotesque",Arial,sans-serif;--kd-page:#f6f5fb;--kd-ink:#211c31;--kd-paper:white;--kd-edge:#ded9ed;--kd-action:#382267;--kd-action-ink:white;--kd-a:#ffede7;--kd-b:#eee8ff}@media(prefers-color-scheme:dark){body{--kd-page:#13121d;--kd-paper:#221f31;--kd-ink:#fffbff;--kd-edge:#4a435f;--kd-action:#c9b8ff;--kd-action-ink:#171126;--kd-a:#482c31;--kd-b:#392d52}}main{max-width:560px;padding:0 12px 24px}article{padding:14px;border-radius:20px;box-shadow:none}figure{position:relative;margin:0}img{display:block;width:100%;height:auto;aspect-ratio:2;object-fit:cover;border-radius:12px}figcaption{position:absolute;right:6px;bottom:6px;color:white;background:#161321cc;border-radius:5px;padding:2px 6px;font-size:12px}h1{font-size:clamp(24px,5vw,32px);letter-spacing:-.04em;margin:0 0 14px}article a{display:block;text-align:center;border-radius:14px;font-size:18px}small{display:block;text-align:center;margin:8px 0 16px}p.choice{margin:8px 0}main>p{margin:12px 0}main>p strong{font-size:22px;letter-spacing:-.06em}</style></head><body><main><p><strong>kafadengi.</strong> / İKİLEM '+c.id+'</p><article><h1>'+title+'</h1><figure><img width="640" height="320" src="/'+picture+'" alt="'+alt+'" fetchpriority="high"><figcaption>Temsili görsel</figcaption></figure><p>'+escapeHTML(displayStory(c.story))+'</p><a href="../../#ikilem-'+c.id+'">İkilemi cevapla →</a><small>Üyelik gerekmez. 5 cevapta kartın hazır.</small><p class="choice"><strong>A</strong> · '+escapeHTML(c.a)+'</p><p class="choice"><strong>B</strong> · '+escapeHTML(c.b)+'</p></article></main><script>location.replace(\'../../#ikilem-'+c.id+'\');</script></body></html>';
}
function build(root,io=fs,today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())){
 const out=path.join(root,'dist'),domain='https://kafadengi.app/';
 const textFiles=['index.html','robots.txt','ads.txt','gizlilik.html','iletisim.html','grup.html','tahmin.html','tahmin.css','tahmin.js','404.html','kafadengi-ui.css','kafadengi-theme.js','kafadengi-copy.js','kafadengi-compass.js'];
 const assets=["assets/story-1.webp", "assets/story-2.webp", "assets/story-3.webp", "assets/story-4.webp", "assets/story-5.webp", "assets/story-6.webp", "assets/story-7.webp", "assets/story-8.webp", "assets/story-9.webp", "assets/story-10.webp", "assets/story-11.webp", "assets/story-12.webp", "assets/story-13.webp", "assets/story-14.webp", "assets/story-15.webp", "assets/story-16.webp", "assets/story-17.webp", "assets/story-18.webp", "assets/story-19.webp", "assets/story-20.webp", "assets/story-21.webp", "assets/story-22.webp", "assets/story-23.webp", "assets/story-24.webp", "assets/story-25.webp", "assets/story-26.webp", "assets/story-27.webp", "assets/story-28.webp", "assets/story-29.webp", "assets/story-30.webp", "assets/story-31.webp", "assets/story-32.webp", "assets/story-33.webp", "assets/story-34.webp", "assets/story-35.webp", "assets/story-36.webp", "assets/story-37.webp", "assets/story-38.webp", "assets/story-39.webp", "assets/story-40.webp", "assets/story-41.webp", "assets/story-42.webp", "assets/story-43.webp", "assets/story-44.webp", "assets/story-45.webp", "assets/story-46.webp", "assets/story-47.webp", "assets/story-48.webp", "assets/story-49.webp", "assets/story-50.webp", "assets/story-51.webp", "assets/story-52.webp", "assets/story-53.webp", "assets/story-54.webp", "assets/story-55.webp", "assets/story-56.webp", "assets/story-57.webp", "assets/story-58.webp", "assets/story-59.webp", "assets/story-60.webp", "assets/story-61.webp", "assets/story-62.webp", "assets/story-63.webp", "assets/story-64.webp", "assets/story-65.webp", "assets/story-66.webp", "assets/story-67.webp", "assets/story-68.webp", "assets/story-69.webp", "assets/story-70.webp", "assets/story-71.webp", "assets/story-72.webp", "assets/story-73.webp", "assets/story-74.webp", "assets/story-75.webp", "assets/story-76.webp", "assets/story-77.webp", "assets/story-78.webp", "assets/story-95.webp", "assets/story-96.webp", "assets/story-97.webp", "assets/story-98.webp", "assets/story-99.webp", "assets/story-100.webp", "assets/story-101.webp", "assets/story-102.webp", "assets/story-103.webp", "assets/story-104.webp", "assets/story-105.webp", "assets/story-106.webp", "assets/story-107.webp", "assets/story-108.webp", "assets/story-109.webp", "assets/story-110.webp", "assets/story-111.webp", "assets/story-116.webp","assets/story-115.webp", "assets/story-117.webp", "assets/story-118.webp", "assets/story-119.webp", "assets/story-120.webp", "assets/story-121.webp", "assets/story-79.webp", "assets/story-80.webp", "assets/story-81.webp", "assets/story-82.webp", "assets/story-83.webp", "assets/story-84.webp", "assets/story-85.webp", "assets/story-86.webp", "assets/story-87.webp", "assets/story-88.webp", "assets/story-89.webp", "assets/story-90.webp", "assets/story-91.webp", "assets/story-92.webp", "assets/story-93.webp", "assets/story-94.webp", "assets/story-autonomy.webp", "assets/story-boundaries.webp", "assets/story-critical.webp", "assets/story-empathy.webp", "assets/story-fairness.webp", "assets/story-friends.webp", "assets/story-group.webp", "assets/story-harmony.webp", "assets/story-mixed.webp", "assets/story-nuance.webp", "assets/story-trust.webp",'assets/bricolage-OFL.txt', 'assets/bricolage-grotesque-latin-standard-normal.woff2', 'assets/bricolage-grotesque-latin-ext-standard-normal.woff2','assets/favicon.svg','assets/social-cover.png','assets/kafadengi-scenes-v1.avif','assets/balcony.webp','assets/flight.webp','assets/cafe.webp','assets/office.webp','assets/kd-112-family.webp','assets/kd-113-cats.webp','assets/kd-114-breakfast.webp','assets/kd-127-el-emegi.webp','assets/kd-128-elektrik-faturasi.webp'];
 for(const rel of [...textFiles,...assets]){
  let current=root;
  for(const segment of rel.split('/')){current=path.join(current,segment);if(io.lstatSync(current).isSymbolicLink())throw Error('Unexpected symlink: '+rel);}
  if(!io.lstatSync(current).isFile())throw Error('Missing public file: '+rel);
 }
 if(io.existsSync(out)&&io.lstatSync(out).isSymbolicLink())throw Error('Output is a symlink');
 const index=io.readFileSync(path.join(root,'index.html'),'utf8'),published=catalog(index).filter(c=>c.publishedAt<=today);
 const marker=/const previewStoryIds=new Set\(\[[\d,\s]+\]\);/g;if((index.match(marker)||[]).length!==1)throw Error('Preview manifest missing');
 const manifest='const previewStoryIds=new Set('+JSON.stringify(published.map(c=>c.id))+');';
 const revision=(process.env.CF_PAGES_COMMIT_SHA||require('node:crypto').createHash('sha256').update(index).digest('hex')).slice(0,12);
 // Keep the theme's single source of truth but remove a synchronous network dependency from home.
 const theme=io.readFileSync(path.join(root,'kafadengi-theme.js'),'utf8');
 const themeTag='<script src="./kafadengi-theme.js"></script>';
 if(index.split(themeTag).length!==2||/<\/script/i.test(theme))throw Error('Theme bootstrap cannot be inlined safely');
 const copy=io.readFileSync(path.join(root,'kafadengi-copy.js'),'utf8'),copyTag='<script src="./kafadengi-copy.js"></script>';
 if(index.split(copyTag).length!==2||/<\/script/i.test(copy))throw Error('Editorial copy cannot be inlined safely');
 const compass=io.readFileSync(path.join(root,'kafadengi-compass.js'),'utf8'),compassTag='<script src="./kafadengi-compass.js"></script>';
 if(index.split(compassTag).length!==2||/<\/script/i.test(compass))throw Error('Compass cannot be inlined safely');
 // Inline the existing shared CSS at its original cascade position for home only.
 // A slow edge revalidation of this tiny render-blocking stylesheet delayed DCL by 8.88s.
 // Retain one source file and the same public asset for secondary pages.
 const css=io.readFileSync(path.join(root,'kafadengi-ui.css'),'utf8');
 const cssTag='<link rel="stylesheet" href="./kafadengi-ui.css">';
 const homeCSS=css.replace(/url\(\.\/assets\/([A-Za-z0-9._-]+)\)/g,'url(/assets/$1)');
 if(index.split(cssTag).length!==2||/<\/style|@import\b|@charset\b/i.test(css)||[...homeCSS.matchAll(/url\s*\([^)]*\)/gi)].some(m=>!/^url\(\/assets\/[A-Za-z0-9._-]+\)$/.test(m[0])||!assets.includes(m[0].slice(5,-1))))throw Error('Shared stylesheet cannot be inlined safely');
 const home=index.replace(themeTag,()=>'<script id="kd-theme-bootstrap">\n'+theme+'\n</script>').replace(copyTag,()=>'<script id="kd-copy-bootstrap">\n'+copy+'\n</script>').replace(compassTag,()=>'<script id="kd-compass-bootstrap">\n'+compass+'\n</script>').replace(cssTag,()=>'<style id="kd-ui-bootstrap">\n'+homeCSS+'\n</style>');
 const texts=textFiles.map(rel=>{
  const content=rel==='index.html'?home.replace(marker,manifest).replace(/Beta · [^<]+(?=<\/small>)/,'Beta · '+today+' · '+revision):io.readFileSync(path.join(root,rel),'utf8');
  return {rel,content:rel.endsWith('.html')?rootPublicHTML(content):content};
 });
 texts.push({rel:'version.json',content:JSON.stringify({revision,date:today})});
 texts.push({rel:'_headers',content:'/*\n  Cache-Control: no-cache, must-revalidate\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n/assets/*\n  Cache-Control: public, max-age=86400\n'});
 const scenes=JSON.parse(index.match(/const editorialCards=(.*);/)[1]);
 for(const c of published){
  const stem=scenes[c.id]?.asset;
  if(stem&&(!/^[a-z0-9-]+$/.test(stem)||!assets.includes('assets/'+stem+'.webp')))throw Error('Unknown preview photo '+c.id);
 }
 for(const c of published)texts.push({rel:'ikilem/'+c.id+'/index.html',content:preparePreview(previewHTML(c,domain,scenes[c.id]),c.id)});
 texts.push({rel:'sitemap.xml',content:'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+[domain,domain+'gizlilik',domain+'iletisim',...published.map(c=>domain+'ikilem/'+c.id+'/')].map(url=>'  <url><loc>'+url+'</loc></url>').join('\n')+'\n</urlset>\n'});
 io.rmSync(out,{recursive:true,force:true});
 for(const {rel,content} of texts){const dest=path.join(out,rel);io.mkdirSync(path.dirname(dest),{recursive:true});io.writeFileSync(dest,content,'utf8');}
 for(const rel of assets){const dest=path.join(out,rel);io.mkdirSync(path.dirname(dest),{recursive:true});io.copyFileSync(path.join(root,rel),dest);}
 return texts.length+assets.length;
}
if(require.main===module)console.log('Cloudflare Pages: '+build(path.resolve(__dirname,'..'))+' public files prepared.');
module.exports={build,launchRedirect,preparePreview,catalog,previewHTML,rootPublicHTML};
