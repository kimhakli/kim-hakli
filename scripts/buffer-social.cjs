'use strict';
const fs=require('node:fs'),path=require('node:path');

const {eligible,renderVideo}=require('./buffer-social-video.cjs');
const q=JSON.stringify;
const SITE='https://kafadengi.app';
const HANDLE='kafadengiapp';
const ACTIVE=new Set(['scheduled','sending','needs_approval']);
const ALL=['draft','needs_approval','scheduled','sending','sent','error'];
const PRIORITY=[121,84,79,81,69,74,61,71,88,90,83,57,89,62,75,96,70,87,55,58,59,63,65,77,78,85,86,91,92,93,94,95,56,60,64,66,67,68,72,73,76,80,82];
const todayTR=(at)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));
const dayPlus=(day,n)=>{const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const publicLink=id=>SITE+'/ikilem/'+id+'/';
function readStories(html){
 const start=html.indexOf('const cases=['),end=html.indexOf('\n];',start);
 if(start<0||end<0)throw Error('Catalog missing');
 const rows=JSON.parse(html.slice(start+12,end+2)),ids=new Set();
 for(const c of rows){
  if(!Number.isSafeInteger(c.id)||c.id<1||ids.has(c.id)||!/^\d{4}-\d{2}-\d{2}$/.test(c.publishedAt)||!['title','a','b','story'].every(k=>typeof c[k]==='string'&&c[k].trim()))throw Error('Invalid catalog');
  ids.add(c.id);
 }
 return rows;
}
// Short, story-specific openers. Never include a user's vote in campaign copy.
const openers={
 121:'“Kahve yerine beraber markete gidelim mi?”\n\nİlk buluşma için iyi fikir mi, romantizmin sonu mu? 🛒',
 84:'“Sen bekârsın, yılbaşı vardiyasını sen alsan?”\n\nSıra kimdeyse o mu kalmalı, bu kez çocuklu olanlara mı öncelik verilmeli?',
 79:'En yakın arkadaşın sana bir kazak almış. Tam da hiç giymeyeceğin türden. Değişim fişi cebinde.\n\nÖnce ona söyler misin?',
 81:'Sabah evden çıktınız. Akşama kadar tek mesaj yok.\n\n“İşi vardır” mı dersin, “Bir nasılsın yazmak bu kadar mı zor” mu?',
 69:'Otobüste birinin bütün aile meselelerini öğrendin. Hâlâ hoparlörde.\n\nUyarır mısın, birkaç durak daha bekler misin?',
 74:'Üçü de yakın arkadaşın. Buluştuklarını Instagram’dan öğrendin.\n\nÇağırsalar gitmeyecektin belki. Yine de alınır mısın?',
 61:'Dört konser biletini sen aldın. Biri son anda vazgeçti. Bilet de satılmadı.\n\nO bir biletin parasını kim öder?'
};
const campaignLink=(c,source)=>publicLink(c.id)+'?utm_source='+source+'&utm_medium=organic_social&utm_campaign=launch';
function xText(c){
 const prompts=['Oyunu ver, sonucu gör.','Sen ne düşünürsün?','İkilemin tamamı:'];
 const tail='\n\n'+prompts[c.id%prompts.length]+' '+campaignLink(c,'x');
 const length=text=>Array.from(text.replace(/https?:\/\/\S+/g,'x'.repeat(23))).length;
 const hook=openers[c.id]||c.title;
 // Include both editorial choices if they fit; never truncate a choice or add a fabricated outcome.
 const withChoices=hook+'\n\nA: '+c.a+'\nB: '+c.b+tail;
 const text=!openers[c.id]&&length(withChoices)<=270?withChoices:hook+tail;
 if(length(text)>270)throw Error('X text too long');
 return text;
}
function tiktokText(c){return (openers[c.id]||c.title)+'\n\nArkadaşına sormadan önce tahmin et. A mı der, B mi? 👀\n10 ikilemde kaçta kaç? kafadengi.app → Arkadaş #Kafadengi #İkilem\n'+campaignLink(c,'tiktok');}
const normalized=t=>String(t||'').replace(/https?:\/\/\S+/g,'').replace(/\s+/g,' ').trim();
function hasStory(posts,c,text){
 return posts.some(p=>{
  const ids=[...String(p.text||'').matchAll(/kafadengi\.app\/(?:ikilem\/|#ikilem-)(\d+)(?!\d)/gi)].map(m=>Number(m[1]));
  return ids.includes(c.id)||normalized(p.text)===normalized(text);
 });
}
function plan(rows,posts,service,now=Date.now()){
 if(!['x','tiktok'].includes(service))throw Error('Wrong service');
 const date=todayTR(now),recent=dayPlus(date,-6),rank=id=>PRIORITY.includes(id)?PRIORITY.indexOf(id):999;
 // A recent, already-published editorial dilemma takes precedence over the evergreen list.
 const fresh=c=>c.publishedAt>=recent?0:1;
 // Only editorial scenarios, not user submissions or unverified allegations.
 const pool=rows.filter(c=>c.publishedAt<=date&&['Kafadengi · Özgün senaryo','Gündem kaynağı · Örnek olay'].includes(c.sourceType))
 .filter(c=>service!=='tiktok'||eligible(c))
 .sort((a,b)=>fresh(a)-fresh(b)||(fresh(a)===0?b.publishedAt.localeCompare(a.publishedAt):rank(a.id)-rank(b.id))||b.publishedAt.localeCompare(a.publishedAt)||b.id-a.id);
 const capacity=Math.max(0,10-posts.filter(p=>ACTIVE.has(p.status)).length),planned=[];
 const available=pool.map(c=>({c,text:service==='x'?xText(c):tiktokText(c)})).filter(e=>!hasStory(posts,e.c,e.text));
 for(let n=0;n<7&&planned.length<capacity;n++){
  const day=dayPlus(date,n),weekday=new Date(day+'T12:00:00Z').getUTCDay();
  if(service==='tiktok'&&![1,3,5].includes(weekday))continue;
  const dueAt=new Date(day+'T'+(service==='x'?'19:30':'20:00')+':00+03:00').toISOString();
  if(Date.parse(dueAt)<now+3600000||posts.some(p=>p.dueAt&&todayTR(p.dueAt)===day))continue;
  const item=available.shift();if(!item)break;
  planned.push({...item,dueAt});
 }
 return planned;
}
function verifyIdentity(orgs,channels){
 if(!Array.isArray(orgs)||orgs.length!==1||!orgs[0]?.id)throw Error('Dedicated Buffer organization required');
 if(!Array.isArray(channels)||!channels.every(c=>String(c.name).toLowerCase().replace(/^@/,'')===HANDLE))throw Error('Unexpected account; no writes');
 const selected={};
 for(const type of ['x','tiktok']){
  const found=channels.filter(c=>(type==='x'?['twitter','x'].includes(String(c.service).toLowerCase()):String(c.service).toLowerCase()==='tiktok'));
  if(found.length!==1||!found[0].id)throw Error('Kafadengi '+type+' channel not unique');
  selected[type]=found[0];
 }
 return selected;
}
async function run({rows,key,mode='preview',fetcher=fetch,now=Date.now(),makeVideo=renderVideo,report=()=>{}}){
 if(!['preview','schedule'].includes(mode))throw Error('Invalid mode');
 if(!key||!key.trim())throw Error('Missing BUFFER_API_KEY');
 async function api(query,kind){
  const r=await fetcher('https://api.buffer.com',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({query}),redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error(kind+' HTTP '+r.status);
  const j=await r.json();
  if(j.errors?.length||!j.data)throw Error(kind+' GraphQL error: '+(j.errors||[]).map(e=>String(e.message||'').slice(0,180)).join('; '));
  return j.data;
 }
 const orgs=(await api('query { account { organizations { id name } } }','Organization read')).account.organizations;
 if(!Array.isArray(orgs)||orgs.length!==1||!orgs[0].id)throw Error('Dedicated Buffer organization required');
 const org=orgs[0].id;
 const channels=(await api('query { channels(input:{organizationId:'+q(org)+'}) {id name service isDisconnected isLocked isQueuePaused} }','Channel read')).channels;
 const selected=verifyIdentity(orgs,channels);
 async function getPosts(channel){
  const posts=[];let after=null,more=true;
  for(let page=0;more&&page<20;page++){
   const data=(await api('query { posts(first:100'+(after?',after:'+q(after):'')+',input:{organizationId:'+q(org)+',filter:{channelIds:['+q(channel)+'],status:['+ALL.join(',')+']}}){edges{node{id text status dueAt}} pageInfo{hasNextPage endCursor}} }','Post read')).posts;
   if(!Array.isArray(data.edges)||typeof data.pageInfo?.hasNextPage!=='boolean')throw Error('Invalid posts response');
   posts.push(...data.edges.map(e=>e.node));more=data.pageInfo.hasNextPage;
   if(more&&(!data.pageInfo.endCursor||data.pageInfo.endCursor===after))throw Error('Invalid page cursor');
   after=data.pageInfo.endCursor;
  }
  if(more)throw Error('Posts pagination limit; no writes');
  return posts;
 }
 async function verifyLive(c){
  const url=publicLink(c.id),r=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('Public story '+c.id+' HTTP '+r.status);
  const html=await r.text();
  if(!html.includes('<link rel="canonical" href="'+url+'">')||!html.includes('data-kd-vote-link href="/#ikilem-'+c.id+'"'))throw Error('Public story '+c.id+' not verified');
 }
 async function upload(c){
  const bytes=makeVideo(c);
  const meta='filename '+Buffer.from('kafadengi-'+c.id+'.mp4').toString('base64')+',organizationId '+Buffer.from(org).toString('base64');
  const r=await fetcher('https://uploads.buffer.com/uploads',{method:'POST',headers:{Authorization:'Bearer '+key,'Tus-Resumable':'1.0.0','Content-Type':'application/offset+octet-stream','Upload-Length':String(bytes.length),'Upload-Metadata':meta},body:bytes,redirect:'error',signal:AbortSignal.timeout(90000)});
  if(r.status!==201)throw Error('TikTok asset upload HTTP '+r.status+' (check assets:write scope if 403)');
  const j=await r.json();
  if(j.status!=='ready'||j.type!=='video'||!j.id)throw Error('Video asset not ready');
  return j.id;
 }
 // Build publication may lag the Istanbul midnight boundary. Only links listed in the
 // currently deployed sitemap are eligible; still verify each page before any mutation.
 const mapResponse=await fetcher(SITE+'/sitemap.xml',{redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!mapResponse.ok)throw Error('Live sitemap HTTP '+mapResponse.status);
 const xml=await mapResponse.text(),publicIds=new Set([...xml.matchAll(/<loc>https:\/\/kafadengi\.app\/ikilem\/(\d+)\/<\/loc>/g)].map(m=>Number(m[1])));
 if(!publicIds.size)throw Error('Live sitemap missing public dilemmas');
 const liveRows=rows.filter(c=>publicIds.has(c.id));
 const instagram=channels.filter(c=>c.service==='instagram');
 const reelsConnection=!instagram.length?'not_connected':instagram.length!==1?'ambiguous':
   ['isDisconnected','isLocked','isQueuePaused'].every(k=>instagram[0][k]===false)?'connected':'unavailable';
 const result={mode,reelsConnection,channels:{},errors:[]};
 for(const service of ['x','tiktok']){
  const channel=selected[service],item=result.channels[service]={planned:[],verified:[],created:[]};
  try{
   if(channel.isDisconnected!==false||channel.isLocked!==false||channel.isQueuePaused!==false)throw Error('Channel disconnected, locked, paused, or state unknown');
   const posts=await getPosts(channel.id);item.existing=posts.length;
   // Public campaign receipts only. Do not log other items, account details or captions.
   item.calendar=posts.filter(p=>p.dueAt&&Date.parse(p.dueAt)>=now-7*86400000)
     .map(p=>({day:todayTR(p.dueAt),status:p.status,story:Number(p.text?.match(/kafadengi\.app\/(?:ikilem\/|#ikilem-)(\d+)/)?.[1])})).filter(p=>p.story);
   const existingErrors=posts.filter(p=>p.status==='error'&&p.dueAt&&Date.parse(p.dueAt)>now-7*86400000);
   item.recentErrors=existingErrors.map(p=>p.id);
   const planned=plan(liveRows,posts,service,now);item.planned=planned.map(p=>({story:p.c.id,dueAt:p.dueAt,text:p.text}));
   for(const p of planned){await verifyLive(p.c);item.verified.push(p.c.id);}
   if(mode==='preview')continue;
   for(const p of planned){
    // Do not retry ambiguous mutations; next run reconciles with Buffer first.
    const media=service==='tiktok'?',assets:[{video:{id:'+q(await upload(p.c))+',metadata:{thumbnailOffset:4000}}}],metadata:{tiktok:{isBrandOrganic:true,isAiGenerated:true}}':',assets:[]';
    const input='text:'+q(p.text)+',channelId:'+q(channel.id)+',schedulingType:automatic,mode:customScheduled,dueAt:'+q(p.dueAt)+',aiAssisted:true'+media;
    const response=(await api('mutation {createPost(input:{'+input+'}){... on PostActionSuccess{post{id status dueAt}} ... on MutationError{message}}}','Create '+service+' post')).createPost;
    if(!response?.post?.id)throw Error('Post rejected: '+String(response?.message||'unknown').slice(0,240));
    item.created.push({story:p.c.id,id:response.post.id,status:response.post.status,dueAt:response.post.dueAt});report({channel:service,...item.created.at(-1)});
    if(response.post.status!=='scheduled'||Date.parse(response.post.dueAt)!==Date.parse(p.dueAt))throw Error('Unexpected post status or due time; inspect Buffer');
   }
   // Read back the exact IDs; successful mutation alone is not proof of queue membership.
   if(item.created.length){
    const after=await getPosts(channel.id);
    for(const p of item.created)if(!after.some(r=>r.id===p.id&&r.status==='scheduled'&&Date.parse(r.dueAt)===Date.parse(p.dueAt)))throw Error('Scheduled post not confirmed by readback: '+p.id);
   }
   if(existingErrors.length)throw Error('Recent failed posts need review (not retried automatically)');
  }catch(e){result.errors.push({channel:service,message:String(e.message).slice(0,400)});}
 }
 return result;
}
if(require.main===module){
 const rows=readStories(fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'));
 run({rows,key:process.env.BUFFER_API_KEY,mode:process.env.BUFFER_MODE||'preview',report:entry=>console.log('CREATED '+JSON.stringify(entry))})
 .then(r=>{console.log('RECEIPT '+JSON.stringify(r));if(r.errors.length)process.exitCode=1;}).catch(e=>{console.error(e.message);process.exitCode=1;});
}
module.exports={readStories,xText,tiktokText,plan,verifyIdentity,run,todayTR,publicLink};
