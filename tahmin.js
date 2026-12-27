(() => {
'use strict';
// Immutable quiz v1. Each position corresponds to one bit on the server.
const SUPABASE_URL='https://gjkyrczsvfdkcsixlmma.supabase.co';
const SUPABASE_KEY='sb_publishable_66KipKQLJBe8-OuEzFMOFw_rflpGruR';
const questions = [
 [88,'Arkadaşından uzun bir sesli mesaj geldi.','Müsait olunca dinlerim','Kısaca yazmasını isterim'],
 [79,'Hediye gelen kazak hiç tarzın değil. Değişim fişi de içinde.','Gidip değiştiririm','Önce arkadaşıma söylerim'],
 [89,'Boş park yerinde biri eşi için yer tutuyor.','Park etmek isterim','Başka yer ararım'],
 [121,'İlk buluşmada kahve yerine birlikte markete gitmeyi önerdi.','Denerim','Başka bir plan öneririm'],
 [90,'Aynı işi yaptığın biri maaşını sordu.','Söylerim','Kendime saklarım'],
 [75,'Eşin kedi sahiplenmek istiyor. Sen kararsızsın.','İkimiz de emin olana kadar beklerim','Geçici yuva olmayı öneririm'],
 [86,'Kahveni kendin aldın. Ödeme ekranında bahşiş sorusu çıktı.','Bahşiş bırakırım','Bu kez geçerim'],
 [59,'İzin tarihleriniz aynı ama farklı tatiller istiyorsunuz.','Ayrı ayrı gideriz','Ortak bir plan buluruz'],
 [85,'Herkes ayakkabıyla içeri girmiş. Ev sahibi şimdi çıkarmanızı rica ediyor.','Hemen çıkarırım','Önce nedenini sorarım'],
 [81,'Sabah evden çıktınız, akşama kadar tek mesaj gelmedi.','Bir haber beklerim','Akşam konuşmak yeter']
];
const root=document.querySelector('#quiz'), notice=document.querySelector('#notice');
const token=location.hash.slice(1);
const valid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const own='/tahmin.html';
let db, user, game, index=0, nick='', picks=[], busy=false;
window.addEventListener('hashchange',()=>location.reload());
function el(tag,text,cls){
 const n=document.createElement(tag);
 if(text!==undefined)n.textContent=text;
 if(cls)n.className=cls;
 return n;
}
function btn(title,fn,cls=''){
 const b=el('button',title,cls);
 b.type='button';b.onclick=fn;
 return b;
}
function link(title,url,cls='action'){
 const a=el('a',title,cls);a.href=url;return a;
}
function photo(id='friends'){
 const img=el('img');img.src='/assets/story-'+id+'.webp';img.alt='';return img;
}
function show(...nodes){
 root.onpointerdown=root.onpointerup=root.onpointercancel=null;
 notice.textContent='';root.replaceChildren(...nodes);
 root.focus({preventScroll:true});window.scrollTo(0,0);
}
async function request(op='get'){
 if(busy)return;
 busy=true;
 root.inert=true;
 notice.textContent='Bağlanıyor…';
 try{
   if(!db)db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{detectSessionInUrl:false}});
   const session=await db.auth.getSession();
   if(session.error)throw session.error;
   const account=session.data.session?.user || (await db.auth.signInAnonymously()).data.user;
   if(!account)throw Error();
   if(user && user!==account.id){location.reload();return}
   user=account.id;
   const args={op,token:op==='close'?game.id:token||null};
   if(op==='play'||op==='create')Object.assign(args,{nick,picks:picks.join('')});
   const {data,error}=await db.rpc('kafa_quiz_v1',args);
   if(error||!data)throw error||Error();
   game=data;
   if(op==='close'){if(token)location.replace(own);else location.reload();return}
   if(data.status==='missing'&&token||data.status==='full')return unavailable();
   if(['missing','ready'].includes(data.status))return start();
   if(!valid.test(data.id)||!Array.isArray(data.board))throw Error();
   picks=[];result();
 }catch(e){
   show(el('h1','Teste bağlanamadık.'),btn('Tekrar dene',()=>window.supabase?request(op):location.reload(),'primary'));
 }finally{root.inert=false;busy=false;notice.textContent=''}
}
function unavailable(){
 show(el('h1',game?.status==='full'?'Test doldu.':'Bu davet artık geçerli değil.'),link('Kendi testini oluştur',own,'action primary'));
}
function start(){
 const form=el('form'), label=el('label','Takma adın'),input=el('input');
 input.required=true;input.maxLength=16;input.autocomplete='off';
 input.placeholder='Örn. Deniz';input.value=nick;
 input.oninput=()=>input.setCustomValidity('');
 label.append(input);
 const submit=el('button',token?'Tahmine başla':'Testimi hazırla','primary');
 form.append(label,submit,el('small',token?'Takma adın ve puanın sıralamada görünür. Bu hesapla tek deneme hakkın var.':'Davet 7 gün geçerli. Bağlantıyı alanlar takma adını ve oyundan sonra sıralamayı görür. Cevapların normal oylarına eklenmez.'));
 form.onsubmit=e=>{
   e.preventDefault();nick=input.value.trim();
   if(!/^[a-zA-ZçÇğĞıİöÖşŞüÜ0-9_ -]{1,16}$/.test(nick)){
    input.setCustomValidity('En fazla 16 harf, rakam, boşluk, alt çizgi veya tire kullan.');input.reportValidity();return;
   }
   index=0;question();
 };
 show(photo(),el('h1',token?game.name+' nasıl cevapladı?':'Beni ne kadar tanıyorsun?'),
   el('p',token?'10 cevabı tahmin et, sıralamanı gör.':'10 soruyu cevapla. Arkadaşların seçimlerini tahmin etsin.'),form);
}
function question(){
 const [id,title,a,b]=questions[index];
 const nav=el('div',undefined,'row');
 nav.append(btn('Geri',()=>{if(index){index--;question()}else start()},'quiet'),
 el('small',(token?game.name+' için tahmin':'Senin cevabın')+' · '+(index+1)+'/10'),
 btn('Atla',()=>{let next=-1;
   for(let k=1;k<10;k++){let i=(index+k)%10;if(picks[i]==null){next=i;break}}
   if(next<0){notice.textContent='Son soruyu da cevapla.';return}index=next;question()},'quiet'));
 const options=[a,b].map((label,i)=>{
   const choice=btn('',()=>choose(i),'choice');
   choice.setAttribute('aria-pressed',String(picks[index]===i));
   choice.append(el('b',i?'B':'A'),el('span',label));return choice;
 });
 show(nav,photo(id),el('h1',title),...options);
 let x,y;
 root.onpointerdown=e=>{x=e.clientX;y=e.clientY};
 root.onpointerup=e=>{
   if(x==null)return;
   const dx=e.clientX-x,dy=e.clientY-y;x=null;
   if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*2)choose(dx>0?1:0);
 };
 root.onpointercancel=()=>{x=null};
}
function choose(i){
 picks[index]=i;
 const next=questions.findIndex((_,j)=>j>index&&picks[j]==null);
 const gap=questions.findIndex((_,j)=>picks[j]==null);
 if(gap!==-1){index=next===-1?gap:next;question();return}
 root.onpointerdown=root.onpointerup=null;
 show(el('h1',token?'Tahminlerin hazır.':'10 cevabın hazır.'),
 el('p',token?'Gönderdikten sonra tahminlerini değiştiremezsin.':'Arkadaşların sadece kaç doğru yaptıklarını görecek. Tam puan alan biri tüm seçimlerini bilebilir.'),
 btn(token?'Puanımı gör':'Davet oluştur',()=>request(token?'play':'create'),'primary'),
 btn('Cevapları gözden geçir',review));
}
function review(){
 show(el('h1','Cevapları değiştir'),...questions.map(([id,title,a,b],i)=>btn(title+' '+[a,b][picks[i]],()=>{index=i;question()})),btn('Tamam',()=>choose(picks[index]),'primary'));
}
function result(){
 const {status,name,board,id,score,expires}=game;
 const owner=status==='owner',url=location.origin+own+'#'+id;
 show(el('h1',owner?'Beni ne kadar tanıyorsun?':name+' için tahminlerin'));
 if(owner){
   const msg='Beni en iyi kim tanıyor? 😄 10 cevabımdan kaçını tutturursun?';
   const copy=async()=>{
    try{await navigator.clipboard.writeText(url);notice.textContent='Bağlantı kopyalandı.'}
    catch{const field=el('input');field.readOnly=true;field.value=url;field.setAttribute('aria-label','Davet bağlantısı');root.prepend(field);field.select()}
   };
   root.append(el('p','Davetin '+new Date(expires).toLocaleDateString('tr-TR',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})+' tarihine kadar geçerli.'),
   link('WhatsApp’ta paylaş','https://wa.me/?text='+encodeURIComponent(msg+'\n'+url),'action primary'),
   btn('Bağlantıyı kopyala',copy));
   if(navigator.share)root.append(btn('Diğer uygulamalarda paylaş',async()=>{try{await navigator.share({text:msg,url})}catch(e){if(e.name!=='AbortError')await copy()}}));
 }else root.append(el('div',score+'/10','score'),link('Kendi testini oluştur',own,'action primary'));
 const head=el('div',undefined,'row');head.append(el('h2','Sıralama'),btn('Yenile',()=>request(),'quiet'));root.append(head);
 if(!board.length)root.append(el('p','İlk tahmin gelince burada görünecek.'));
 let rank=0;
 board.forEach((r,i)=>{
   if(!i||board[i-1].score!==r.score)rank=i+1;
   const row=el('div',undefined,'row rank'+(r.me?' mine':''));
   row.append(el('span',rank+'.'),el('strong',r.name+(r.me?' (sen)':'')),el('span',r.score+'/10'));root.append(row);
 });
 if(owner)root.append(btn('Testi kapat',()=>{if(confirm('Davet ve tüm puanlar silinsin mi?'))request('close')},'quiet'));
}
if(token&&!valid.test(token))unavailable();else request();
})();
