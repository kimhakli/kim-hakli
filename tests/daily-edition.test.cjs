// Daily edition: node tests/daily-edition.test.cjs
function runDailyEditionTests(html){
 const line=prefix=>{const result=html.split('\n').find(l=>l.startsWith(prefix));if(!result)throw Error('Missing '+prefix);return result;};
 const {dailyEdition,dailyEditionCopy}=new Function([line('function dailyEdition('),line('function dailyEditionCopy('),line('function addDays('),line('function dateLabel('),'return {dailyEdition,dailyEditionCopy};'].join('\n'))();
 const rows=[{id:1,publishedAt:'2026-12-10'},{id:2,publishedAt:'2026-12-11'},{id:3,publishedAt:'2026-12-11'},{id:4,publishedAt:'2026-12-12'}],today='2026-12-11',assert=(ok,msg)=>{if(!ok)throw Error(msg);};
 const checks=[
 ['Only today counts',()=>{const d=dailyEdition(rows,today,()=>false);assert(d.total===2&&d.remaining===2&&d.next==='2026-12-12','Date boundaries');}],
 ['Partially completed edition',()=>{const d=dailyEdition(rows,today,id=>id===2);const c=dailyEditionCopy(d,today);assert(c.completed===1&&c.period==='today'&&c.title.includes('1 yeni'),'Progress');}],
 ['Completed edition leads to archive and tomorrow',()=>{const c=dailyEditionCopy(dailyEdition(rows,today,()=>true),today);assert(c.completed===2&&c.period==='all'&&c.text.includes('Yarın'),'Completed');}],
 ['No new questions gives archive, not false promise',()=>{const c=dailyEditionCopy(dailyEdition(rows,'2026-12-13',()=>false),'2026-12-13');assert(c.period==='all'&&!c.text.includes('Yarın'),'No schedule');}],
 ['Gap gives actual next date',()=>{const c=dailyEditionCopy(dailyEdition(rows,'2026-12-09',()=>false),'2026-12-09');assert(c.text.includes('10')||c.text.includes('Yarın'),'Next date');const gap=dailyEditionCopy({total:0,remaining:0,next:'2026-12-15'},today);assert(gap.text.includes('15 Aralık'),'Actual gap');}],
 ['Daily shortcut clears category filter and invite guard',()=>{const filters=['all','para'].map(value=>({dataset:{filter:value},classList:{toggle:(k,v)=>{}},setAttribute:(k,v)=>{}}));let selected,scrolled=false;const run=new Function('document','me','dailyEdition','dailyEditionCopy','cases','hasAnswer','publicationDay','ownVotesReady','period','active',line('function openDailyEdition(')+'\nopenDailyEdition();return active;');const doc={querySelectorAll:()=>filters,querySelector:s=>({click:()=>{selected=s;}})};const me=()=>({scrollIntoView:()=>{scrolled=true;}});const result=run(doc,me,dailyEdition,dailyEditionCopy,rows,()=>false,()=>today,true,'quick','para');assert(result==='all'&&selected==='[data-period="today"]'&&scrolled,'All categories');selected=null;run(doc,me,dailyEdition,dailyEditionCopy,rows,()=>false,()=>today,true,'invite','para');assert(selected===null,'Invitation preserved');}]
 ];for(const [name,fn] of checks)fn();return checks.map(x=>x[0]);
}
if(typeof module!=='undefined'&&require.main===module){const fs=require('node:fs'),path=require('node:path');for(const name of runDailyEditionTests(fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8')))console.log('PASS '+name);}
