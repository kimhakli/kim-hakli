// Manual guarded first-week X queue. No cron.
const items=require('../docs/social-x-week1.json'),quote=JSON.stringify;
async function run({fetcher,key,mode='preview',now=Date.now(),rows=items}){
 if(!['preview','schedule'].includes(mode))throw Error('Invalid mode');
 if(!key||!key.trim())throw Error('Missing BUFFER_API_KEY');
 async function api(query){const r=await fetcher('https://api.buffer.com',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({query}),redirect:'error',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Buffer HTTP '+r.status);const j=await r.json();if(j.errors?.length||!j.data)throw Error('Buffer GraphQL error');return j.data;}
 const orgs=(await api('query { account { organizations { id name } } }')).account.organizations;
 if(!Array.isArray(orgs)||orgs.length!==1)throw Error('Dedicated organization required');
 const org=orgs[0].id,channels=(await api('query { channels(input:{organizationId:'+quote(org)+'}) {id name service} }')).channels;
 const x=channels.filter(c=>['twitter','x'].includes(String(c.service).toLowerCase())&&String(c.name).toLowerCase().replace(/^@/,'')==='kafadengiapp');
 if(x.length!==1||!channels.every(c=>String(c.name).toLowerCase().replace(/^@/,'')==='kafadengiapp'))throw Error('Kafadengi channel identity mismatch');
 const channel=x[0].id,existing=[];let after=null,more=true;
 for(let page=0;more&&page<20;page++){
  const data=(await api('query { posts(first:100'+(after?',after:'+quote(after):'')+',input:{organizationId:'+quote(org)+',filter:{channelIds:['+quote(channel)+'],status:[draft,needs_approval,scheduled,sending,sent,error]}}){edges{node{id text status dueAt}} pageInfo{hasNextPage endCursor}} }')).posts;
  if(!Array.isArray(data.edges)||!data.pageInfo)throw Error('Invalid posts result');
  existing.push(...data.edges.map(e=>e.node));more=data.pageInfo.hasNextPage;after=data.pageInfo.endCursor;if(more&&!after)throw Error('Invalid cursor');
 }
 if(more)throw Error('Pagination limit reached; no writes');
 const active=existing.filter(p=>['scheduled','sending','needs_approval'].includes(p.status)).length;
 const planned=rows.filter(p=>Date.parse(p.dueAt)>now+600000&&!existing.some(e=>e.text===p.text));
 if(planned.some(p=>Array.from(p.text.replace(/https:\/\/\S+/g,'x'.repeat(23))).length>280))throw Error('X text too long');
 if(mode==='schedule'&&active+planned.length>10)throw Error('Free queue cap would be exceeded');
 if(mode==='preview')return {mode,existing:existing.length,planned};
 const created=[];
 for(const p of planned){
  const input='text:'+quote(p.text)+',channelId:'+quote(channel)+',schedulingType:automatic,mode:customScheduled,dueAt:'+quote(p.dueAt);
  const result=(await api('mutation {createPost(input:{'+input+'}){... on PostActionSuccess{post{id text dueAt status}} ... on MutationError{message}}}')).createPost;
  if(!result?.post?.id)throw Error('Post rejected; inspect Buffer before retrying; created '+created.length);
  created.push({story:p.id,id:result.post.id,status:result.post.status});
 }
 return {mode,created};
}
if(require.main===module)run({fetcher:fetch,key:process.env.BUFFER_API_KEY,mode:process.env.BUFFER_MODE||'preview'}).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={run};
