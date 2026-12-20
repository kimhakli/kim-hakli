import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import copy from '../kafadengi-copy.js';
const {displayStory}=copy;

function check(ok,message){if(!ok)throw Error(message);}
function section(source,start,end){const a=source.indexOf(start),b=source.indexOf(end,a+start.length);check(a>=0&&b>a,"Missing section "+start);return source.slice(a,b);}
function compileHtml(html,filename){for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)){if(m[1].trim())new Function(m[1]);}
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);const set=new Set(ids);check(ids.length===set.size,filename+": duplicate ID");
 const pattern=filename==="admin"?/(?:\bget|document\.getElementById)\(['"]([^'"]+)['"]\)/g:/(?:\bme|document\.getElementById)\(['"]([^'"]+)['"]\)/g;
 const refs=[...new Set([...html.matchAll(pattern)].map(x=>x[1]))];check(!refs.some(x=>!set.has(x)),filename+": missing element: "+refs.filter(x=>!set.has(x)).join(", "));
 return {ids:ids.length,references:refs.length};}
function testBeta(html,admin){
 const dom=[compileHtml(html,"index"),compileHtml(admin,"admin")];
 const catalog=JSON.parse(section(html,"const cases=[","const labels=").slice("const cases=".length).trim().slice(0,-1));
 check(catalog.length>=20,"Catalog too small");
 check(displayStory("Gündemden esinlenen örnek olay: Bir arkadaşın seni arıyor.")==="Bir arkadaşın seni arıyor.","Editorial preamble remained");
 check(displayStory("Bir arkadaşın seni arıyor.")==="Bir arkadaşın seni arıyor.","Editorial copy changed ordinary story");
 check(displayStory("Bir görüşme izledin. Konuşmanın tamamı bağımsız doğrulanmadı.")==="Bir görüşme izledin.","Editorial disclaimer remained");
 check(catalog.every(c=>!/(?:esinlenen örnek|bağımsız doğrulanmadı|gerçek bir uygulama iddiası değil)/iu.test(displayStory(c.story))),"Editorial preamble remained in catalog presentation");check(new Set(catalog.map(c=>c.id)).size===catalog.length,"Duplicate story");
 const day=[...new Set(catalog.map(c=>c.publishedAt))].sort().find(d=>catalog.filter(c=>c.publishedAt<=d).length>=20);
 const pick=new Function("const QUICK_ROUND_SIZE=10;"+section(html,"function chooseQuickRound(","function quickRoundRows(")+"return chooseQuickRound;")();
 const first=pick(catalog,day,()=>false);check(first.length===10,"First round size");check(first.every(c=>c.publishedAt<=day),"Future question selected");check(new Set(first.map(c=>c.id)).size===10,"Duplicate round item");check(first[0].publishedAt===day,"Today's questions not first");
 const used=new Set(first.map(c=>c.id));const next=pick(catalog,day,id=>used.has(id));check(next.length===10&&!next.some(c=>used.has(c.id)),"Round repetition");check(pick(catalog,day,()=>true).length===0,"Exhausted catalog repeats");check(pick(catalog,day,id=>id!==first[0].id).length===1,"Small pool not respected");check(pick(catalog,day,()=>false,"turkiye").every(c=>c.region==="turkiye"),"Region filter ignored");
 const saved=new Function("const QUICK_ROUND_SIZE=10;"+section(html,"function validateSavedRound(","function readQuickRound(")+"return validateSavedRound;")();
 const round={owner:"test-a",day,filter:"all",ids:first.map(c=>c.id)};
 const restore=(raw,owner=round.owner,date=day,answered=id=>id===first[0].id)=>saved(raw,owner,date,"all",catalog,answered);
 check(!!restore(round),"Partial round cannot resume");check(!restore(round,"test-b"),"Cross-account round leakage");check(!restore({...round,ids:[first[0].id,first[0].id]}),"Duplicate saved ID");check(!restore(round,round.owner,day,()=>true),"Completed round restored");check(!restore(round,round.owner,"2099-01-01"),"Stale round restored");
 const edition=new Function(section(html,"function dailyEdition(","function updateDailyEdition(")+"return dailyEdition;")();
 const todays=catalog.filter(c=>c.publishedAt===day);check(edition(catalog,day,()=>false).remaining===todays.length&&edition(catalog,day,()=>true).remaining===0,"Daily new question count");
 const threshold=html.match(/const FIRST_PORTRAIT_MIN=(\d+);/);check(threshold&&Number(threshold[1])===5,"Portrait threshold changed");
 const journey=new Function(threshold[0]+section(html,"function journeyProgress(","function updateDiscoveryJourney(")+"return journeyProgress;")();
 for(const count of [0,1,4,9,10,19,20,40])check(journey(count).every(x=>x.remaining===Math.max(0,x.target-count)&&x.reached===(count>=x.target)),"Progress milestone");
 const choice=new Function(section(html,"function shareChoiceLabel(","function socialResultSnapshot(")+"return shareChoiceLabel;")();
 const share=new Function("shareChoiceLabel","dilemmaShareURL","kdDisplayStory",section(html,"function dilemmaSocialText(","async function copyDilemmaShare(")+"return dilemmaSocialText;")(choice,c=>"https://example.invalid/ikilem/"+c.id+"/",displayStory);
 let shareVariants=0;
 for(const c of catalog)for(const answer of [null,0,1,2,3]){
 const short=share(c,false,answer),full=share(c,true,answer);check(Array.from(short).length<=240,"X text too long: "+c.id);check(full.includes(displayStory(c.story))&&full.includes(c.a)&&full.includes(c.b)&&full.includes("/ikilem/"+c.id+"/"),"Incomplete share: "+c.id);
 if(answer===null){check(!["A tarafını seçtim.","B tarafını seçtim.","İkisini de haksız buldum.","Bence eksik bilgi var."].some(x=>short.includes(x)),"Private answer included");}else check(short.includes(choice(answer)),"Opt-in answer omitted");shareVariants++;}
 const snapshot=new Function(section(html,"function socialResultSnapshot(","function dilemmaShareSelection(")+"return socialResultSnapshot;")();
 check(snapshot([1,2,3,3],true)===null,"Low sample exposed");check(snapshot([5,3,1,1],false)===null,"Offline result exposed");check(snapshot([5,3,1,1],true).percent.join(",")==="50,30,10,10","Wrong percentages");
 const layout=new Function(section(html,"function posterLines(","function posterImage(")+"return posterTextPlan;")();
 for(const c of catalog)for(const [key,width,height,max,min,weight] of [["title",690,225,58,36,800],["story",944,205,38,24,500],["a",864,132,38,26,650],["b",864,132,38,26,650]]){
 const ctx={font:"",measureText(t){return {width:Array.from(t).length*Number(this.font.match(/(\d+)px/)[1])*.62};}};
 const p=layout(ctx,c[key],width,height,max,min,weight);check(p.lines.length*p.lineHeight<=height,"Approximate poster overflow "+c.id);}

 const published=new Function(section(html,"function publishedStory(","function goToStory(")+"return publishedStory;")();
 const pub=catalog.find(c=>c.publishedAt<=day),future=catalog.find(c=>c.publishedAt>day);
 check(published(catalog,pub.id,day)?.id===pub.id,"Shared published story inaccessible");
 check(!published(catalog,-1,day),"Unknown shared story accepted");
 if(future)check(!published(catalog,future.id,day),"Future shared story exposed");
 const storyPlan=new Function("kdDisplayStory",section(html,"function posterLines(","function posterImage(")+section(html,"function storyPosterPlans(","async function downloadDilemmaStory(")+"return storyPosterPlans;")(displayStory);
 for(const c of catalog){const ctx={font:"",measureText(t){return {width:Array.from(t).length*Number(this.font.match(/(\d+)px/)[1])*.62};}};const p=storyPlan(ctx,c);check(p.title.lines.length*p.title.lineHeight<=240&&p.story.lines.length*p.story.lineHeight<=230&&p.a.lines.length*p.a.lineHeight<=150&&p.b.lines.length*p.b.lineHeight<=150,"Story poster estimated overflow "+c.id);}
 check(html.includes("canvas.width=1080;canvas.height=1920;")&&html.includes("data-story-poster"),"Story format missing");
 check(html.indexOf('id="feed"')<html.indexOf('id="sharedContinue"'),"Shared onboarding before question");


 const portrait=new Function(threshold[0]+section(html,"const traitInfo=","const votesLocal=")+section(html,"const profilePairs=","const additionalPeers=")+section(html,"function historicalPeer(","function peerCollection(")+section(html,"function posterLines(","function posterImage(")+section(html,"const portraitAccents=","function clearPortraitCache(")+"return {portraitExportModel,portraitCardLayout,personaDetails,profilePairs,pairQuotes,tieCard};")();
 const cards=[...Object.values(portrait.personaDetails),...Object.entries(portrait.profilePairs).map(([k,title])=>[title,portrait.pairQuotes[k]]),[portrait.tieCard.title,portrait.tieCard.quote]];
 for(const i of [0,1])check(cards.length===37&&cards.every(c=>c[i]?.trim())&&new Set(cards.map(c=>c[i])).size===37,"Each card needs a unique title and quote");
 const keys=Object.keys(portrait.personaDetails);let portraitCombinations=0;
 function testPortrait(p){for(const format of ["story","post"])for(const values of [true,false])for(const peer of [true,false]){
 const m=portrait.portraitExportModel(p,{format,values,peer});check(!!m,"Valid portrait rejected");check(m.width===1080&&m.height===(format==="post"?1350:1920),"Portrait format");
 check(!JSON.stringify(m).includes("PRIVATE_TEST")&&(!values?m.values.length===0:m.values.every(x=>x.percent===Math.round(x.count*100/p.total)))&&(!peer?m.peer===null:!!m.peer),"Portrait export privacy or percentage");
 const ctx={font:"",measureText(t){return {width:Array.from(t).length*Number(this.font.match(/(\d+)px/)[1])*.62};}};
 const l=portrait.portraitCardLayout(ctx,m,"kimhakli.github.io/kim-hakli");
 check(l.titleY+l.title.lines.length*l.title.lineHeight<=l.artY&&l.quoteY+l.quote.lines.length*l.quote.lineHeight<=l.valuesY&&l.contentBottom<=l.footerY-57&&l.footerY+130<=m.height,"Portrait estimated overflow");
 portraitCombinations++;
 }}
 for(const top of keys)for(const second of [null,...keys.filter(k=>k!==top)]){const ranked=second?[top,second]:[top],title=second?portrait.profilePairs[[top,second].sort().join("|")]:portrait.personaDetails[top][0];check(!!title,"Portrait pair title missing");testPortrait({title,quote:second?portrait.pairQuotes[[top,second].sort().join("|")]:portrait.personaDetails[top][1],total:second?10:5,top,ranked,scores:second?{[top]:7,[second]:3}:{[top]:5},stage:second?"Gelişen portre":"İlk izlenim",privateNote:"PRIVATE_TEST",email:"PRIVATE_TEST"});}
 testPortrait({...portrait.tieCard,top:"empathy",tie:true,total:5,ranked:["empathy","autonomy","critical","fairness","nuance"],scores:{empathy:1,autonomy:1,critical:1,fairness:1,nuance:1},stage:"İlk izlenim"});
 testPortrait({...portrait.tieCard,top:"empathy",tie:true,total:96,ranked:keys,scores:Object.fromEntries(keys.map(k=>[k,12])),stage:"Geniş portre"});
 check(portrait.portraitExportModel({total:4})===null,"Portrait generated below threshold");

 check(html.indexOf('id="feed"')<html.indexOf('id="discoveryJourney"')&&html.indexOf('id="feed"')<html.indexOf('id="feedOptions"'),"First question displaced by secondary content");
 return {stories:catalog.length,roundSize:first.length,shareVariants,estimatedPosterLayouts:catalog.length,estimatedStoryLayouts:catalog.length,sharedPublicationGate:true,portraitCombinations,dom,firstQuestionOrder:true};
}

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
console.log(JSON.stringify(testBeta(fs.readFileSync(path.join(root,'index.html'),'utf8'),fs.readFileSync(path.join(root,'admin.html'),'utf8')),null,2));
