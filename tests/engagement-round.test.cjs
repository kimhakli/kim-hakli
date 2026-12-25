const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
function between(a,b){const i=html.indexOf(a),j=html.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return html.slice(i,j)}
const {communitySnapshot,communityResultHTML,choiceInsight}=new Function('const voteTraits={1:["empathy","fairness"]};'+between('function communitySnapshot(','function weeklyDebate(')+'return {communitySnapshot,communityResultHTML,choiceInsight};')();
const test=communitySnapshot([6,4,0,0],true,0);
assert.equal(test.total,10);assert.deepEqual(test.rows.map(r=>r.percent),[60,40]);
assert.match(communityResultHTML([6,4,0,0],true,0),/Çoğunluk seninle aynı/);
assert.match(communityResultHTML([6,4,0,0],true,1),/çoğunluktan farklı/);
assert.match(communityResultHTML([5,5,0,0],true,0),/Fikirler bölünmüş/);
assert.doesNotMatch(communityResultHTML([1,0,0,0],true,0),/Çoğunluk|[0-9]+ topluluk oyu.*[0-9]+ topluluk oyu/);
assert.match(communityResultHTML([1,0,0,0],true,0),/1 topluluk oyu/);
assert.match(communityResultHTML([1,0,0,0],true,0),/100%/);
assert.doesNotMatch(communityResultHTML([0,0,0,0],true,0),/class="bar"/);
assert.doesNotMatch(communityResultHTML([6,4,0,0],false,0),/60%|class="bar"/);
assert.equal(communitySnapshot([1,2,3,4],true,3).rows.length,4);
const limit=new Function('const QUICK_ROUND_SIZE=10;'+between('function firstCardRoundLimit(','function quickRoundRows(')+'return firstCardRoundLimit;')();
assert.equal(limit(),10);
assert.match(choiceInsight(1,0),/duygularını/);
assert.match(choiceInsight(1,1),/adil/);
assert.equal(choiceInsight(1,undefined),'');
assert.equal(choiceInsight(999,0),'');
assert.match(communityResultHTML([0,0,0,0],false,0,1),/Bu kararın.*duygularını/);
assert.doesNotMatch(communityResultHTML([3,2,0,0],true,undefined,1),/Bu kararın/);
const source=between('function roundOutcomeReady(','function updateRoundOutcome(')+between('function quickRoundShareText(','async function shareQuickRound(');
const outcome=new Function('period','ownVotesReady','quickRound','hasAnswer','currentPortrait','const QUICK_ROUND_SIZE=10;const votesLocal=Object.fromEntries((quickRound?.ids||[]).map(id=>[id,{choice:0}]));const makePortrait=entries=>({title:currentPortrait.title,total:entries.length});'+source+'return {ready:roundOutcomeReady(),text:quickRoundShareText()};');
const ids=[1,2,3,4,5,6,7,8,9,10];
for(const args of [['quick',true,{ids},id=>id<10,{title:'Test'}],['quick',false,{ids},()=>true,{title:'Test'}],['quick',true,{ids,friendGoal:true},()=>true,{title:'Test'}],['invite',true,{ids},()=>true,{title:'Test'}],['quick',true,{ids:ids.slice(0,5)},()=>true,{title:'Test'}]]){
 assert.deepEqual(outcome(...args),{ready:false,text:null});
}
assert.deepEqual(outcome('quick',true,{ids},()=>true,{title:'Test Pusulası'}),{ready:true,text:'10 ikilemi cevapladım! Pusulam: “Test Pusulası”. Sen olsan ne yapardın?'});
const portraitSource=between('function roundOutcomeReady(','function updateRoundOutcome(');
const scoped=new Function('period','ownVotesReady','quickRound','hasAnswer','votesLocal','makePortrait','const QUICK_ROUND_SIZE=10;'+portraitSource+'return roundPortrait();');
const fromHistory={...Object.fromEntries(ids.map(id=>[id,{choice:id%2}])),99:{choice:1}};
assert.deepEqual(scoped('quick',true,{ids},()=>true,fromHistory,entries=>({total:entries.length,ids:entries.map(x=>x.id),choices:entries.map(x=>x.choice)})),{total:10,ids,choices:ids.map(id=>id%2)});
assert.equal(scoped('quick',true,{ids},()=>true,fromHistory,()=>({total:9})),null);
console.log('PASS ten-question round, exact aggregate feedback, ties, low and unavailable totals, and gated result sharing');
