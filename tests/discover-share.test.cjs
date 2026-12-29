// Offline archive search and neutral share regression. No live writes.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const h=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
function section(a,b){const i=h.indexOf(a),j=h.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return h.slice(i,j);}
const search=new Function(section('function archiveSearchText(','function voteSaveErrorMessage(')+'\nreturn archiveStoryMatches;')();
const c={id:112,title:'İş yeri',story:'Bir arkadaş öğle yemeği için ödeme yaptı.',a:'Teşekkür et',b:'Ücretini öde',cat:'arkadaşlık',tag:'para'};
for(const [q,expected] of [['',true],['IS YERI',true],['arkadas odeme',true],['İŞ ÜCRETİNİ',true],['#112',true],['#12',false],['#112 para',true],['#112 olmayan',false],['<script>',false],['deniz',false],['öğle',true]])assert.equal(search(c,q),expected,q);
assert.equal(search(c,'Editoryal başlık',{heading:'Editoryal başlık'}),true);
assert.ok(h.includes("period!=='all'||archiveStoryMatches(c,archiveQuery,editorialCards[c.id])"));
assert.ok(h.includes("const available=rows.filter(c=>date(c)&&date(c)<=today)"));
const source=section('function dilemmaShareURL(','function dilemmaSocialPanel(')+section('async function share(c,choice=null)','let toastTimer;');
function fixture(mode){
 const calls=[],toasts=[],usage=[],copied=[];const nav={};
 if(['native','cancel','denied'].includes(mode))nav.share=async p=>{calls.push(p);if(mode==='cancel')throw {name:'AbortError'};if(mode==='denied')throw Error('denied');};
 if(mode==='clipboard')nav.clipboard={writeText:async t=>copied.push(t)};
 if(mode==='failed')nav.clipboard={writeText:async()=>{throw Error('denied');}};
 let el,removed=false;
 const doc={body:{append:x=>{el=x}},createElement:()=>({style:{},select(){},remove(){removed=true;}}),execCommand:()=>{copied.push(el.value);return mode==='legacy';}};
 const api=new Function('navigator','document','location','previewStoryIds','kdDisplayStory','shareChoiceLabel','showToast','recordUsage',source+'\nreturn {share};')(nav,doc,{origin:'https://kafadengi.app',pathname:'/',hash:'#uyum=PRIVATE',search:'?token=PRIVATE'},new Set([112]),x=>x,v=>v===null?null:'PRIVATE ANSWER',x=>toasts.push(x),x=>usage.push(x));
 return {api,calls,toasts,usage,copied,removed:()=>removed};
}
(async()=>{
 for(const mode of ['native','clipboard','legacy','cancel','denied','failed','unsupported']){
  const f=fixture(mode);await f.api.share(c,null);
  const ok=['native','clipboard','legacy'].includes(mode);
  assert.equal(f.usage.length,ok?1:0,mode);
  assert.ok(!JSON.stringify([...f.calls,...f.copied]).includes('PRIVATE'),mode);
  if(mode==='native')assert.equal(f.calls[0].url,'https://kafadengi.app/ikilem/112/');
  if(['clipboard','legacy'].includes(mode))assert.ok(f.copied[0].endsWith('https://kafadengi.app/ikilem/112/'));
  if(['legacy','unsupported'].includes(mode))assert.ok(f.removed());
  if(mode==='cancel')assert.equal(f.toasts.length,0);
  if(['denied','failed','unsupported'].includes(mode))assert.equal(f.toasts.length,1);
 }
 assert.ok(h.includes("el.querySelector('[data-friend-share]').addEventListener('click',()=>share(c,null));"));
 console.log('PASS archive Turkish folding, multiword/ID and no match; native/clipboard/cancel/failed share without private data');
})().catch(e=>{console.error(e);process.exitCode=1;});
