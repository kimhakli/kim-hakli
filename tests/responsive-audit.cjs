// node scripts/build-pages.cjs && node tests/responsive-audit.cjs
// In Actions, use --live to wait for the exact Cloudflare revision before measuring.
const { chromium } = require('playwright');
const { intercept, scan, profile, localOrigin } = require('./browser-ui.cjs');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const assert = require('node:assert/strict');
const live = process.argv.includes('--live');
const origin = live ? 'https://kafadengi.app' : localOrigin;
const revision = (live ? process.env.GITHUB_SHA : require('../dist/version.json').revision)?.slice(
  0,
  12,
);
const widths = [320, 390, 768, 1440],
  themes = ['light', 'dark'];
const dir = 'screenshots';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForRelease() {
  assert.match(revision, /^[a-f0-9]{12}$/);
  if (!live) return;
  // Cloudflare deploys the generated dist tree, including SEO path rewrites.
  require('../scripts/build-pages.cjs').build(root);
  const files = [
    'kafadengi-theme.js',
    'kafadengi-ui.css',
    'assets/bricolage-grotesque-latin-standard-normal.woff2',
    'assets/bricolage-grotesque-latin-ext-standard-normal.woff2',
    'grup.html',
    'iletisim.html',
    'gizlilik.html',
    ...['balcony', 'cafe', 'flight', 'office'].map((name) => 'assets/' + name + '.webp'),
  ];
  const fetchFile = async (name) => {
    const route = name.endsWith('.html') ? name.slice(0, -5) : name;
    const r = await fetch(origin + '/' + route + '?check=' + revision + '-' + Date.now(), {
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
  for (let attempt = 0; attempt < 36; attempt++) {
    try {
      const { revision: actual } = JSON.parse(await fetchFile('version.json'));
      assert.equal(actual, revision);
      await Promise.all(
        files.map(async (name) => {
          const remote = await fetchFile(name),
            local = fs.readFileSync(path.join(root, 'dist', name));
          // Cloudflare injects its analytics script and rewrites email links in the body.
          if (name.endsWith('.html')) {
            assert.equal(
              remote.toString().split('</head>')[0],
              local.toString().split('</head>')[0],
              name + ' head differs',
            );
          } else assert.ok(remote.equals(local), name + ' differs from built output');
        }),
      );
      console.log('DEPLOYED', revision, 'verified theme assets, photos and secondary page heads');
      return;
    } catch (e) {
      console.log('Waiting for deployment', e.message);
      await sleep(5000);
    }
  }
  throw Error('Could not verify ' + revision);
}
function observe(theme) {
  localStorage.setItem('kafadengi_theme_v1', theme);
  window.testLoadGate = new Promise((resolve) => (window.releaseLoad = resolve));
  window.vitals = { lcp: 0, cls: 0, shifts: [] };
  // Sum every unexpected shift, including those outside the largest CLS session window.
  if (!PerformanceObserver.supportedEntryTypes.includes('layout-shift'))
    throw Error('Missing layout-shift API');
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()){
      window.vitals.lcp = e.startTime;
      window.vitals.lcpElement={tag:e.element?.tagName||'',id:e.element?.id||'',renderTime:e.renderTime,loadTime:e.loadTime};
    }
  }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      if (e.hadRecentInput) continue;
      window.vitals.cls += e.value;
      window.vitals.shifts.push({
        time: Math.round(e.startTime),
        value: e.value,
        sources: e.sources.map((s) => [
          s.node?.id || s.node?.className || s.node?.nodeName,
          s.previousRect.y,
          s.currentRect.y,
        ]),
      });
    }
  }).observe({ type: 'layout-shift', buffered: true });
}
async function audit(browser, theme, width, attempt) {
  const page = await browser.newPage({
    viewport: { width, height: 900 },
    isMobile: width < 500,
    hasTouch: width < 500,
    colorScheme: theme === 'light' ? 'dark' : 'light',
    serviceWorkers: 'block',
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const offline = attempt === 4,
    retry = attempt === 3;
  const feedTop = () => page.locator('#feed').evaluate((e) => e.getBoundingClientRect().top);
  try {
    await intercept(page, origin, { realClient: live && offline });
    await page.addInitScript(observe, theme);
    const response = await page.goto(origin + '/?audit=' + revision + '-' + Date.now(), {
      waitUntil: 'domcontentloaded',
    });
    assert.ok(response.ok());
    assert.ok((await page.locator('.beta-build').innerText()).endsWith(revision), 'stale HTML');
    await page.locator('#feed .quick-current').waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const loading = await feedTop();
    if (attempt === 2) await page.waitForTimeout(750);
    await page.evaluate((fail) => {
      window.failLoad = fail;
      window.releaseLoad();
    }, offline || retry);
    if (offline || retry) {
      await page.locator('#voteLoadRetry').waitFor();
      assert.ok(await page.locator('#feed .quick-current .side.vote').first().isDisabled());
      assert.ok(Math.abs((await feedTop()) - loading) < 2, 'retry moved feed');
      if (retry) {
        await page.evaluate(() => (window.failLoad = false));
        await page.locator('#voteLoadRetry').click();
      }
    }
    if (!offline) await page.waitForFunction(() => ownVotesReady);
    await page.waitForTimeout(1000);
    const accessibility = await scan(page);
    const result = await page.evaluate(() => {
      const visible = (e) =>
        e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
      const card = document.querySelector('#feed .quick-current');
      const hero = card.querySelector('.kd-story-hero'),
        title = card.querySelector('.story-title');
      const inside = (inner, outer) => {
        const a = inner.getBoundingClientRect(),
          b = outer.getBoundingClientRect();
        return (
          a.left >= b.left - 1 &&
          a.right <= b.right + 1 &&
          a.top >= b.top - 1 &&
          a.bottom <= b.bottom + 1
        );
      };
      return {
        theme: document.documentElement.dataset.theme,
        vitals: window.vitals,
        viewport: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        booted:
          !document.body.hasAttribute('data-kd-booting') &&
          document.getElementById('startupNotice').hidden,
        patches: [
          'kd-stable-boot',
          'kd-responsive-polish',
          'kd-accessibility-polish',
          'kd-contrast-final',
          'kd-premium-v1',
          'kd-premium-v2',
          'kd-premium-v3',
        ].every((id) => document.getElementById(id)),
        navTargets: [...document.querySelectorAll('.section-nav a')]
          .filter(visible)
          .map((e) => e.offsetHeight),
        buttons: [...card.querySelectorAll('.side.vote')]
          .filter(visible)
          .map((b) => ({ height: b.offsetHeight, disabled: b.disabled })),
        images: [...card.querySelectorAll('img')]
          .filter(visible)
          .map((e) => e.complete && e.naturalWidth > 0),
        headerHeight: document.querySelector('.header').offsetHeight,
        fontsReady: document.fonts.check('800 24px "Bricolage Grotesque"', 'İlk Pusulan'),
        fits: visible(title) && inside(title, hero) && inside(hero, card),
        retry: visible(document.getElementById('voteLoadRetry')),
      };
    });
    const delta = Math.abs((await feedTop()) - loading);
    if(result.vitals.lcp>2500){
      const timing=await page.evaluate(()=>{
        const n=performance.getEntriesByType('navigation')[0];
        return {navigation:n&&{responseStart:n.responseStart,responseEnd:n.responseEnd,domContentLoaded:n.domContentLoadedEventEnd,loadEnd:n.loadEventEnd},slowResources:performance.getEntriesByType('resource').sort((a,b)=>b.duration-a.duration).slice(0,8).map(r=>{const u=new URL(r.name);return {host:u.hostname,path:u.origin===location.origin?u.pathname:'(external)',type:r.initiatorType,start:Math.round(r.startTime),duration:Math.round(r.duration),bytes:r.transferSize};})};
      });
      console.log('LCP DETAIL',theme,width,attempt,JSON.stringify({element:result.vitals.lcpElement,...timing}));
    }
    console.log(
      'AUDIT',
      theme,
      width,
      attempt,
      JSON.stringify({ ...result, delta, errors, accessibility }),
    );
    const shot = (kind) =>
      page.screenshot({
        path: dir + '/' + kind + '-' + theme + '-' + width + '.png',
        fullPage: true,
        animations: 'disabled',
      });
    if (attempt === 5) await shot('live');
    await profile(page, attempt === 2 ? 10 : attempt === 3 ? 20 : 5);
    const profileAxe = await scan(page);
    console.log('PUSULA', theme, width, attempt, JSON.stringify(profileAxe));
    if (attempt === 5) await shot('pusula');
    assert.deepEqual(errors, []);
    assert.deepEqual(accessibility, []);
    assert.deepEqual(profileAxe, []);
    assert.equal(result.theme, theme);
    assert.ok(result.booted && result.patches && result.fits);
    assert.equal(result.retry, offline);
    assert.ok(result.headerHeight <= 70, 'header wrapped');
    assert.ok(result.fontsReady, 'heading font failed to load');
    assert.ok(delta < 2, 'vote progress moved the feed');
    assert.ok(result.vitals.lcp > 0 && result.vitals.cls < 0.1, 'startup vitals');
    assert.equal(result.viewport, width);
    assert.ok(result.scrollWidth <= width + 1);
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'Pusula overflow',
    );
    assert.equal(result.navTargets.length, 4);
    assert.ok(result.navTargets.every((h) => h >= 44));
    assert.equal(result.buttons.length, 2);
    assert.ok(result.buttons.every((b) => b.height >= 44 && b.disabled === offline));
    assert.ok(result.images.every(Boolean));
    return {cls:result.vitals.cls,lcp:result.vitals.lcp,theme,width,attempt};
  } finally {
    await page.close();
  }
}
(async () => {
  fs.mkdirSync(dir, { recursive: true });
  await waitForRelease();
  const browser = await chromium.launch();
  const cls = [],
    failed = [];
  try {
    for (const theme of themes)
      for (const width of widths)
        for (let i = 1; i <= 5; i++) {
          try {
            cls.push(await audit(browser, theme, width, i));
          } catch (e) {
            failed.push([theme, width, i]);
            console.error('FAIL', theme, width, i, e);
          }
        }
  } finally {
    await browser.close();
  }
  console.log(
    'RESULT',
    revision,
    cls.length,
    'passed, max unexpected shift sum',
    Math.max(...cls.map(v=>v.cls)),
    'failed',
    failed,
  );
  assert.equal(cls.length, 40);
  const lcp=cls.map(v=>v.lcp).sort((a,b)=>a-b);
  console.log('LAB LCP',JSON.stringify({p75:lcp[Math.ceil(lcp.length*.75)-1],max:lcp.at(-1),over2500:cls.filter(v=>v.lcp>2500)}));
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
