const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {verifyRelease}=require('./verify-release.cjs');
const {rootPublicHTML}=require('../scripts/build-pages.cjs');
const revision='96d041d964d6';
const root=path.resolve(__dirname,'..');
const headers={'x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer','permissions-policy':'camera=(), microphone=(), geolocation=()'};
const legacyPage='grup.html';
const legacySource=fs.readFileSync(path.join(root,legacyPage),'utf8');
function run(fault){
  return verifyRelease('https://fixture.invalid',revision,async url=>{
    let name=new URL(url).pathname.slice(1);
    assert.ok(!name.endsWith('.html'));
    if(name==='version.json')return Response.json({revision:fault==='old'?'aaaaaaaaaaaa':revision});
    if(!name.includes('.'))name+='.html';
    const file=fs.readFileSync(path.join(root,'dist',name));
    if(name.endsWith('.html')){
      // A source page can already be canonical (e.g. tahmin.html); that is
      // valid. Only the deliberately stale, known rewritten page is different.
      const stale=fault==='legacy'&&name===legacyPage;
      return new Response(stale?legacySource:file,{headers:fault==='headers'&&name===legacyPage?{}:headers});
    }
    return new Response(fault==='asset'&&name==='kafadengi-theme.js'?'bad':file);
  },1);
}
test('generated pages and exact assets pass',()=>run());
test('reject legacy page head',async()=>{
  // Check the fault fixture outside the verifier so an assertion in the
  // mocked transport cannot accidentally satisfy the rejection test.
  assert.notEqual(legacySource.split('</head>')[0],rootPublicHTML(legacySource).split('</head>')[0]);
  await assert.rejects(run('legacy'),/Could not verify .*grup\.html head differs/);
});
test('reject wrong revision',()=>assert.rejects(run('old'),/Could not verify .*Expected values to be strictly equal/s));
test('reject missing headers',()=>assert.rejects(run('headers'),/Could not verify .*nosniff/s));
test('reject wrong asset bytes',()=>assert.rejects(run('asset'),/Could not verify .*kafadengi-theme\.js differs from build/));
