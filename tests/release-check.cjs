// Check the actual Cloudflare output after node scripts/build-pages.cjs.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { catalog, rootPublicHTML } = require('../scripts/build-pages.cjs');
const read = (name) => fs.readFileSync('dist/' + name, 'utf8');
const index = read('index.html');
const bootstrap=index.match(/<script id="kd-theme-bootstrap">\n([\s\S]*?)\n<\/script>/);
assert.ok(bootstrap,'Missing synchronous inline theme bootstrap');
assert.equal(bootstrap[1],fs.readFileSync('kafadengi-theme.js','utf8'));
assert.equal(index.includes('<script src="./kafadengi-theme.js"></script>'),false);
assert.ok(index.indexOf('id="kd-theme-bootstrap"')<index.indexOf('<title>'));
for(const page of ['gizlilik.html','iletisim.html','grup.html','tahmin.html'])assert.equal(read(page),rootPublicHTML(fs.readFileSync(page,'utf8')));
for(const asset of ['tahmin.js','tahmin.css'])assert.equal(read(asset),fs.readFileSync(asset,'utf8'));
console.log('PASS inline canonical theme without a home-page network dependency');
const stylesheet=index.match(/<style id="kd-ui-bootstrap">\n([\s\S]*?)\n<\/style>/);
assert.ok(stylesheet,'Missing inline shared stylesheet');
const originalCSS=fs.readFileSync('kafadengi-ui.css','utf8');
assert.equal(stylesheet[1],originalCSS.replace(/url\(\.\/assets\//g,'url(/assets/'));
assert.equal(read('kafadengi-ui.css'),originalCSS,'Shared CSS asset changed');
assert.doesNotMatch(index,/<link[^>]*href="[^"]*kafadengi-ui\.css"/i);
assert.ok(index.indexOf('id="kd-ui-bootstrap"')<index.indexOf('/* Editorial Pop:'));
for(const page of ['gizlilik.html','iletisim.html','grup.html'])assert.match(read(page),/kafadengi-ui\.css/);
console.log('PASS inline canonical homepage CSS at original cascade position; secondary CSS unchanged');
const headers=read('_headers').split('\n/assets/*')[0];
for(const expected of ['X-Content-Type-Options: nosniff','X-Frame-Options: DENY','Referrer-Policy: no-referrer','Permissions-Policy: camera=(), microphone=(), geolocation=()'])assert.ok(headers.includes(expected),expected);
for(const forbidden of ['admin.html','.git','.github','docs','scripts','tests','supabase','.env'])assert.ok(!fs.existsSync('dist/'+forbidden),'Unexpected public path: '+forbidden);
console.log('PASS static security headers and private-path exclusion');
const domain = 'https://kafadengi.app/';
const { date, revision } = JSON.parse(read('version.json'));
assert.ok(index.includes('Beta · ' + date + ' · ' + revision));
const stories = catalog(fs.readFileSync('index.html', 'utf8'));
const published = stories.filter((c) => c.publishedAt <= date);
const ids = published.map((c) => c.id);
const manifest = JSON.parse(index.match(/const previewStoryIds=new Set\((\[[\d,]+\])\);/)[1]);
assert.deepEqual(manifest, ids);
const sitemap = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
assert.deepEqual(sitemap, [domain, domain+'gizlilik', domain+'iletisim', ...ids.map((id) => domain + 'ikilem/' + id + '/')]);
assert.deepEqual(fs.readdirSync('dist/ikilem').sort(), ids.map(String).sort());
const scenes=JSON.parse(index.match(/const editorialCards=(.*);/)[1]);
for (const story of published) {
  const id = story.id,
    url = domain + 'ikilem/' + id + '/';
  const photo=scenes[id]?.asset ? "assets/"+scenes[id].asset+".webp" : "assets/social-cover.png";
  assert.ok(fs.existsSync("dist/"+photo));
  const html = read('ikilem/' + id + '/index.html');
  for (const tag of [
    '<link rel="canonical" href="' + url + '">',
    '<meta property="og:url" content="' + url + '">',
    '<meta property="og:image" content="' + domain + photo + '">',
    '<meta name="twitter:image" content="' + domain + photo + '">',
    'src="/' + photo + '"',
    'href="/#ikilem-' + id + '"',
  ])
    assert.ok(html.includes(tag), id + ' missing ' + tag);
  const source = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  let destination, cleaned;
  assert.doesNotMatch(html,/location\.(?:replace|assign)\(/);
  assert.doesNotMatch(html,/<meta[^>]*name="robots"[^>]*noindex/i);
  new Function('location', 'document', 'history', source)(
    { pathname:'/ikilem/'+id+'/',search: '?utm_source=whatsapp&email=discard&token=discard',hash:'#discard',replace:()=>assert.fail('Automatic navigation') },
    { querySelector: () => ({setAttribute:(_k,v)=>destination=v}) },
    { replaceState:(_a,_b,v)=>cleaned=v }
  );
  assert.equal(destination, '/?utm_source=whatsapp#ikilem-' + id);
  assert.equal(cleaned, '/ikilem/'+id+'/?utm_source=whatsapp');
}
console.log(
  'PASS',
  published.length,
  'indexable sharing pages and safe CTAs,',
  stories.length - ids.length,
  'future previews excluded',
);
