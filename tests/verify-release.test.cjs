const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {verifyRelease}=require('./verify-release.cjs');
const revision='96d041d964d6';
const root=path.resolve(__dirname,'..');
const headers={'x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer','permissions-policy':'camera=(), microphone=(), geolocation=()'};
function run(fault){
  return verifyRelease('https://fixture.invalid',revision,async url=>{
    let name=new URL(url).pathname.slice(1);
    assert.ok(!name.endsWith('.html'));
    if(name==='version.json')return Response.json({revision:fault==='old'?'aaaaaaaaaaaa':revision});
    if(!name.includes('.'))name+='.html';
    const file=fs.readFileSync(path.join(root,'dist',name));
    if(name.endsWith('.html')){
      const source=fs.readFileSync(path.join(root,name),'utf8');
      assert.notEqual(source.split('</head>')[0],file.toString().split('</head>')[0]);
      return new Response(fault==='legacy'?source:file,{headers:fault==='headers'?{}:headers});
    }
    return new Response(fault==='asset'?'bad':file);
  },1);
}
test('generated pages and exact assets pass',()=>run());
for(const fault of ['legacy','old','headers','asset'])test('reject '+fault,()=>assert.rejects(run(fault),/Could not verify/));
