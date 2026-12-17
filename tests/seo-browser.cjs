// Run after building, in an installed Chromium browser. All data stays local and
// the app's Supabase client is replaced by the existing isolated test fixture.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {startStaticHost}=require('./seo-static-host.cjs');
const {mock}=require('./browser-fixture.cjs');
const {catalog}=require('../scripts/build-pages.cjs');
(async()=>{
 const dist=path.resolve('dist'),date=JSON.parse(fs.readFileSync(path.join(dist,'version.json'),'utf8')).date;
 const id=catalog(fs.readFileSync('index.html','utf8')).find(c=>c.publishedAt<=date).id;
 const host=await startStaticHost(dist);
 let browser;
 try{
  browser=await chromium.launch(process.env.KD_CHROMIUM_PATH?{executablePath:process.env.KD_CHROMIUM_PATH}:{});
  for(const width of [320,390]){
   const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
   try{
    await context.route('**/*',r=>{
     const u=new URL(r.request().url());
     if(u.origin===host.origin)return r.continue();
     if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.startsWith('/npm/@supabase/supabase-js@'))return r.fulfill({contentType:'application/javascript',body:mock});
     return r.abort();
    });
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const landed=await page.goto(host.origin+'/ikilem/'+id+'/?utm_source=whatsapp&token=synthetic&email=private%40example.invalid#private');
    assert.equal(landed.status(),200);
    await page.getByRole('heading',{level:1}).waitFor();
    assert.equal(page.url(),host.origin+'/ikilem/'+id+'/?utm_source=whatsapp');
    const cta=page.getByRole('link',{name:'İkilemi cevapla →'});
    assert.equal(await cta.getAttribute('href'),'/?utm_source=whatsapp#ikilem-'+id);
    for(const scheme of ['light','dark']){
     await page.emulateMedia({colorScheme:scheme});
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
     assert.ok(await cta.isVisible());
    }
    await cta.click();
    await page.waitForFunction(id=>typeof ownVotesReady!=='undefined'&&ownVotesReady&&period==='shared'&&sharedStoryId===id,id);
    assert.equal(new URL(page.url()).hash,'#ikilem-'+id);
    assert.equal(new URL(page.url()).search,'?utm_source=whatsapp');
    assert.equal(await page.evaluate(()=>testVotes.length),0,'Opening the CTA must not cast a vote');
    const missing=await page.goto(host.origin+'/37/ikilem/63/ikilem/65/');
    assert.equal(missing.status(),404);
    await page.getByRole('heading',{name:'Sayfa bulunamadı.'}).waitFor();
    await page.getByRole('link',{name:'Ana sayfaya dön'}).click();
    await page.waitForFunction(()=>typeof ownVotesReady!=='undefined'&&ownVotesReady);
    await page.goto(host.origin+'/grup.html');
    await page.locator('#start').waitFor({state:'visible'});
    assert.equal(new URL(page.url()).pathname,'/grup');
    assert.equal(await page.locator('meta[name=robots]').getAttribute('content'),'noindex');
    assert.deepEqual(errors,[]);
    console.log('PASS Chromium',width,'indexable landing, sanitized CTA, deep link, 404 recovery, group noindex');
   }finally{await context.close();}
  }
  const noJS=await browser.newContext({javaScriptEnabled:false});
  try{
   await noJS.route('**/*',r=>r.request().url().startsWith(host.origin+'/')?r.continue():r.abort());
   const page=await noJS.newPage();
   await page.goto(host.origin+'/ikilem/'+id+'/');
   assert.ok(await page.getByRole('heading',{level:1}).isVisible());
   assert.equal(await page.getByRole('link',{name:'İkilemi cevapla →'}).getAttribute('href'),'/#ikilem-'+id);
   console.log('PASS no-JavaScript static story and plain vote link');
  }finally{await noJS.close();}
 }finally{if(browser)await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
