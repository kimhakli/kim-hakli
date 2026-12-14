// Check the actual Cloudflare output after node scripts/build-pages.cjs.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { catalog } = require('../scripts/build-pages.cjs');
const read = (name) => fs.readFileSync('dist/' + name, 'utf8');
const index = read('index.html');
const domain = 'https://kafadengi.app/';
const { date, revision } = JSON.parse(read('version.json'));
assert.ok(index.includes('Beta · ' + date + ' · ' + revision));
const stories = catalog(fs.readFileSync('index.html', 'utf8'));
const published = stories.filter((c) => c.publishedAt <= date);
const ids = published.map((c) => c.id);
const manifest = JSON.parse(index.match(/const previewStoryIds=new Set\((\[[\d,]+\])\);/)[1]);
assert.deepEqual(manifest, ids);
const sitemap = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
assert.deepEqual(sitemap, [domain, ...ids.map((id) => domain + 'ikilem/' + id + '/')]);
assert.deepEqual(fs.readdirSync('dist/ikilem').sort(), ids.map(String).sort());
for (const story of published) {
  const id = story.id,
    url = domain + 'ikilem/' + id + '/';
  const html = read('ikilem/' + id + '/index.html');
  for (const tag of [
    '<link rel="canonical" href="' + url + '">',
    '<meta property="og:url" content="' + url + '">',
    '<meta property="og:image" content="' + domain + 'assets/social-cover.png">',
    'href="../../#ikilem-' + id + '"',
  ])
    assert.ok(html.includes(tag), id + ' missing ' + tag);
  const source = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  let destination;
  new Function('location', 'document', source)(
    { search: '?utm_source=whatsapp&email=discard&token=discard', replace: (v) => (destination = v) },
    { querySelector: () => null },
  );
  assert.equal(destination, '../../?utm_source=whatsapp#ikilem-' + id);
}
console.log(
  'PASS',
  published.length,
  'sharing pages and redirects,',
  stories.length - ids.length,
  'future previews excluded',
);
