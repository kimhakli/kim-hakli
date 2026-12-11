import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

function assert(ok,msg){if(!ok)throw new Error(msg);}
function escapeHTML(value){return String(value).replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));}
function storyCatalog(html){
 const from=html.indexOf("const cases=["),to=html.indexOf("const labels=",from);
 assert(from>=0&&to>from,"Soru kataloğu bulunamadı.");
 const source=html.slice(from+"const cases=".length,to).trim();assert(source.endsWith(";"),"Katalog bitişi eksik.");
 return JSON.parse(source.slice(0,-1));
}
function validDate(value){return /^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+"T00:00:00Z"))&&new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value;}
function validateCatalog(rows){
 assert(Array.isArray(rows)&&rows.length>0,"Katalog boş.");
 const ids=new Set(),titles=new Set();
 for(const c of rows){assert(Number.isInteger(c.id)&&c.id>0&&!ids.has(c.id),"Tekrarlanan/geçersiz ID: "+c.id);ids.add(c.id);
 assert(validDate(c.publishedAt),"Geçersiz tarih: "+c.id);
 for(const key of ["title","story","a","b","cat","tag","sourceLabel"]){assert(typeof c[key]==="string"&&c[key].trim(),"Eksik alan: "+c.id+" / "+key);}
 assert(c.title.length<=160&&c.story.length<=1800&&c.a.length<=350&&c.b.length<=350,"Uzun metin: "+c.id);
 assert(!titles.has(c.title.trim().toLocaleLowerCase("tr-TR")),"Tekrarlanan başlık: "+c.id);titles.add(c.title.trim().toLocaleLowerCase("tr-TR"));
 assert(c.a!==c.b,"A/B aynı: "+c.id);
 assert(!c.sourceUrl||/^https?:\/\/[^\s]+$/i.test(c.sourceUrl),"Geçersiz kaynak bağlantısı: "+c.id);
 assert(typeof c.region==="string"&&c.region.trim(),"Bölge kodu eksik: "+c.id);
 }
 return rows;
}
function previewPage(c,base){
 const url=base+"ikilem/"+c.id+"/",title=escapeHTML(c.title),desc=escapeHTML(c.story+" Sen hangi taraftasın?"),cover=base+"assets/social-cover.png";
 return '<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+title+' | Kafadengi</title><meta name="description" content="'+desc+'"><link rel="canonical" href="'+url+'"><meta property="og:type" content="article"><meta property="og:locale" content="tr_TR"><meta property="og:site_name" content="Kafadengi"><link rel="icon" type="image/svg+xml" href="../../assets/favicon.svg"><meta property="og:title" content="'+title+'"><meta property="og:description" content="'+desc+'"><meta property="og:url" content="'+url+'"><meta property="og:image" content="'+cover+'"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="'+title+'"><meta name="twitter:description" content="'+desc+'"><meta name="twitter:image" content="'+cover+'"><style>body{margin:0;background:#f4edf7;color:#302039;font:18px/1.55 system-ui}main{max-width:640px;margin:5vh auto;padding:24px}h1{line-height:1.15;font-size:clamp(28px,6vw,42px)}.brand{font-weight:900;font-size:30px}a{display:inline-block;background:#302039;color:white;padding:14px 22px;border-radius:12px;font-weight:700;text-decoration:none}p.choice{background:white;padding:16px;border-radius:12px}</style></head><body><main><p class="brand">kafadengi.</p><h1>'+title+'</h1><p>'+escapeHTML(c.story)+'</p><p class="choice"><strong>A</strong> · '+escapeHTML(c.a)+'</p><p class="choice"><strong>B</strong> · '+escapeHTML(c.b)+'</p><a href="../../#ikilem-'+c.id+'">İkilemi cevapla →</a></main><script>location.replace(\'../../#ikilem-'+c.id+'\');</script></body></html>';
}
function updateMainMetadata(html,base){
 const tags=[['property','og:url',base],['property','og:image',base+'assets/social-cover.png'],['name','twitter:image',base+'assets/social-cover.png']];
 let result=html;
 for(const [attribute,name,url] of tags){const prefix='<meta '+attribute+'="'+name+'" content="';const start=result.indexOf(prefix);assert(start>=0&&result.indexOf(prefix,start+prefix.length)<0,'Eksik/tekrar meta: '+name);const from=start+prefix.length,to=result.indexOf('"',from);assert(to>=from,'Geçersiz meta: '+name);result=result.slice(0,from)+escapeHTML(url)+result.slice(to);}
 const canonical='<link rel="canonical" href="';const i=result.indexOf(canonical);assert(i>=0&&result.indexOf(canonical,i+canonical.length)<0,'Canonical eksik/tekrar');const from=i+canonical.length,to=result.indexOf('"',from);assert(to>=from,'Geçersiz canonical');return result.slice(0,from)+escapeHTML(base)+result.slice(to);
}

function previewPlan(html,today,base){
 assert(validDate(today),"Geçersiz yayın tarihi.");assert(/^https:\/\/[^\s<>"']+\/$/.test(base),"HTTPS ve sonu / olan site adresi gerekli.");
 const rows=validateCatalog(storyCatalog(html));
 const published=rows.filter(c=>c.publishedAt<=today);
 const marker=/const previewStoryIds=new Set\(\[[^\]]*\]\);/g;
 assert((html.match(marker)||[]).length===1,"Önizleme ID işaretçisi bulunamadı.");
 const updated=updateMainMetadata(html.replace(marker,"const previewStoryIds=new Set("+JSON.stringify(published.map(c=>c.id))+");"),base);
 const pages=published.map(c=>({path:"ikilem/"+c.id+"/index.html",content:previewPage(c,base)}));
 return {rows,published,pages,updated};
}

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2);assert(args.length===1&&['--check','--write'].includes(args[0]),'Kullanım: node scripts/release-content.mjs --check veya --write');
const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const day=Object.fromEntries(parts.map(p=>[p.type,p.value]));const today=day.year+'-'+day.month+'-'+day.day;
const base=process.env.KAFADENGI_SITE_URL||'https://kimhakli.github.io/kim-hakli/';
const indexPath=path.join(root,'index.html'),html=fs.readFileSync(indexPath,'utf8');const plan=previewPlan(html,today,base);
for(const filename of ['index.html','admin.html']){const content=filename==='index.html'?plan.updated:fs.readFileSync(path.join(root,filename),'utf8');for(const m of content.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)){if(m[1].trim())new vm.Script(m[1],{filename});}}
assert(fs.existsSync(path.join(root,'assets/social-cover.png')),'Sosyal kapak eksik.');
assert(fs.existsSync(path.join(root,'assets/favicon.svg')),'Marka simgesi eksik.');
const files=[{path:'index.html',content:plan.updated},...plan.pages];let stale=[];
for(const file of files){const target=path.join(root,file.path);const current=fs.existsSync(target)?fs.readFileSync(target,'utf8'):null;if(current===file.content)continue;if(args[0]==='--write'){fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,file.content,'utf8');}else stale.push(file.path);}
console.log(JSON.stringify({today,total:plan.rows.length,published:plan.published.length,planned:plan.rows.length-plan.published.length,stale:stale.length},null,2));
if(stale.length){console.error('Güncellenecek sayfalar: '+stale.join(', '));process.exitCode=1;}
