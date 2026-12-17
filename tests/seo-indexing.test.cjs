// Actual build + HTTP requests against the local static-host model.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {build,catalog}=require('../scripts/build-pages.cjs');
const {startStaticHost}=require('./seo-static-host.cjs');
const domain='https://kafadengi.app/';
const root=path.resolve(__dirname,'..'),dist=path.join(root,'dist');
const read=file=>fs.readFileSync(path.join(dist,file),'utf8');
(async()=>{
 build(root);
 const date=JSON.parse(read('version.json')).date;
 const stories=catalog(fs.readFileSync(path.join(root,'index.html'),'utf8'));
 const published=stories.filter(c=>c.publishedAt<=date),future=stories.filter(c=>c.publishedAt>date);
 const urls=[...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
 assert.deepEqual(urls,[domain,domain+'gizlilik',domain+'iletisim',...published.map(c=>domain+'ikilem/'+c.id+'/')]);
 assert.equal(new Set(urls).size,urls.length);
 assert.ok(read('robots.txt').includes('Sitemap: '+domain+'sitemap.xml'));
 const host=await startStaticHost(dist);
 try{
  for(const url of urls){
   const pathname=new URL(url).pathname;
   const response=await fetch(host.origin+pathname,{redirect:'manual'});
   assert.equal(response.status,200,pathname);
   const html=await response.text();
   assert.deepEqual([...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(m=>m[1]),[url],pathname);
   assert.doesNotMatch(html,/<meta[^>]*name="robots"[^>]*noindex/i,pathname);
   if(pathname.startsWith('/ikilem/')){
    assert.match(html,/<h1>.+<\/h1>/);
    assert.match(html,/class="choice"/);
    assert.match(html,/data-kd-vote-link href="\/#ikilem-\d+"/);
    assert.doesNotMatch(html,/location\.(?:assign|replace)\(|http-equiv="refresh"/i);
   }
  }
  console.log('PASS',urls.length,'unique canonical sitemap URLs return 200 in local host model');
  const bad=['/37/ikilem/63/ikilem/65/','/%3E/ikilem/66/grup.html','/ikilem/1/ikilem/2/','/ikilem/999999/','/not-a-page','/admin.html','/docs/auth-emails/confirmation.html','/assets/missing.webp',...future.map(c=>'/ikilem/'+c.id+'/')];
  for(const p of bad){
   const response=await fetch(host.origin+p,{redirect:'manual'});
   assert.equal(response.status,404,p);
   const html=await response.text();
   assert.match(html,/Sayfa bulunamadı/);
   assert.match(html,/<meta name="robots" content="noindex">/);
   assert.doesNotMatch(html,/const cases=|href="\.\//);
   assert.match(html,/href="\/"/);
  }
  console.log('PASS',bad.length,'malformed, private, missing and future paths return 404 in local host model');
  for(const [from,to] of [['/index.html','/'],['/gizlilik.html','/gizlilik'],['/iletisim.html','/iletisim'],['/grup.html','/grup'],['/ikilem/'+published[0].id+'/index.html','/ikilem/'+published[0].id+'/']]){
   const response=await fetch(host.origin+from+'?utm_source=whatsapp',{redirect:'manual'});
   assert.equal(response.status,301,from);
   assert.equal(response.headers.get('location'),to+'?utm_source=whatsapp',from);
  }
  const group=await fetch(host.origin+'/grup');
  assert.equal(group.status,200);
  assert.match(await group.text(),/<meta name="robots" content="noindex">/);
  assert.match(read('grup.html'),/<meta name="referrer" content="no-referrer">/);
  for(const page of ['index.html','grup.html','gizlilik.html','iletisim.html','404.html']){
   const html=read(page);
   assert.doesNotMatch(html,/\b(?:href|src)="\.\//,page);
  }
  assert.ok(!urls.some(u=>/\/grup|\/404|\/admin/.test(u)));
  assert.match(read('_headers'),/Referrer-Policy: no-referrer/);
  console.log('PASS old aliases, normalized public links, group noindex, private files and privacy headers');
 }finally{await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
