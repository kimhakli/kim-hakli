// Offline shared-question onboarding: node tests/shared-growth.test.cjs
function runSharedGrowthTests(html){
 const start=html.indexOf('function sharedNextStep('),end=html.indexOf('function continueSharedRound()',start);
 if(start<0||end<0)throw Error('Missing shared onboarding model');
 const minimum=html.match(/const FIRST_PORTRAIT_MIN=(\d+);/);if(!minimum)throw Error('Missing portrait threshold');
 const step=new Function('const FIRST_PORTRAIT_MIN='+minimum[1]+';\n'+html.slice(start,end)+'\nreturn sharedNextStep;')();
 const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
 const checks=[
 ['Loading state does not claim progress',()=>{const x=step(0,100,false,false);assert(x.action==='quick'&&x.text.includes('yükleniyor'),'Loading');}],
 ['Unanswered story allows optional exploration',()=>{const x=step(10,100,false,true);assert(x.action==='quick','No forced milestone before answer');}],
 ['First answer leads toward Pusula',()=>{const x=step(1,99,true,true);assert(x.action==='quick'&&x.text.startsWith('4 cevap'),'Four remaining');}],
 ['Fourth answer still needs one decision',()=>{const x=step(4,96,true,true);assert(x.action==='quick'&&x.text.startsWith('1 cevap'),'One remaining');}],
 ['Fifth answer reveals Pusula',()=>{const x=step(5,95,true,true);assert(x.action==='profile'&&x.more,'Profile with optional continuation');}],
 ['Tenth answer leads to friend invitation',()=>{const x=step(10,90,true,true);assert(x.action==='match'&&x.more,'Invitation');}],
 ['Completed archive does not promise more questions',()=>{const x=step(60,0,true,true);assert(x.action==='match'&&!x.more,'No extra questions');}],
 ['Small archive completion gives honest next step',()=>{const x=step(3,0,true,true);assert(!x.more&&x.text.includes('tekrar gel'),'No false milestone');}],
 ['Completed saved round starts fresh',()=>{const line=html.split('\n').find(l=>l.startsWith('function continueSharedRound(){'));let args;new Function('readQuickRound','roundOwner','publicationDay','hasAnswer','startQuickRound',line+'\ncontinueSharedRound();')(()=>({ids:[1,2]}),'fake',()=> '2026-12-11',()=>true,x=>args=x);assert(args.fresh===true,'Fresh round');}],
 ['Incomplete saved round is retained',()=>{const line=html.split('\n').find(l=>l.startsWith('function continueSharedRound(){'));let args;new Function('readQuickRound','roundOwner','publicationDay','hasAnswer','startQuickRound',line+'\ncontinueSharedRound();')(()=>({ids:[1,2]}),'fake',()=> '2026-12-11',id=>id===1,x=>args=x);assert(args.fresh===false,'Resume round');}]
 ];
 for(const [name,fn] of checks)fn();
 return checks.map(x=>x[0]);
}
if(typeof module!=='undefined'&&require.main===module){const fs=require('node:fs'),path=require('node:path');for(const name of runSharedGrowthTests(fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8')))console.log('PASS '+name);}
