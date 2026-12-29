'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const {readStories,publicLink,todayTR}=require('./buffer-social.cjs');
const {wrap}=require('./buffer-social-video.cjs');
const q=JSON.stringify, SITE='https://kafadengi.app', ID='6b33da5dff36e1dda22bf6a4', ALL=['draft','needs_approval','scheduled','sending','sent','error'];
const root=path.join(__dirname,'..'),font='/usr/share/fonts/truetype/dejavu/DejaVuSans';
const dayPlus=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
const seenId=p=>Number(p.text?.match(/kafadengi\.app\/(?:ikilem\/|#ikilem-)(\d+)/)?.[1]);
function dateSlots(now){const today=todayTR(now),out=[];for(let i=1;i<=10;i++){const day=dayPlus(today,i),weekday=new Date(day+'T12:00:00Z').getUTCDay();if((weekday===1||weekday===4)&&day!=='2026-12-31')out.push({day,kind:weekday===1?'reel':'post',dueAt:day+'T16:00:00.000Z'});}return out.slice(0,2);}
function fits(c){try{return wrap(c.title,26).length<=5&&wrap(c.a,32).length<=5&&wrap(c.b,32).length<=5;}catch{return false;}}
function ff(args){const r=spawnSync('ffmpeg',['-v','error','-y',...args],{encoding:'utf8',timeout:120000});if(r.status!==0)throw Error('Media render failed: '+String(r.stderr).slice(0,300));}
function render(c,photo,kind,dir){
 if(!fits(c)||!fs.existsSync(photo))throw Error('Story or image not eligible');
 const reel=kind==='reel',w=1080,h=reel?1920:1350,top=reel?240:0,photoH=reel?650:530;
 const cards=[];
 for(let page=0;page<3;page++){
  const filters=['scale='+w+':'+photoH+':force_original_aspect_ratio=increase','crop='+w+':'+photoH,'setsar=1','pad='+w+':'+h+':0:'+top+':color=0x18233B'];
  const box=(x,y,ww,hh,color)=>filters.push('drawbox=x='+x+':y='+y+':w='+ww+':h='+hh+':color='+color+':t=fill');
  let n=0;
  const draw=(lines,x,y,size,color,bold=false)=>{let file=path.join(dir,'t'+page+'-'+n+++'.txt');fs.writeFileSync(file,lines.join('\n'));filters.push('drawtext=fontfile='+font+(bold?'-Bold':'')+'.ttf:textfile='+file+':expansion=none:fontsize='+size+':fontcolor='+color+':x='+x+':y='+y+':line_spacing=12');};
  const y=top+photoH;
  box(0,y,w,12,'0xE8FC9B');
  draw(['kafadengi.'],64,top+32,45,'white',true);
  box(0,top,390,94,'0x18233B'); // brand label, drawn again above dark backing
  draw(['kafadengi.'],64,top+22,45,'white',true);
  if(page===0){
   draw(['SEN NE YAPARDIN?'],64,y+44,29,'0xE8FC9B',true);
   draw(wrap(c.title,26),64,y+105,49,'white',true);
   draw([reel?'İki farklı yaklaşım var.':'İki yaklaşımı görmek için kaydır.'],64,h-(reel?345:105),31,'0xE8FC9B');
  }else{
   const option=page===1?c.a:c.b;
   draw([page===1?'A  /  Birinci yaklaşım':'B  /  İkinci yaklaşım'],64,y+44,32,'0xE8FC9B',true);
   draw(wrap(option,32),64,y+110,43,'white');
   draw([page===1?'Peki diğer seçenek?':'Kararını ver: kafadengi.app'],64,h-(reel?345:105),31,'0xE8FC9B',true);
  }
  const out=path.join(dir,'card-'+page+'.jpg');
  ff(['-i',photo,'-vf',filters.join(','),'-frames:v','1','-q:v','2','-threads','1',out]);cards.push(out);
 }
 if(!reel)return cards;
 const out=path.join(dir,'original-reel.mp4');
 ff([...cards.flatMap(c=>['-loop','1','-framerate','25','-t','5','-i',c]),'-f','lavfi','-i','anullsrc=r=44100:cl=stereo','-filter_complex','[0:v][1:v][2:v]concat=n=3:v=1:a=0,scale=720:1280,format=yuv420p[v]','-map','[v]','-map','3:a','-t','15','-c:v','libx264','-preset','veryfast','-crf','22','-c:a','aac','-b:a','48k','-movflags','+faststart','-threads','2',out]);return [out];
}
async function main(){
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),rows=readStories(html),scenes=JSON.parse(html.match(/const editorialCards=(.*);/)[1]);
 const key=process.env.BUFFER_API_KEY,now=Date.now();if(!key)throw Error('Missing Buffer secret');
 async function api(query){let r=await fetch('https://api.buffer.com',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({query}),redirect:'error',signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('Buffer HTTP '+r.status);let j=await r.json();if(j.errors?.length||!j.data)throw Error('Buffer GraphQL '+String(j.errors?.[0]?.message).slice(0,240));return j.data;}
 const orgs=(await api('query {account{organizations{id name}}}')).account.organizations;if(orgs.length!==1)throw Error('Organization ambiguous');const org=orgs[0].id;
 const channels=(await api('query {channels(input:{organizationId:'+q(org)+'}){id name service isDisconnected isLocked isQueuePaused}}')).channels;
 if(channels.length!==3||channels.some(c=>String(c.name).toLowerCase().replace(/^@/,'')!=='kafadengiapp'))throw Error('Unexpected channels');
 const ig=channels.filter(c=>c.service==='instagram'&&c.id===ID);if(ig.length!==1||!['isDisconnected','isLocked','isQueuePaused'].every(k=>ig[0][k]===false))throw Error('Instagram unavailable');
 async function posts(id){let all=[],cursor=null;for(let i=0;i<20;i++){const p=(await api('query{posts(first:100'+(cursor?',after:'+q(cursor):'')+',input:{organizationId:'+q(org)+',filter:{channelIds:['+q(id)+'],status:['+ALL.join(',')+']}}){edges{node{id text status dueAt}} pageInfo{hasNextPage endCursor}}}')).posts;all.push(...p.edges.map(x=>x.node));if(!p.pageInfo.hasNextPage)return all;if(!p.pageInfo.endCursor||cursor===p.pageInfo.endCursor)throw Error('Bad cursor');cursor=p.pageInfo.endCursor;}throw Error('Pagination cap');}
 const before=await Promise.all(channels.map(async c=>({c,posts:await posts(c.id)}))),existing=before.find(x=>x.c.id===ID).posts;
 if(existing.some(p=>p.status==='error'&&Date.parse(p.dueAt)>now-7*864e5))throw Error('Instagram recent error requires review');
 const active=existing.filter(p=>['scheduled','sending','needs_approval'].includes(p.status)),used=new Set(before.flatMap(x=>x.posts.map(seenId)).filter(Boolean));
 let response=await fetch(SITE+'/sitemap.xml',{redirect:'error',signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('Sitemap unavailable');
 const ids=new Set([...(await response.text()).matchAll(/<loc>https:\/\/kafadengi\.app\/ikilem\/(\d+)\/<\/loc>/g)].map(x=>Number(x[1])));
 const candidates=rows.filter(c=>c.sourceType==='Kafadengi · Özgün senaryo'&&!/yılbaşı/i.test(c.title)&&c.publishedAt<=todayTR(now)&&ids.has(c.id)&&!used.has(c.id)&&fits(c)&&/^story-\d+$/.test(scenes[c.id]?.asset||'')&&fs.existsSync(path.join(root,'assets',scenes[c.id].asset+'.webp'))).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)||b.id-a.id);
 const plan=[];for(const slot of dateSlots(now)){if(active.length+plan.length>=10||active.some(p=>p.dueAt&&todayTR(p.dueAt)===slot.day)||!candidates.length)continue;const c=candidates.shift();const r=await fetch(publicLink(c.id),{redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Public page unavailable');const h=await r.text();if(!h.includes('<link rel="canonical" href="'+publicLink(c.id)+'">')||!h.includes('data-kd-vote-link href="/#ikilem-'+c.id+'"'))throw Error('Public page verification failed');plan.push({...slot,c});}
 console.log('PLAN '+q(plan.map(p=>({id:p.c.id,format:p.kind,dueAt:p.dueAt,title:p.c.title}))));
 if(process.env.BUFFER_MODE==='preview')return;
 async function upload(file,kind){const bytes=fs.readFileSync(file);if(bytes.length<1000||bytes.length>10000000)throw Error('Asset size invalid');const meta='filename '+Buffer.from(path.basename(file)).toString('base64')+',organizationId '+Buffer.from(org).toString('base64');const r=await fetch('https://uploads.buffer.com/uploads',{method:'POST',headers:{Authorization:'Bearer '+key,'Tus-Resumable':'1.0.0','Content-Type':'application/offset+octet-stream','Upload-Length':String(bytes.length),'Upload-Metadata':meta},body:bytes,redirect:'error',signal:AbortSignal.timeout(90000)});if(r.status!==201)throw Error('Media upload HTTP '+r.status);let j=await r.json();if(j.status!=='ready'||j.type!==kind||!j.id)throw Error('Media not ready');return j.id;}
 const created=[];
 for(const p of plan){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kd-ig-'));try{
 const files=render(p.c,path.join(root,'assets',scenes[p.c.id].asset+'.webp'),p.kind,dir),assets=[];
 for(const f of files){const type=p.kind==='reel'?'video':'image';assets.push('{'+type+':{id:'+q(await upload(f,type))+'}}');}
 const caption=p.c.title+'\n\nA: '+p.c.a+'\n\nB: '+p.c.b+'\n\nSenin kararın ne? Diğer ikilemleri kafadengi.app üzerinden keşfet.\n'+publicLink(p.c.id)+'?utm_source=instagram&utm_medium=organic_social&utm_campaign=ikilemler&utm_content='+p.kind+'-'+p.c.id;
 const response=(await api('mutation{createPost(input:{text:'+q(caption)+',channelId:'+q(ID)+',schedulingType:automatic,mode:customScheduled,dueAt:'+q(p.dueAt)+',aiAssisted:true,assets:['+assets.join(',')+'],metadata:{instagram:{type:'+p.kind+',shouldShareToFeed:true}}}){... on PostActionSuccess{post{id status dueAt}} ... on MutationError{message}}}')).createPost;
 if(!response?.post?.id)throw Error('Post rejected: '+String(response?.message).slice(0,240));const item={...response.post,story:p.c.id,format:p.kind,assets:files.length};created.push(item);console.log('CREATED '+q(item));if(item.status!=='scheduled'||Date.parse(item.dueAt)!==Date.parse(p.dueAt))throw Error('Unexpected schedule response');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}}
 const after=await Promise.all(channels.map(async c=>({c,posts:await posts(c.id)})));
 for(const old of before)for(const p of old.posts)if(!after.find(x=>x.c.id===old.c.id).posts.some(x=>x.id===p.id&&x.text===p.text&&x.dueAt===p.dueAt))throw Error('Prior post changed or unavailable; review');
 for(const p of created)if(!after.find(x=>x.c.id===ID).posts.some(x=>x.id===p.id&&x.status==='scheduled'&&Date.parse(x.dueAt)===Date.parse(p.dueAt)))throw Error('Readback failed');
 console.log('VERIFIED '+q({created,priorPostsPreserved:before.map(x=>({service:x.c.service,count:x.posts.length})),instagramScheduled:after.find(x=>x.c.id===ID).posts.filter(x=>x.status==='scheduled').length}));
}
if(process.argv.includes('--test')){const assert=require('node:assert/strict');assert.deepEqual(dateSlots(Date.parse('2026-12-29T16:00:00Z')).map(x=>x.day),['2027-01-04','2027-01-07']);const c=readStories(fs.readFileSync(path.join(root,'index.html'),'utf8')).find(c=>c.id===74);assert(fits(c));const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kd-test-'));try{const photo=path.join(root,'assets','story-74.webp');assert.equal(render(c,photo,'post',dir).length,3);assert.equal(render(c,photo,'reel',dir).length,1);for(const f of ['card-0.jpg','original-reel.mp4'])assert(fs.statSync(path.join(dir,f)).size>1000);console.log('PASS: original carousel + Reel actual render, slots');}finally{fs.rmSync(dir,{recursive:true,force:true});}}else main().catch(e=>{console.error(e.message);process.exitCode=1;});
