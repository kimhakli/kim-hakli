/* Kafadengi Pusula v1. Editorial relative contrasts, not a psychometric instrument.
 * -x personal choice/boundaries, +x shared interest/cooperation.
 * -y context/flexibility, +y consistent principles/commitments.
 * A has the listed orientation; B reverses it. 0 means no meaningful contrast.
 * New dilemmas need an editorial annotation; never infer axes from vote totals.
 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.KDCompass=api;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
const weights=[
[1,0],[0,0],[0,1],[-1,0],[0,1],[1,1],[-1,1],[-1,0],[0,0],[-1,-1],
[0,1],[1,0],[0,0],[0,-1],[-1,-1],[0,0],[0,1],[0,1],[0,0],[-1,0],
[-1,0],[1,1],[0,0],[1,0],[-1,0],[0,-1],[1,-1],[0,-1],[1,0],[1,1],
[-1,1],[0,1],[0,0],[-1,0],[1,0],[0,-1],[0,-1],[-1,0],[1,0],[0,0],
[1,1],[1,-1],[0,0],[0,0],[1,0],[0,-1],[1,0],[0,0],[1,1],[0,0],
[-1,1],[1,0],[-1,0],[0,-1],[-1,1],[1,0],[0,-1],[1,1],[-1,0],[1,0],
[-1,1],[0,1],[-1,0],[0,1],[1,0],[-1,0],[1,-1],[0,1],[1,1],[0,-1],
[1,1],[1,0],[1,1],[1,0],[0,1],[0,1],[0,0],[0,1],[-1,0],[0,-1],
[1,0],[0,0],[-1,1],[0,1],[0,1],[0,0],[0,1],[1,-1],[0,1],[1,0],
[1,0],[0,-1],[0,1],[0,-1],[1,0],[1,0],[-1,1],[-1,0],[0,0],[1,0],
[-1,0],[1,1],[1,0],[1,0],[1,0],[0,1],[1,0],[0,0],[0,0],[1,0],
[0,1],[1,1],[0,0],[0,1],[1,0],[0,1],[-1,1],[0,0],[1,-1],[-1,0],[0,-1]
].map(Object.freeze);
Object.freeze(weights);
const groupIDs=Object.freeze([55,57,60,56,58,59,52,30,7,38]);
const scopes=['G','T'], min=10, coverage=3;
const titles=['İlkeli Bağımsız','İlkeli Dayanışmacı','Esnek Bağımsız','Esnek Dayanışmacı'];
const colors=['#e9dcff','#cfefdf','#ffe7d5','#daeaff'];
const pointColors=['#342060','#12664e','#a13f21','#285aa3','#8b3064','#5d520d'];
function score(entries,scope='G'){
 if(!scopes.includes(scope))throw Error('Invalid compass scope');
 const distinct=new Map(),conflicts=new Set();
 for(const e of entries||[]){
  if(!e||!Number.isInteger(e.id)||(e.choice!==0&&e.choice!==1))continue;
  if(e.id<1||!weights[e.id-1]||(scope==='T'&&!groupIDs.includes(e.id)))continue;
  if(distinct.has(e.id)&&distinct.get(e.id)!==e.choice)conflicts.add(e.id);
  distinct.set(e.id,e.choice);
 }
 for(const id of conflicts)distinct.delete(id);
 let x=0,y=0,xN=0,yN=0;
 for(const [id,choice] of distinct){const [wx,wy]=weights[id-1],sign=choice===0?1:-1;x+=sign*wx;y+=sign*wy;xN+=Math.abs(wx);yN+=Math.abs(wy);}
 const n=distinct.size,ready=n>=min&&xN>=coverage&&yN>=coverage;
 const round=(v,d)=>Math.sign(v)*Math.round(Math.abs(v)*10/d)*10||0;
 return {scope,n,xN,yN,ready,x:ready?round(x,xN):null,y:ready?round(y,yN):null};
}
function valid(p){return !!p&&p.ready===true&&scopes.includes(p.scope)&&[p.x,p.y].every(v=>Number.isInteger(v)&&Math.abs(v)<=100&&v%10===0)&&Number.isInteger(p.n)&&p.n>=min&&p.n<=weights.length&&[p.xN,p.yN].every(v=>Number.isInteger(v)&&v>=coverage&&v<=p.n)&&(p.scope!=='T'||p.n===groupIDs.length);}
function encode(p){return valid(p)?['KD1',p.scope,p.x,p.y,p.n,p.xN,p.yN].join(':'):null;}
function decode(raw,scope){
 if(typeof raw!=='string'||raw.length>100)return null;
 const m=/^KD1:([GT]):(-?\d{1,3}):(-?\d{1,3}):(\d{1,3}):(\d{1,3}):(\d{1,3})$/.exec(raw.trim());
 if(!m||m[1]!==scope)return null;
 const p={scope:m[1],x:Number(m[2]),y:Number(m[3]),n:Number(m[4]),xN:Number(m[5]),yN:Number(m[6]),ready:true};
 return valid(p)&&encode(p)===raw.trim()?p:null;
}
function region(p){return !valid(p)?'':p.x===0||p.y===0?'Denge çizgisinde':titles[(p.y<0?2:0)+(p.x>0?1:0)];}
function describe(p){return 'Bireysel ↔ Ortak: '+signed(p.x)+' · Esnek ↔ İlkeli: '+signed(p.y)+' · '+p.n+' cevap';}
function signed(n){return n>0?'+'+n:String(n);}
const states=new WeakMap();
function node(tag,cls,txt){const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;}
function btn(label,action,cls='kd-compass-button'){const el=node('button',cls,label);el.type='button';el.addEventListener('click',action);return el;}
function clear(container){if(!container)return;states.delete(container);container.replaceChildren();container.hidden=true;}
function card(p){
 if(!valid(p))return null;
 const c=document.createElement('canvas');c.width=1080;c.height=1350;const g=c.getContext('2d');if(!g)return null;
 const word=(t,x,y,size,color='#271d3b',weight=700,align='left')=>{g.fillStyle=color;g.font=weight+' '+size+'px system-ui,sans-serif';g.textAlign=align;g.textBaseline='middle';g.fillText(t,x,y);};
 g.fillStyle='#f7f4fc';g.fillRect(0,0,1080,1350);
 word('kafadengi.',64,68,58);word('PUSULAM',64,143,36,'#594680',800);
 word(region(p),540,219,52,'#342060',850,'center');
 word('İlke odaklı',540,298,31,'#342060',700,'center');
 const l=112,t=333,w=856,h=700;
 colors.forEach((color,i)=>{g.fillStyle=color;g.fillRect(l+(i%2)*w/2,t+Math.floor(i/2)*h/2,w/2,h/2);});
 g.strokeStyle='#6c627d';g.lineWidth=3;g.strokeRect(l,t,w,h);g.beginPath();g.moveTo(l+w/2,t);g.lineTo(l+w/2,t+h);g.moveTo(l,t+h/2);g.lineTo(l+w,t+h/2);g.stroke();
 titles.forEach((s,i)=>word(s,l+(i%2)*w/2+w/4,t+Math.floor(i/2)*h/2+36,24,'#41344f',700,'center'));
 const x=l+24+(p.x+100)/200*(w-48),y=t+24+(100-p.y)/200*(h-48);
 g.fillStyle='#342060';g.strokeStyle='white';g.lineWidth=7;g.beginPath();g.arc(x,y,24,0,Math.PI*2);g.fill();g.stroke();
 word('Bireysel özgürlük',l,1072,27);word('Toplumsal uyum',l+w,1072,27,'#271d3b',700,'right');word('Duruma göre',540,1122,27,'#342060',700,'center');
 word('X '+signed(p.x)+'  ·  Y '+signed(p.y)+'  ·  '+p.n+' cevap',540,1195,31,'#342060',700,'center');
 word('Cevap eğilimim • kafadengi.app',540,1282,30,'#594680',600,'center');
 return c;
}
function render(container,options){
 if(!container)return;
 const {scope='G',key='',point=null}=options||{};
 const old=states.get(container),identity=String(key);
 if(!scopes.includes(scope)){clear(container);return;}
 const own=valid(point)&&point.scope===scope?point:null;
 const same=old&&old.scope===scope&&old.key===identity;
 if(same&&JSON.stringify(old.raw)===JSON.stringify(point))return;
 const state={scope,key:identity,raw:point,own,peers:same?old.peers:[],active:same?old.active:0};
 states.set(container,state);container.hidden=false;container.replaceChildren();
 const panel=node('section','kd-compass');panel.setAttribute('aria-label','İki eksenli Kafadengi Pusulası');container.append(panel);
 panel.append(node('h3','kd-compass-title','Pusulan'),node('p','kd-compass-intro',scope==='T'?'Aynı 10 grup ikileminde karar eğilimlerin.':'İkilemlerdeki seçimlerin iki eksende nerede buluşuyor?'));
 const summary=node('p','kd-compass-current',own?region(own):point?'Pusula için biraz daha cevap gerekiyor.':'Kendi konumun henüz burada yok.');
 panel.append(summary);
 if(!own)panel.append(node('p','kd-compass-note',point?(point.n<10?point.n+' / 10':String(point.n))+' puanlamaya uygun cevap · her eksende en az 3 ilgili cevap gerekiyor.':'Konumunu kaydettiğin oturumda kodunu paylaşabilirsin.'));
 const chart=node('div','kd-compass-chart'),vertical=node('div','kd-compass-pole','İlke odaklı +100'),plot=node('div','kd-compass-plot');plot.setAttribute('role','group');plot.setAttribute('aria-label','Dört bölgeli Pusula grafiği, -100 ile +100');
 const quadrants=node('div','kd-compass-quadrants');
 titles.forEach((t,i)=>{const q=node('div','kd-compass-quadrant',t);q.style.backgroundColor=colors[i];quadrants.append(q);});plot.append(quadrants);
 const dots=node('div','kd-compass-dots');plot.append(dots);
 const horizontal=node('div','kd-compass-horizontal');horizontal.append(node('span','','Bireysel özgürlük −100'),node('span','','Toplumsal uyum +100'));
 chart.append(vertical,plot,horizontal,node('div','kd-compass-pole','Duruma göre −100'));panel.append(chart);
 const selected=node('p','kd-compass-selected');selected.setAttribute('aria-live','polite');const legend=node('div','kd-compass-legend');panel.append(selected,legend);
 function redraw(){
  dots.replaceChildren();legend.replaceChildren();
  const points=[...(state.own?[{label:'Sen',p:state.own,own:true}]:[]),...state.peers];
  if(!points.length){selected.textContent='Henüz gösterilecek konum yok.';return;}
  if(state.active>=points.length)state.active=0;
  const select=i=>{state.active=i;redraw();legend.children[i]?.querySelector('button')?.focus();};
  points.forEach((item,i)=>{
   const color=pointColors[i%pointColors.length],label=item.label+' · '+region(item.p);
   const d=btn('',()=>select(i),'kd-compass-dot');d.style.left=(item.p.x+100)/2+'%';d.style.top=(100-item.p.y)/2+'%';d.style.setProperty('--point-color',color);d.setAttribute('aria-label',label);d.setAttribute('aria-pressed',String(state.active===i));d.append(node('span','',item.own?'S':String(i+(state.own?0:1))));dots.append(d);
   const row=node('div','kd-compass-legend-row'), b=btn(label,()=>select(i),'kd-compass-person');b.style.setProperty('--point-color',color);b.setAttribute('aria-pressed',String(state.active===i));row.append(b);
   if(!item.own){const remove=btn('Kaldır',()=>{state.peers.splice(state.peers.indexOf(item),1);state.active=0;redraw();},'kd-compass-remove');remove.setAttribute('aria-label',item.label+' kaldır');row.append(remove);}
   legend.append(row);
  });
  const s=points[state.active];selected.textContent=s.label+' · '+region(s.p)+' · '+describe(s.p);
 }
 redraw();
 if(own){
  const actions=node('div','kd-compass-actions'),code=encode(own),status=node('p','kd-compass-status');status.setAttribute('role','status');
  const field=node('input','kd-compass-own-code');field.readOnly=true;field.value=code;field.setAttribute('aria-label','Kendi Pusula kodun');field.hidden=true;
  // The card is prepared on explicit action; no images, raw answers, or identities leave the page.
  const share=btn('Pusula kartını paylaş ↗',async()=>{
   const c=card(own);if(!c)return;
   const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
   if(!blob||states.get(container)!==state)return;
   const file=new File([blob],'kafadengi-pusulam.png',{type:'image/png'});
   try{if(navigator.share&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});return;}}catch(e){if(e?.name==='AbortError')return;}
   if(states.get(container)!==state)return;
   const u=URL.createObjectURL(blob),a=node('a');a.href=u;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);status.textContent='Pusula kartın indirildi.';
  });
  const copy=btn('Konum kodumu kopyala',async()=>{
   if(states.get(container)!==state)return;
   try{await navigator.clipboard.writeText(code);status.textContent='Pusula kodun kopyalandı.';}catch(e){field.hidden=false;field.focus();field.select();status.textContent='Kodu seçip kopyalayabilirsin.';}
  });
  actions.append(share,copy);panel.append(actions,field,status);
 }
 const compare=node('details','kd-compass-compare'),heading=node('summary','','Arkadaşlarınla karşılaştır');
 const help=node('p','kd-compass-note','İsteyen kişi kendi konum kodunu paylaşır. Kodları aşağıya ekle; tek tek cevaplar veya kimlik bilgileri paylaşılmaz. Takma ad yalnızca bu sayfada kalır. Kodlar doğrulanmış hesap kaydı değildir.');
 const form=node('form','kd-compass-form'),input=node('input','');input.type='text';input.placeholder='KD1:…';input.maxLength=100;input.required=true;input.autocomplete='off';input.setAttribute('aria-label','Paylaşılan Pusula kodu');
 const alias=node('input','kd-compass-alias');alias.type='text';alias.maxLength=24;alias.placeholder='Takma ad (isteğe bağlı)';alias.autocomplete='off';alias.setAttribute('aria-label','Karşılaştırma takma adı (yalnız bu sayfada)');
 const add=node('button','kd-compass-button','Ekle');add.type='submit';
 const message=node('p','kd-compass-status');message.setAttribute('role','status');
 form.addEventListener('submit',e=>{e.preventDefault();const p=decode(input.value,scope);if(!p){message.textContent='Bu Pusula kodu geçersiz veya farklı bir karşılaştırmaya ait.';return;}
  if(state.peers.length>=19){message.textContent='En fazla 19 konum daha ekleyebilirsin.';return;}
  let n=1;while(state.peers.some(item=>item.label==='Arkadaş '+n))n++;
  state.peers.push({label:alias.value.trim()||'Arkadaş '+n,p});alias.value='';state.active=(state.own?1:0)+state.peers.length-1;input.value='';message.textContent='Konum grafiğe eklendi.';redraw();
 });
 form.append(alias,input,add);compare.append(heading,help,form,message);panel.append(compare);
 if(scope==='G')panel.append(node('p','kd-compass-note','Farklı ikilemleri cevaplayan kişilerin konumları yaklaşık karşılaştırmadır.'));
 panel.append(node('p','kd-compass-note','−100 ve +100 iki ucu gösterir; 0 dengedir. Bu, eğlence amaçlı cevap eğilimi; siyasi görüş veya bilimsel kişilik ölçümü değil.'));
}
return Object.freeze({score,encode,decode,region,valid,card,render,clear,groupIDs,weights});
});
