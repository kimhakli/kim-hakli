const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
// Compare against the generated Pages output, including canonical SEO rewrites.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function verifyRelease(origin,revision,fetch,attempts=36) {
  assert.match(revision, /^[a-f0-9]{12}$/);
  const root = path.resolve(__dirname, '..');
  require('../scripts/build-pages.cjs').build(root);
  const photos = fs.readdirSync(path.join(root,'dist','assets'))
    .filter(name=>/^(?:story-|kd-)\S+\.webp$/.test(name))
    .map(name=>'assets/'+name);
  const files = [
    ...photos,
    'kafadengi-theme.js',
    'kafadengi-ui.css',
    'assets/bricolage-grotesque-latin-standard-normal.woff2',
    'assets/bricolage-grotesque-latin-ext-standard-normal.woff2',
    'grup.html',
    'tahmin.html','tahmin.css','tahmin.js',
    'iletisim.html',
    'gizlilik.html',
    ...['balcony', 'cafe', 'flight', 'office'].map((name) => 'assets/' + name + '.webp'),
  ];
  const fetchFile = async (name) => {
    const r = await fetch(origin + '/' + name.replace(/\.html$/, '') + '?check=' + revision + '-' + Date.now(), {
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) throw Error(name + ' HTTP ' + r.status);
    if(name.endsWith('.html')){
      assert.equal(r.headers.get('x-content-type-options'),'nosniff');
      assert.equal(r.headers.get('x-frame-options')?.toUpperCase(),'DENY');
      assert.equal(r.headers.get('referrer-policy'),'no-referrer');
      const policy=r.headers.get('permissions-policy')||'';
      for(const feature of ['camera','microphone','geolocation'])assert.match(policy,new RegExp(feature+'\\s*=\\s*\\(\\s*\\)'));
    }
    return Buffer.from(await r.arrayBuffer());
  };
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const { revision: actual } = JSON.parse(await fetchFile('version.json'));
      assert.equal(actual, revision);
      for(let offset=0;offset<files.length;offset+=6) await Promise.all(
        files.slice(offset,offset+6).map(async (name) => {
          const remote = await fetchFile(name),
            local = fs.readFileSync(path.join(root,'dist',name));
          // Cloudflare injects its analytics script and rewrites email links in the body.
          if (name.endsWith('.html')) {
            assert.equal(
              remote.toString().split('</head>')[0],
              local.toString().split('</head>')[0],
              name + ' head differs',
            );
          } else assert.ok(remote.equals(local), name + ' differs from build');
        }),
      );
      console.log('DEPLOYED', revision, 'verified theme assets, photos and secondary page heads', photos.length, 'editorial WebPs matched byte for byte');
      return;
    } catch (e) {
      console.log('Waiting for deployment', e.message);
      if (attempt + 1 === attempts) throw Error('Could not verify ' + revision + ': ' + e.message, {cause:e});
      await sleep(5000);
    }
  }
  throw Error('Could not verify ' + revision);
}
module.exports = {verifyRelease};
