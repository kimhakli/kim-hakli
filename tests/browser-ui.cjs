// Run after node scripts/build-pages.cjs. All data stays in this browser context.
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { mock } = require('./browser-fixture.cjs');
const localOrigin = 'https://kafadengi.test';
async function intercept(page, origin = localOrigin, { realClient = false } = {}) {
  await page.route('**/*', (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
    if (url.hostname.endsWith('.supabase.co')) return route.fulfill({ status: 503, json: {} });
    if (req.method() !== 'GET') return route.abort();
    if (
      url.hostname === 'cdn.jsdelivr.net' &&
      url.pathname.startsWith('/npm/@supabase/supabase-js@') &&
      !realClient
    ) {
      return route.fulfill({ contentType: 'application/javascript', body: mock });
    }
    if (origin !== localOrigin) return route.continue();
    if (url.origin !== origin) return route.abort();
    return route.fulfill({
      path: path.join('dist', url.pathname === '/' ? 'index.html' : url.pathname),
    });
  });
}
async function scan(page) {
  if (!(await page.evaluate(() => !!window.axe)))
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  return page.evaluate(async () => {
    const { violations } = await axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.slice(0, 6).map((n) => ({ target: n.target, summary: n.failureSummary })),
    }));
  });
}
async function profile(page, number) {
  await page.evaluate((count) => {
    const ids = cases
      .filter((c) => c.publishedAt <= publicationDay())
      .slice(0, count)
      .map((c) => c.id);
    for (const id of ids)
      votesLocal[id] = { choice: count === 5 ? 2 : 0, createdAt: new Date().toISOString() };
    buildProfile();
    openScreen('profilePanel');
  }, number);
  await page.locator('.historical-peer').waitFor({ state: 'visible' });
  await page.locator('#portraitPreview').waitFor({ state: 'visible' });
  await page.waitForFunction(
    () =>
      !document.querySelector('#portraitShareStory').disabled &&
      !document.querySelector('#portraitSharePost').disabled,
  );
  await page.locator('#portraitPreview').evaluate((img) => img.decode());
}
async function checkHeadlines(page) {
  // Keep the actual card's measurements, fonts and specificity for each editorial template.
  const { total, clipped } = await page.evaluate(() => {
    const original = document.querySelector('#feed .quick-current .kd-immersive');
    const holder = original.parentElement;
    const clipped = [];
    let current = original;
    for (const story of cases) {
      const temp = document.createElement('template');
      temp.innerHTML = editorialStory(story);
      const content = temp.content.firstElementChild;
      current.replaceWith(content);
      current = content;
      const hero = current.querySelector('.kd-story-hero');
      const heading = current.querySelector('.story-title');
      const h = hero.getBoundingClientRect(),
        t = heading.getBoundingClientRect(),
        c = holder.getBoundingClientRect();
      if (
        !t.height ||
        t.top < h.top - 1 ||
        t.bottom > h.bottom + 1 ||
        t.left < h.left - 1 ||
        t.right > h.right + 1 ||
        h.left < c.left - 1 ||
        h.right > c.right + 1 ||
        heading.scrollWidth > heading.clientWidth + 1
      )
        clipped.push(story.id);
    }
    current.replaceWith(original);
    return { total: cases.length, clipped };
  });
  assert.deepEqual(clipped, [], 'clipped headlines');
  console.log('PASS', total, 'card headlines');
}
async function exercise(engine, width) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: width === 320 ? 568 : 844 },
      isMobile: true,
      hasTouch: true,
      colorScheme: 'light',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await intercept(page);
    let scans = 0;
    async function verify(label) {
      const metrics = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        innerWidth,
        document.documentElement.dataset.theme,
      ]);
      assert.equal(metrics[0], width, label + ' horizontal overflow');
      assert.equal(metrics[1], width, label + ' viewport');
      assert.equal(metrics[2], theme, label + ' theme');
      assert.deepEqual(await scan(page), [], label + ' accessibility');
      scans++;
    }
    let theme = 'light';
    await page.addInitScript(() => {
      window.testTotalsGate = new Promise((r) => (window.releaseTotals = r));
    });
    await page.goto(localOrigin);
    await page.waitForFunction(() => ownVotesReady);
    const details = page.locator('#feed .quick-current .editorial-original');
    await details.locator('summary').click();
    await page.evaluate(() => window.releaseTotals());
    await page.waitForFunction(() => backendOnline);
    assert.ok(await details.evaluate((e) => e.open), 'late totals collapsed an open story');
    await details.locator('summary').click();
    await verify('feed');
    await checkHeadlines(page);
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    await page.locator('#themeToggle').click();
    assert.equal(await page.locator('#themePreference').inputValue(), 'light');
    await page.reload();
    await page.waitForFunction(() => ownVotesReady);
    await page.evaluate(() => window.releaseTotals());
    await verify('light on dark OS');
    await page.locator('#themeToggle').click();
    theme = 'dark';
    await page.emulateMedia({ colorScheme: 'light' });
    await verify('dark on light OS');
    for (const [opener, id] of [
      ['accountOpen', 'accountModal'],
      ['openSubmit', 'modal'],
    ]) {
      const button = page.locator('#' + opener);
      await button.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog');
      await dialog.waitFor();
      assert.equal(await dialog.getAttribute('id'), id);
      assert.ok(await dialog.evaluate((e) => e.contains(document.activeElement) && e.matches(':modal')));
      await page.keyboard.press('Tab');
      assert.ok(await dialog.evaluate((e) => e.contains(document.activeElement)));
      await verify(id);
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      assert.ok(
        await button.evaluate((e) => e === document.activeElement),
        'focus returns to ' + opener,
      );
    }
    for (const dest of ['profilePanel', 'matchPanel', 'regionPanel', 'discoveryPanel']) {
      const nav = page.locator('nav [data-screen="' + dest + '"]').first();
      await nav.click();
      await page.locator('#' + dest).waitFor({ state: 'visible' });
      assert.equal(await nav.getAttribute('aria-current'), 'page');
      await verify(dest);
    }
    await page.goBack();
    assert.ok(await page.locator('#regionPanel').evaluate((e) => e.contains(document.activeElement)));
    await profile(page, 10);
    await verify('10 answers');
    await profile(page, 20);
    assert.ok((await page.locator('.peer-mini a').count()) > 0);
    await verify('collection');
    for (const name of ['gizlilik', 'iletisim', 'grup']) {
      await page.goto(localOrigin + '/' + name + '.html');
      if (name === 'grup') await page.locator('#start').waitFor({ state: 'visible' });
      await verify(name);
    }
    await page.locator('#groupName').fill('Deneme');
    await page.locator('#nickname').fill('Gezgin');
    for (const id of ['consent', 'adult']) await page.locator('#' + id).check();
    await page.locator('#begin').click();
    await page.locator('#choices button').first().click();
    await verify('group choices');
    await page.goto(localOrigin);
    await page.locator('#themePreference').selectOption('system');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    await page.waitForFunction(() => ownVotesReady);
    await page.evaluate(() => window.releaseTotals());
    const card = page.locator('#feed .quick-current');
    const answered = new Set();
    for (let n = 0; n < 5; n++) {
      const id = await card.getAttribute('id');
      assert.ok(!answered.has(id), 'repeated card ' + id);
      answered.add(id);
      await card
        .locator('.side.vote')
        .nth(n % 2)
        .tap();
      if (n < 4) {
        await page.waitForFunction((previous) => {
          const next = document.querySelector('#feed .quick-current');
          return next && next.id !== previous;
        }, id);
        assert.ok(await page.locator('#profilePanel').isHidden());
      }
      if (n === 1) {
        // Restore the same synthetic server-side answers in a new page load.
        const pending = await card.getAttribute('id');
        const saved = await page.evaluate(() => window.testVotes);
        assert.equal(saved.length, 2);
        await page.addInitScript((rows) => {
          window.savedTestVotes = rows;
        }, saved);
        await page.reload();
        await page.waitForFunction(() => ownVotesReady);
        await page.evaluate(() => window.releaseTotals());
        assert.equal(await card.getAttribute('id'), pending);
        assert.equal(await page.locator('#firstCardDots').getAttribute('aria-valuenow'), '2');
      }
    }
    await page.locator('#portraitPreview').waitFor({ state: 'visible' });
    await page.locator('#portraitPreview').evaluate((img) => img.decode());
    assert.equal(await page.evaluate(() => testVotes.length), 5);
    console.log('PASS five taps, reload after two, Pusula reveal');
    assert.deepEqual(errors, []);
    console.log(
      'PASS',
      engine.name(),
      width,
      scans,
      'scans, keyboard, history, explicit and system themes',
    );
  } finally {
    await browser.close();
  }
}
module.exports = { intercept, scan, profile, localOrigin };
if (require.main === module)
  (async () => {
    for (const engine of [webkit, chromium])
      for (const width of [320, 390]) await exercise(engine, width);
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
