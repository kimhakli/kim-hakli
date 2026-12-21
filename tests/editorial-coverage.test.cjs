// node tests/editorial-coverage.test.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const s=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const a=s.indexOf('const cases=['),b=s.indexOf('\n];',a),rows=new Function('return '+s.slice(a+12,b+2))();
const cards=JSON.parse(s.match(/const editorialCards=(\{[^\n]+\});/)[1]);
const {displayStory}=require('../kafadengi-copy.js');
const render=new Function('dilemmaSpotArt','categorySpot','dilemmaHeadline','kdDisplayStory',s.slice(s.indexOf('const editorialCards='),s.indexOf('function dilemmaHeadline(c){'))+'\nreturn editorialStory;')({},()=>'<rect/>',()=>'<h2>fallback</h2>',displayStory);
assert.equal(Object.keys(cards).length,rows.length);
let hidden=0,shown=0,photos=0;
for(const c of rows){const d=cards[c.id];assert.ok(d&&['chat','photo','poster'].includes(d.kind),'Missing '+c.id);assert.ok(d.heading&&d.context);const out=render(c);assert.ok(out.includes('class="story-title')&&out.includes('editorial-'+d.kind)&&!out.includes('fallback'));const normalize=v=>displayStory(v).normalize('NFKC').toLocaleLowerCase('tr').replace(/[\p{P}\p{S}\s]+/gu,' ').trim();const a=normalize(c.story),b=normalize(d.context);const has=!!a&&!(a===b||(' '+b+' ').includes(' '+a+' '));assert.equal(out.includes('Ayrıntılar'),has,'Details '+c.id);if(has)shown++;else hidden++;assert.ok(out.includes('kd-story-heading')&&!out.includes('kd-story-shade'),'Separate title '+c.id);if(d.asset){photos++;assert.ok(fs.existsSync(path.join(__dirname,'../assets',d.asset+'.webp')),'Missing '+d.asset);}if(d.kind==='chat'){assert.ok(d.messages.length>=2&&out.includes('Konuşma örneği'));}if(d.kind==='photo')assert.ok(out.includes('Temsili')||out.includes('temsili'));}
assert.ok(hidden>=10&&shown>0);assert.ok(photos>=7); console.log(rows.length+' editorial stories passed; '+hidden+' redundant details hidden; '+shown+' retained; '+photos+' story-specific photo cards');

// Freeze the illustrated archive migration independently of the daily publisher.
const archivePhotos=new Set();
const build=fs.readFileSync(path.join(__dirname,'../scripts/build-pages.cjs'),'utf8');
for(let id=1;id<=121;id++){
  const {asset,alt}=cards[id];
  assert.ok(asset && alt?.trim(),'Missing scene description '+id);
  assert.ok(!archivePhotos.has(asset),'Reused scene '+id);
  archivePhotos.add(asset);
  const file='assets/'+asset+'.webp';
  assert.ok(build.includes(file),'Public asset list missing '+file);
  assert.ok(render(rows.find(c=>c.id===id)).includes('src="/'+file+'"'),'Missing photo '+id);
}
console.log('PASS 121 individual photographs with alt text and public asset entries');
