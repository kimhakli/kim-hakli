// Kafa Uyumu offline regression suite. Run: node tests/match-flow.test.cjs
// Uses the actual handlers from index.html; no network, accounts or real votes.
async function run(html) {
  const lines=html.split('\n');
  function line(prefix) {
    const found=lines.filter(l=>l.startsWith(prefix));
    if(found.length!==1) throw new Error('Expected exactly one source line: '+prefix);
    return found[0];
  }
  const start=html.indexOf('function updateMatchUI(){');
  const end=html.indexOf('const matchThemes=',start);
  if(start<0||end<0) throw new Error('Cannot locate updateMatchUI');
  const source=[
    line('function myAnswerCount(){'),
    line('function matchAnswered(){'),
    html.slice(start,end),
    line('function resetMatchUI(){'),
    line('function startOwnMatch(){'),
    line("me('matchFeedFinish').onclick="),
    line("me('matchFinish').onclick=")
  ].join('\n');
  const factory=new Function('rpc', `
    const ids=Array.from({length:10},(_,i)=>i+1);
    const cases=ids.map(id=>({id})), votesLocal={};
    const nodes=new Map(), events=[];
    const me=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,disabled:false,textContent:'',value:'',replaceChildren(){},click(){if(!this.disabled)return this.onclick?.();}});return nodes.get(id);};
    const document={querySelectorAll:()=>[]};
    const history={replaceState:(...args)=>events.push(['history',args[2]])};
    let matchInvite={status:'pending',owner:false,question_ids:ids}, matchReady=true, matchBusy=false, ownVotesReady=true, matchToken='synthetic-invite', matchEpoch=0, matchHistoryRows=[], matchShareId=null, period='invite',feedPage=0;
    const matchRPC=(...args)=>{events.push(['rpc',...args]);return rpc(...args);};
    const showMatchResult=result=>events.push(['result',result]);
    const showToast=msg=>events.push(['toast',msg]);
    const matchError=e=>e.message;
    const render=()=>events.push(['render']);
    const openScreen=(id)=>events.push(['screen',id]);
    const initMatch=()=>events.push(['init']);
    ${source}
    function setup(n){for(const id of ids){delete votesLocal[id];if(id<=n)votesLocal[id]={choice:(id-1)%4};}updateMatchUI();}
    return {setup,me,events,finish:()=>me('matchFinish').onclick(),startOwnMatch,resetMatchUI,updateMatchUI,
      setReady:v=>{ownVotesReady=v;updateMatchUI();},setOwner:v=>{matchInvite.owner=v;updateMatchUI();},
      state:()=>({matchBusy,matchToken,matchInvite,period,matchEpoch,answers:myAnswerCount()})};
  `);
  const success={status:'completed',same_count:7};
  const assert=(v,msg)=>{if(!v)throw Error(msg);};
  const count=(h,key)=>h.events.filter(e=>e[0]===key).length;
  let passed=0;
  async function test(name,fn){await fn();passed++;return name;}
  const results=[];
  results.push(await test('9/10 blocks finishing',async()=>{
    const h=factory(async()=>success);h.setup(9);
    assert(h.me('matchFinish').disabled&&h.me('matchFeedFinish').disabled,'Finish must be disabled');
    assert(h.me('matchFeedHint').textContent==='1 ikilem kaldı.','Remaining count');
    assert(h.me('matchPanelMeter').value===9&&h.me('matchFeedMeter').value===9,'Both meters must show 9');
    await h.finish();assert(count(h,'rpc')===0,'RPC must not run');
  }));
  results.push(await test('10/10 unlocks both finish buttons',async()=>{
    const h=factory(async()=>success);h.setup(10);
    assert(!h.me('matchFinish').disabled&&!h.me('matchFeedFinish').disabled,'Finish must be enabled');
    assert(h.me('matchQuestions').hidden,'No further questions needed');
    await h.finish();assert(count(h,'rpc')===1&&count(h,'result')===1,'Expected one result');
    assert(h.state().period==='today'&&!h.state().matchBusy,'Return to normal feed');
  }));
  results.push(await test('failed network preserves answers and permits retry',async()=>{
    let calls=0;const h=factory(async()=>{if(++calls===1)throw Error('offline');return success;});
    h.setup(10);await h.finish();
    assert(h.state().answers===10&&h.state().matchInvite.status==='pending','Answers and invite must survive');
    assert(!h.state().matchBusy&&!h.me('matchFinish').disabled&&count(h,'toast')===1,'Retry must be available');
    await h.finish();assert(calls===2&&count(h,'result')===1,'Retry must succeed');
  }));
  results.push(await test('duplicate requests blocked while pending',async()=>{
    let resolve;const h=factory(()=>new Promise(r=>{resolve=r;}));h.setup(10);
    const first=h.finish();assert(h.me('matchFinish').textContent==='Sonuç hazırlanıyor…'&&h.me('matchFeedFinish').disabled,'Busy feedback');await h.finish();assert(count(h,'rpc')===1,'Only one RPC');
    resolve(success);await first;assert(count(h,'result')===1,'Only one result');
  }));
  results.push(await test('unavailable response does not display a result',async()=>{
    const h=factory(async()=>({status:'unavailable'}));h.setup(10);await h.finish();
    assert(count(h,'result')===0&&count(h,'toast')===1&&!h.state().matchBusy,'Unavailable response handled');
  }));
  results.push(await test('loading votes and own invitation cannot finish',async()=>{
    const h=factory(async()=>success);h.setup(10);h.setReady(false);await h.finish();
    assert(h.me('matchFinish').disabled&&count(h,'rpc')===0,'Wait for loaded votes');
    h.setReady(true);h.setOwner(true);await h.finish();assert(count(h,'rpc')===0,'Owner must not finish');
  }));
  results.push(await test('stale response after account reset ignored',async()=>{
    let resolve;const h=factory(()=>new Promise(r=>{resolve=r;}));h.setup(10);
    const first=h.finish();h.resetMatchUI();resolve(success);await first;
    assert(count(h,'result')===0&&!h.state().matchBusy&&h.me('matchFinish').disabled,'Stale response must not render');
  }));
  results.push(await test('new invite clears token without deleting votes',async()=>{
    const h=factory(async()=>success);h.setup(10);await h.finish();h.startOwnMatch();
    assert(h.state().matchToken===null&&h.state().matchInvite===null&&h.state().answers===10,'Clear invite, keep answers');
    assert(h.events.some(e=>e[0]==='history'&&e[1]==='#matchPanel')&&count(h,'init')===1,'New invite screen initialized');
  }));
  return {passed,results};
}
if(typeof module!=='undefined'&&require.main===module){
  const fs=require('node:fs'),path=require('node:path');
  run(fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8')).then(({passed,results})=>{
    for(const name of results)console.log('PASS '+name);
    console.log(passed+' Kafa Uyumu regression checks passed.');
  }).catch(e=>{console.error(e);process.exitCode=1;});
}

{
 const fs=require('node:fs'),assert=require('node:assert/strict');
 const source=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const invite=new Function(source.slice(source.indexOf('function inviteText('),source.indexOf('function refreshInvitePreview('))+'return inviteText;')();
 for(let n=0;n<=10;n++)assert.ok(invite(String(n)).includes(n+'/10'));
 for(const invalid of ['','11','-1','8&uyum=private'])assert.equal(invite(invalid),invite(''));
 const score=source.slice(source.indexOf('async function shareMatchScore'),source.indexOf('function drawMatchCard'));
 assert.ok(score.includes("publicShareURL()+'#matchPanel'")&&!score.includes('matchToken'));
 console.log('PASS optional invitation prediction and public result link');
}
