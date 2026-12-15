// Run the actual account handlers against a delayed session and no network.
const assert = require('node:assert/strict');
const html = require('node:fs').readFileSync('index.html','utf8');
(async()=>{
 const start=html.indexOf("const am=document.getElementById('accountModal')");
 const end=html.indexOf('</script>',start);
 assert.ok(start>=0 && end>start);
 const fields={};
 const me=id=>fields[id]??={value:'',textContent:'',addEventListener(){},checkValidity:()=>true};
 let release, notify, updates=0;
 const auth={
  getSession:()=>new Promise(resolve=>{release=resolve}),
  onAuthStateChange:fn=>{notify=fn},
  signOut:async()=>{throw new Error('private provider detail')},
  getUser:async()=>({data:{user:{id:'other',is_anonymous:true}}}),
  updateUser:async()=>{updates++;return {}}
 };
 const setup=new Function('document','db','me',`
 let accountIsMember=false,currentPortrait=null,accountBusy=false,ownVotesLoading=false,
 recoveryMode=false,authPromise=null,waitingForSession=false;
 const recoveryHash=new Map(),pendingVotes=new Set(),ensureAuth=async()=>'original';
 `+html.slice(start,end)+'\nresetAccountData=()=>{};');
 setup({getElementById:me},{auth},me);
 notify('SIGNED_OUT',null);
 release({data:{session:{user:{id:'old',email:'old@example.invalid',is_anonymous:false}}}});
 await Promise.resolve();
 assert.equal(me('accountOpen').textContent,'Giriş / Üyelik');
 assert.equal(me('accountStatus').textContent,'');
 await me('accountLogout').onclick();
 assert.equal(me('accountLogout').disabled,false);
 assert.match(me('accountMessage').textContent,/Tekrar deneyebilirsin/);
 auth.getSession=async()=>({data:{session:null}});
 me('accountEmail').value='test@example.invalid';
 await me('accountRegister').onclick();
 assert.equal(updates,0);
 console.log('PASS stale session, sign-out failure and changed guest identity');
})().catch(e=>{console.error(e);process.exitCode=1});
