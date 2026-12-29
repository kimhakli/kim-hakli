const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {readStories,xText,plan,verifyIdentity,run,publicLink}=require('../scripts/buffer-social.cjs');
const {renderVideo,eligible}=require('../scripts/buffer-social-video.cjs');
const rows=readStories(fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'));
const now=Date.parse('2026-12-17T21:00:00Z');
const orgs=[{id:'test-org'}],channels=[{id:'x-test',name:'@kafadengiapp',service:'twitter',isDisconnected:false,isLocked:false,isQueuePaused:false},{id:'tt-test',name:'kafadengiapp',service:'tiktok',isDisconnected:false,isLocked:false,isQueuePaused:false}];
assert.throws(()=>verifyIdentity(orgs,[...channels,{id:'wrong',name:'sonhali',service:'instagram'}]),/Unexpected/);
assert.throws(()=>verifyIdentity([...orgs,{id:'other'}],channels),/Dedicated/);
const x=plan(rows,[],'x',now),tt=plan(rows,[],'tiktok',now);
assert.equal(x.length,7);assert.equal(tt.length,3);
assert.ok(x.every(p=>Date.parse(p.dueAt)>now&&Array.from(p.text.replace(/https:\/\/\S+/g,'x'.repeat(23))).length<=280));
assert.ok(tt.every(p=>eligible(p.c)&&[1,3,5].includes(new Date(p.dueAt).getUTCDay())));
assert.ok(x.every(p=>p.c.publishedAt<='2026-12-18'));
const old={...x[0].c,id:121,publishedAt:'2026-11-01'}, fresh={...x[0].c,id:90001,publishedAt:'2026-12-18',title:'Yeni ve doğrulanmış ikilem'}, future={...fresh,id:90002,publishedAt:'2026-12-19'};
assert.ok(xText({...fresh,a:'Beklerim.',b:'Giderim.'}).includes('A: Beklerim.\nB: Giderim.'));
const picked=plan([old,fresh,future],[],'x',now);
assert.equal(picked[0].c.id,fresh.id);
assert.ok(!picked.some(p=>p.c.id===future.id));
assert.ok(plan([old,fresh],[{status:'sent',text:xText(fresh)}],'x',now).every(p=>p.c.id!==fresh.id));
assert.notEqual(xText({...fresh,id:90000}).split('\n\n').at(-1).replace(/https:\/\/\S+/g,'').trim(),xText(fresh).split('\n\n').at(-1).replace(/https:\/\/\S+/g,'').trim());
const saved={status:'scheduled',id:'old',text:x[0].text.replace(publicLink(x[0].c.id),'https://kafadengi.app/#ikilem-'+x[0].c.id),dueAt:x[0].dueAt};
assert.ok(plan(rows,[saved],'x',now).every(p=>p.c.id!==x[0].c.id&&p.dueAt!==saved.dueAt));
assert.equal(plan(rows,Array.from({length:10},(_,i)=>({...saved,id:'old'+i})), 'x',now).length,0);
assert.ok(!plan([{...x[0].c,publishedAt:'2099-01-01'}],[],'x',now).length);
function fixture({denyUpload=false,wrong=false,brokenLive=false,hideStory=null}={}){
 const posts={'x-test':[],'tt-test':[]},calls=[];
 const fetcher=async(url,opts={})=>{
  calls.push({url,method:opts.method||'GET'});
  if(url==='https://kafadengi.app/sitemap.xml'){
   return new Response('<urlset>'+rows.filter(c=>c.id!==hideStory).map(c=>'<url><loc>'+publicLink(c.id)+'</loc></url>').join('')+'</urlset>');
  }
  if(url.startsWith('https://kafadengi.app/')){
   assert.ok(!opts.headers?.Authorization);
   const id=Number(url.match(/ikilem\/(\d+)/)[1]);
   return new Response('<link rel="canonical" href="'+publicLink(id)+'"><a data-kd-vote-link href="/#ikilem-'+id+'">vote</a>',{status:brokenLive?404:200});
  }
  if(url==='https://uploads.buffer.com/uploads'){
   assert.equal(opts.headers['Tus-Resumable'],'1.0.0');assert.equal(opts.headers['Upload-Length'],String(opts.body.length));
   assert.ok(opts.headers['Upload-Metadata'].includes('organizationId '));
   if(denyUpload)return new Response('',{status:403});
   return Response.json({status:'ready',type:'video',id:'asset-test'},{status:201});
  }
  assert.equal(url,'https://api.buffer.com');assert.equal(opts.headers.Authorization,'Bearer synthetic');
  const query=JSON.parse(opts.body).query;
  if(query.includes('account { organizations'))return Response.json({data:{account:{organizations:orgs}}});
  if(query.includes('channels(input:'))return Response.json({data:{channels:wrong?[...channels,{id:'bad',name:'unrelated',service:'instagram'}]:channels}});
  if(query.includes('posts(first:')){
   const id=query.match(/channelIds:\["([^"]+)"/)[1];
   return Response.json({data:{posts:{edges:posts[id].map(node=>({node})),pageInfo:{hasNextPage:false,endCursor:null}}}});
  }
  if(query.includes('createPost(')){
   const id=query.match(/channelId:"([^"]+)"/)[1],dueAt=query.match(/dueAt:"([^"]+)"/)[1];
   const text=JSON.parse(query.match(/text:("(?:[^"\\]|\\.)*")/)[1]);
   if(id==='tt-test')assert.ok(query.includes('asset-test')&&query.includes('isBrandOrganic:true'));
   const post={id:'post-'+id+'-'+posts[id].length,status:'scheduled',dueAt,text};posts[id].push(post);
   return Response.json({data:{createPost:{post}}});
  }
  throw Error('Unexpected fixture query');
 };
 return {fetcher,posts,calls};
}
(async()=>{
 let f=fixture();
 const preview=await run({rows,key:'synthetic',mode:'preview',now,fetcher:f.fetcher,makeVideo:()=>{throw Error('Preview rendered video');}});
 assert.equal(preview.reelsConnection,'not_connected');assert.deepEqual(preview.errors,[]);assert.equal(f.posts['x-test'].length,0);assert.equal(f.posts['tt-test'].length,0);assert.ok(!f.calls.some(x=>x.url.includes('uploads.buffer')));
 const scheduled=await run({rows,key:'synthetic',mode:'schedule',now,fetcher:f.fetcher,makeVideo:()=>Buffer.from('fake test only')});
 assert.deepEqual(scheduled.errors,[]);assert.equal(f.posts['x-test'].length,x.length);assert.equal(f.posts['tt-test'].length,tt.length);
 const again=await run({rows,key:'synthetic',mode:'schedule',now,fetcher:f.fetcher,makeVideo:()=>{throw Error('Duplicate upload');}});
 assert.deepEqual(again.errors,[]);assert.equal(again.channels.x.created.length+again.channels.tiktok.created.length,0);
 f=fixture({hideStory:x[0].c.id});const delayed=await run({rows,key:'synthetic',mode:'preview',now,fetcher:f.fetcher});assert.deepEqual(delayed.errors,[]);assert.ok(delayed.channels.x.planned.every(p=>p.story!==x[0].c.id));
 f=fixture({wrong:true});await assert.rejects(run({rows,key:'synthetic',mode:'schedule',now,fetcher:f.fetcher}),/Unexpected account/);assert.ok(!f.calls.some(x=>x.url!== 'https://api.buffer.com'));
 f=fixture({brokenLive:true});const broken=await run({rows,key:'synthetic',mode:'schedule',now,fetcher:f.fetcher});assert.equal(broken.errors.length,2);assert.equal(f.posts['x-test'].length,0);
 f=fixture({denyUpload:true});const partial=await run({rows,key:'synthetic',mode:'schedule',now,fetcher:f.fetcher,makeVideo:()=>Buffer.from('fake test only')});assert.equal(partial.errors[0].channel,'tiktok');assert.ok(partial.errors[0].message.includes('403'));assert.equal(f.posts['x-test'].length,x.length);assert.equal(f.posts['tt-test'].length,0);
 console.log('PASS identity, free queue ceiling, time zone, publication guard, preview, schedule/readback, deduplication, partial failure');
 if(process.env.CHECK_VIDEO==='1'){
  const video=renderVideo(tt[0].c);const output=process.env.VIDEO_SAMPLE||'/tmp/kd-social-sample.mp4';fs.writeFileSync(output,video);console.log('PASS actual 15s video rendered: '+video.length+' bytes, story '+tt[0].c.id);
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
for(const [service,picks] of [['x',x],['tiktok',tt]]){
 for(const pick of picks){
  const u=new URL(pick.text.match(/https:\/\/\S+/)[0]);
  assert.equal(u.origin+u.pathname,publicLink(pick.c.id));
  assert.equal(u.search,'?utm_source='+service+'&utm_medium=organic_social&utm_campaign=launch');
  assert.equal(require('../scripts/build-pages.cjs').launchRedirect(pick.c.id,u.search+'&token=discard'),'/'+u.search+'#ikilem-'+pick.c.id);
 }
}
