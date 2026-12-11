// Read-only connectivity check; never writes to Buffer.
async function check(fetcher,key){
 if(!key||!key.trim())throw Error('BUFFER_API_KEY is missing');
 async function query(q){
  const r=await fetcher('https://api.buffer.com',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({query:q}),redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw Error('Buffer HTTP '+r.status);
  const j=await r.json();if(j.errors?.length||!j.data)throw Error('Buffer query failed; check API permissions');
  return j.data;
 }
 const orgs=(await query('query { account { organizations { id name } } }')).account.organizations;
 if(!Array.isArray(orgs)||orgs.length!==1)throw Error('Expected exactly one dedicated Kafadengi organization');
 const id=orgs[0].id;if(typeof id!=='string'||!id)throw Error('Missing organization ID');
 const channels=(await query('query { channels(input: { organizationId: '+JSON.stringify(id)+' }) { id name service } }')).channels;
 if(!Array.isArray(channels)||channels.length<2||channels.length>3)throw Error('Expected X and TikTok, with optional Instagram');
 const services=channels.map(c=>String(c.service).toLowerCase()==='x'?'twitter':String(c.service).toLowerCase()).sort();
 if(!['tiktok,twitter','instagram,tiktok,twitter'].includes(services.join(',')))throw Error('Unexpected channel services');
 if(!channels.every(c=>/kafadengi/i.test(String(c.name))&&typeof c.id==='string'&&c.id))throw Error('Channel identity mismatch; check display names manually');
 return channels.map(c=>({name:c.name,service:c.service}));
}
if(typeof module!=='undefined'&&require.main===module)check(fetch,process.env.BUFFER_API_KEY).then(channels=>console.log('Verified channels:',JSON.stringify(channels))).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={check};
