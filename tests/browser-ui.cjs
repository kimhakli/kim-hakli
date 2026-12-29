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
    // The built public links now use Cloudflare's extensionless canonical routes.
    const file = /^\/(?:grup|gizlilik|iletisim)$/.test(url.pathname)
      ? url.pathname + '.html'
      : url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
    return route.fulfill({ path: path.join('dist', file) });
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
  await page.locator('#portraitPeerSummary').waitFor({ state: 'visible' });
  if (!(await page.locator('#portraitDetails').evaluate(el => el.open))) await page.locator('#portraitDetails summary').first().click();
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
  const { total, clipped, posterContrast, posterCount } = await page.evaluate(async () => {
    const original = document.querySelector('#feed .quick-current .kd-immersive');
    const holder = original.parentElement;
    const clipped = [], posterContrast = [];
    let posterCount = 0, chats = 0;
    let current = original;
    for (const story of cases) {
      const temp = document.createElement('template');
      temp.innerHTML = editorialStory(story);
      const content = temp.content.firstElementChild;
      current.replaceWith(content);
      current = content;
      const hero = current.querySelector('.kd-story-hero');
      const heading = current.querySelector('.story-title');
      if ([112,113,114].includes(story.id)) {
        const image = hero.querySelector('img.kd-full-photo');
        if (!image) throw Error('Missing photo '+story.id);
        image.loading='eager'; await image.decode();
        if (image.naturalWidth !== 900 || image.naturalHeight !== 600 || current.querySelector('.editorial-original')) throw Error('Photo or duplicate details regression '+story.id);
      }
      if (editorialCards[story.id]?.kind === 'chat') {
        chats++;
        const expected = editorialCards[story.id].messages;
        const bubbles = [...current.querySelectorAll('.editorial-message')];
        if (!expected.length || bubbles.length !== expected.length || bubbles.some((bubble, i) => {
          const rect = bubble.getBoundingClientRect(), card = holder.getBoundingClientRect();
          return bubble.closest('details') || !bubble.innerText.includes(expected[i]) ||
            !rect.height || rect.left < card.left - 1 || rect.right > card.right + 1 ||
            bubble.scrollWidth > bubble.clientWidth + 1 || bubble.scrollHeight > bubble.clientHeight + 1;
        })) throw Error('Missing, collapsed or clipped conversation on story ' + story.id);
      }
      // Check every poster even when a different daily card is selected.
      if (current.classList.contains('editorial-poster')) {
        posterCount++;
        const style = getComputedStyle(heading);
        const luminance = color => {const rgb=color.match(/\d+/g).slice(0,3).map(x=>Number(x)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];};
        const a=luminance(style.color),b=luminance(style.backgroundColor);
        if ((Math.max(a,b)+.05)/(Math.min(a,b)+.05)<4.5)
          posterContrast.push({ id: story.id, foreground: style.color, background: style.backgroundColor });
      }
      const h = hero.getBoundingClientRect(),
        t = heading.getBoundingClientRect(),
        c = holder.getBoundingClientRect();
      if (
        !t.height ||
        hero.contains(heading) ||
        t.bottom > h.top + 1 ||
        t.left < c.left - 1 ||
        t.right > c.right + 1 ||
        !h.height ||
        h.left < c.left - 1 ||
        h.right > c.right + 1 ||
        heading.scrollWidth > heading.clientWidth + 1
      )
        clipped.push(story.id);
    }
    if (!chats) throw Error('No conversation cards checked');
    current.replaceWith(original);
    return { total: cases.length, clipped, posterContrast, posterCount };
  });
  assert.deepEqual(clipped, [], 'clipped headlines');
  assert.ok(posterCount > 0, 'poster headline fixture exists');
  assert.deepEqual(posterContrast, [], 'poster title retains legible contrast in the current theme');
  console.log('PASS', total, 'card headlines outside unobstructed media');
}
// Exercise the account dialog with synthetic auth events. Never send email or store passwords.
async function checkRecovery(page, verify) {
  await page.goto(localOrigin + '/?utm_source=instagram#ikilem-59');
  await page.waitForFunction(() => ownVotesReady);
  await page.evaluate(() => window.releaseTotals());
  const message = page.locator('#accountMessage');
  await page.locator('#accountOpen').click();
  await page.locator('#accountEmail').fill('pilot@example.invalid');
  await page.locator('#accountForgot').click();
  assert.deepEqual(await page.evaluate(() => window.testResetTargets), [localOrigin + '/']);
  assert.match(await message.innerText(), /kayıtlı bir hesap varsa/);
  await page.locator('#accountPassword').fill('synthetic-login-only');
  await page.keyboard.press('Escape');
  await page.locator('#accountModal').waitFor({ state: 'hidden' });
  for (const id of ['accountEmail', 'accountPassword'])
    assert.equal(await page.locator('#' + id).inputValue(), '');
  await page.evaluate(() => window.testRecovery());
  await page.locator('#accountNewPassword').waitFor();
  await verify('recovery dialog');
  const save = page.locator('#accountSavePassword');
  const first = page.locator('#accountNewPassword');
  const repeat = page.locator('#accountRepeatPassword');
  await first.fill('cancel-only');
  await repeat.fill('cancel-only');
  await page.locator('#accountClose').click();
  await page.locator('#accountOpen').click();
  await page.locator('#accountLogout').waitFor();
  assert.equal(await first.inputValue(), '');
  assert.equal(await repeat.inputValue(), '');
  assert.equal(await page.locator('#accountRecovery').isVisible(), false);
  await page.locator('#accountMemberSettings').waitFor({state:'visible'});
  assert.equal(await page.locator('#accountMemberEmail').innerText(), 'pilot@example.invalid');
  assert.match(await page.locator('#accountVerification').innerText(), /E-posta doğrulandı/);
  for(const id of ['accountThemeSettings','accountRegionSettings','accountDiscoverySettings','accountUsageSettings','accountPrivacySettings']) assert.equal(await page.locator('#'+id).isVisible(), true);
  await page.locator('#accountPrivacySettings').click();
  assert.equal(await page.locator('#privacyRights').evaluate(el=>el.open), true);
  await page.locator('#accountOpen').click();
  await page.locator('#accountSetPassword').click();
  await first.fill('example-only-123');
  await repeat.fill('example-only-456');
  await save.click();
  assert.match(await message.innerText(), /aynı değil/);
  await repeat.fill('example-only-123');
  await page.evaluate(() => { window.testExpired = true; });
  await save.click();
  assert.match(await message.innerText(), /Tekrar deneyebilirsin/);
  assert.equal(await page.evaluate(() => window.testPasswordAttempts), 0);
  await page.evaluate(() => { window.testExpired = false; });
  await save.click();
  assert.match(await message.innerText(), /güçlü/);
  assert.equal(await save.isEnabled(), true);
  await first.fill('different-example-only-789');
  await repeat.fill('different-example-only-789');
  await save.click();
  await page.locator('#accountLogout').waitFor();
  assert.match(await message.innerText(), /Şifren kaydedildi/);
  assert.equal(await page.evaluate(() => window.testPasswordAttempts), 2);
  assert.equal(await first.inputValue(), '');
  assert.equal(await repeat.inputValue(), '');
  await verify('verified member dialog');
  await page.locator('#accountSetPassword').click();
  await first.fill('sign-out-only');
  await repeat.fill('sign-out-only');
  await page.evaluate(() => {
    window.testGetUserGate = new Promise((resolve) => { window.releaseTestGetUser = resolve; });
  });
  await save.click();
  assert.equal(await save.isDisabled(), true);
  await page.evaluate(() => {
    window.testSignOut();
    window.releaseTestGetUser();
  });
  await page.waitForFunction(() => !document.getElementById('accountSavePassword').disabled);
  assert.equal(await page.evaluate(() => window.testPasswordAttempts), 2);
  assert.equal(await message.innerText(), '');
  await page.locator('#accountEmail').waitFor();
  assert.equal(await first.inputValue(), '');
  assert.equal(await repeat.inputValue(), '');
  assert.equal(await page.locator('#accountLogout').isVisible(), false);
  assert.equal(await page.locator('#accountSetPassword').isVisible(), false);
  assert.equal(await page.locator('#accountStatus').innerText(), '');
  assert.equal(await page.locator('#accountMemberSettings').isVisible(), false);
  assert.equal(await page.locator('#accountMemberEmail').innerText(), '');
  await verify('signed out during recovery');
  console.log('PASS dialog dismissal, recovery cancellation and sign-out cleanup');
  console.log('PASS synthetic reset target, mismatch, expired session, rejection, retry and field clearing');
}
async function exercise(engine, width) {
  const browser = await engine.launch();
  try {
    const context = await browser.newContext({
      viewport: { width, height: width === 320 ? 568 : 844 },
      isMobile: true,
      hasTouch: true,
      colorScheme: 'light',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await intercept(page);
    // The home page must start and keep working even when the old theme URL and shared CSS are unavailable.
    let themeRequests = 0;
    const blockHomeTheme = route => {
      themeRequests++;
      return route.abort();
    };
    await page.route('**/kafadengi-theme.js', blockHomeTheme);
    let styleRequests = 0;
    const blockHomeCSS = route => { styleRequests++; return route.abort(); };
    await page.route('**/kafadengi-ui.css', blockHomeCSS);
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
      if(!sessionStorage.getItem('focus-load-checked')){
        sessionStorage.setItem('focus-load-checked','1');
        window.testLoadGate=new Promise(resolve=>{window.releaseFocusLoad=resolve;});
      }
    });
    await page.goto(localOrigin);
    await page.locator('#feed .quick-current').waitFor({state:'visible'});
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    const loadingY=await page.locator('#feed').evaluate(el=>el.getBoundingClientRect().top);
    await page.evaluate(()=>window.releaseFocusLoad());
    await page.waitForFunction(() => ownVotesReady);
    await page.locator('#quickFocusProgress').waitFor({state:'visible'});
    const readyY=await page.locator('#feed').evaluate(el=>el.getBoundingClientRect().top);
    assert.ok(Math.abs(readyY-loadingY)<2,'normal quick round must not move on vote load: '+loadingY+' → '+readyY);
    // Select a story with actual extra details if today's first question has no redundant disclosure.
    await page.evaluate(() => {
      if (!document.querySelector('#feed .quick-current .editorial-original')) {
        const story=cases.find(c=>c.publishedAt<=publicationDay()&&editorialHasDetails(kdDisplayStory(c.story),kdDisplayStory(editorialCards[c.id].context)));
        if (!story||!quickRound) throw Error('No detail-bearing test story');
        quickRound.ids=[story.id,...quickRound.ids.filter(id=>id!==story.id)]; render();
      }
    });
    const details = page.locator('#feed .quick-current .editorial-original');
    const disclosureCard=page.locator('#feed .quick-current');
    assert.equal(await disclosureCard.locator('.editorial-original,.case-source').count(), 1, 'one disclosure for original and sources');
    assert.ok(await details.evaluate(el=>!!(el.closest('.case-footer')&&el.closest('.case').querySelector('.sides').compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING)), 'details must follow the answers');
    const disclosure = await disclosureCard.evaluate(el=>{
      const c=cases.find(row=>row.id===Number(el.id.replace('ikilem-',''))) || cases.find(row=>el.querySelector('.story-title').textContent===editorialCards[row.id]?.heading);
      const links=el.querySelectorAll('.source-link');
      return {source:c?.sourceUrl||null,links:[...links].map(link=>link.getAttribute('href')),original:el.querySelector('.editorial-original>p')?.textContent};
    });
    assert.ok(disclosure.original, 'original story retained');
    if(disclosure.source) assert.deepEqual(disclosure.links,[disclosure.source], 'source kept in same disclosure');
    const optionMetrics=await disclosureCard.locator('.sides button').evaluateAll(buttons=>buttons.map(b=>({height:b.getBoundingClientRect().height,overflow:b.scrollWidth>b.clientWidth+1})));
    assert.ok(optionMetrics.every(b=>b.height>=44&&!b.overflow),'answer controls remain readable and touch-sized');
    if(width===320){
      const photo=disclosureCard.locator('.kd-story-hero.kd-story-photo');
      if(await photo.count())assert.ok((await photo.boundingBox()).height<=146,'short phone photo keeps room for answers');
    }
    await details.locator('summary').click();
    await page.evaluate(() => window.releaseTotals());
    await page.waitForFunction(() => backendOnline);
    assert.ok(await details.evaluate((e) => e.open), 'late totals collapsed an open story');
    await details.locator('summary').click();
    await verify('feed');
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--kd-page').trim()), '#f8f7f4');
    await checkHeadlines(page);
    // Neutral direct sharing is independent of the optional answer checkbox and consent.
    const directShare=page.locator('#feed .quick-current [data-friend-share]');
    await directShare.waitFor({state:'visible'});
    const directId=await directShare.evaluate(el=>Number(el.closest('.case').id.slice(7)));
    await page.evaluate(()=>{
      window.testFriendShares=[];window.testFriendBefore=JSON.stringify(votesLocal);
      window.testFriendNative=Object.getOwnPropertyDescriptor(navigator,'share');
      Object.defineProperty(navigator,'share',{configurable:true,value:async p=>window.testFriendShares.push(p)});
      document.querySelector('#feed .quick-current [data-include-choice]').checked=true;
    });
    await directShare.click();
    const direct=await page.evaluate(id=>({payload:window.testFriendShares[0],expected:dilemmaShareURL(cases.find(c=>c.id===id)),advanced:document.querySelector('#feed .quick-current [data-social-panel]').open,unchanged:JSON.stringify(votesLocal)===window.testFriendBefore,usage:testUsageWrites}),directId);
    assert.equal(direct.payload.url,direct.expected);
    assert.ok(!/tarafını seçtim|haksız buldum|eksik bilgi var/i.test(direct.payload.text),'No private answer in direct share');
    assert.equal(direct.advanced,false);assert.ok(direct.unchanged);assert.deepEqual(direct.usage,[]);
    await page.evaluate(()=>{if(window.testFriendNative)Object.defineProperty(navigator,'share',window.testFriendNative);else delete navigator.share;document.querySelector('#feed .quick-current [data-include-choice]').checked=false;});
    const options=page.locator('#feedOptions');
    if(!(await options.evaluate(e=>e.open)))await options.locator('summary').click();
    await options.locator('[data-period="all"]').click();
    const search=page.locator('#archiveSearch');
    await search.fill('#'+directId);
    assert.equal(await page.locator('#feed article.case').count(),1);
    assert.equal(await page.locator('#feed article.case').getAttribute('id'),'ikilem-'+directId);
    assert.equal(await search.evaluate(el=>document.activeElement===el),true,'Search keeps keyboard focus');
    await verify('archive search');
    await search.fill('zzzqxxnoresultzz');
    assert.equal(await page.locator('#feed article.case').count(),0);
    await page.locator('#empty').waitFor({state:'visible'});
    await search.fill('');
    assert.ok(await page.locator('#feed article.case').count()>1);
    await options.locator('[data-period="quick"]').click();
    assert.equal(await search.isVisible(),false);
    assert.equal(await search.inputValue(),'');
    if(await options.evaluate(e=>e.open))await options.locator('summary').click();
    await page.locator('#feed .quick-current').waitFor({state:'visible'});
    console.log('PASS neutral friend share, private answer isolation, archive search and quick round restored');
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
    assert.equal(themeRequests,0,'Home depends on external theme script');
    assert.equal(styleRequests,0,'Home depends on render-blocking external stylesheet');
    assert.equal(await page.locator('#kd-ui-bootstrap').count(),1);
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--kd-page').trim()), '#19191c');
    console.log('PASS no external shared CSS request in both themes', engine.name(), width);
    // Secondary pages still load the shared assets; remove only these scoped fault injections.
    await page.unroute('**/kafadengi-theme.js', blockHomeTheme);
    await page.unroute('**/kafadengi-ui.css', blockHomeCSS);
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
    assert.equal(await page.locator('#portraitQuickInvite').isVisible(), true);
    await verify('10 answers');
    await profile(page, 20);
    assert.ok((await page.locator('.peer-mini a').count()) > 0);
    await verify('collection');
    // Exercise the final historical collection boundary with two supported traits.
    for (const count of [34, 35]) {
      await page.evaluate((n) => {
        for (const id of Object.keys(votesLocal)) delete votesLocal[id];
        const rows = cases.filter(c => c.publishedAt <= publicationDay()).slice(0,n);
        if (rows.length !== n) throw Error('Not enough published cases');
        rows.forEach((c,i) => votesLocal[c.id] = {choice: i % 2 ? 3 : 2, createdAt: new Date().toISOString()});
        buildProfile();
        openScreen('profilePanel');
      }, count);
      assert.equal(await page.evaluate(() => currentPortrait.total), count);
      assert.equal(await page.locator('.peer-mini').count(), count === 34 ? 2 : 3);
      await verify('collection ' + count);
    }
    // Verify that the actual export models follow the visible privacy controls,
    // including the final state after a quick series of changes.
    await page.locator('#portraitShareOpen').click();
    await page.locator('.portrait-options summary').click();
    const peer = page.locator('#portraitIncludePeer'), values = page.locator('#portraitIncludeValues');
    await peer.check();
    await values.check();
    await page.locator('#portraitStyle').selectOption('night');
    await page.waitForFunction(() => ['story','post'].every(f => {
      const e = portraitExports.get(f);
      return e?.ready && e.model.peer && e.model.values.length > 0 && e.model.style === 'night';
    }));
    await peer.uncheck();
    await values.uncheck();
    await page.locator('#portraitStyle').selectOption('minimal');
    await page.waitForFunction(() => ['story','post'].every(f => {
      const e = portraitExports.get(f);
      return e?.ready && !e.model.peer && e.model.values.length === 0 && e.model.style === 'minimal';
    }));
    await verify('private portrait options');
    await page.locator('.portrait-options summary').click();
    console.log('PASS 34/35 collection boundary and both private export formats');
    // Keep the actual PNG and the page's share handlers, isolate the OS handoff.
    const handoffs = await page.evaluate(async () => {
      const calls = [], original = downloadPortraitCard;
      const previous = ['share','canShare'].map(k => Object.getOwnPropertyDescriptor(navigator,k));
      let mode = 'ok';
      try {
        Object.defineProperty(navigator,'canShare',{configurable:true,value:() => mode !== 'unsupported'});
        Object.defineProperty(navigator,'share',{configurable:true,value:async payload => {
          const file = payload.files[0];
          calls.push([mode,Object.keys(payload).join(','),file.type,file.size > 1000,
            file === portraitExports.get(mode === 'ok' ? 'story' : 'post').file]);
          if (mode === 'cancel') throw new DOMException('Cancelled','AbortError');
        }});
        downloadPortraitCard = e => calls.push(['download', e === portraitExports.get('post')]);
        await shareInstagramFormat('story');
        if (portraitShareCache !== portraitExports.get('story') ||
            document.getElementById('portraitPreview').src !== portraitShareCache.url)
          throw Error('Story preview and download must match the shared file');
        mode = 'cancel';
        await shareInstagramFormat('post');
        mode = 'unsupported';
        await shareInstagramFormat('post');
        return calls;
      } finally {
        downloadPortraitCard = original;
        ['share','canShare'].forEach((k,i) => {
          if (previous[i]) Object.defineProperty(navigator,k,previous[i]);
          else delete navigator[k];
        });
      }
    });
    assert.deepEqual(handoffs, [
      ['ok','files','image/png',true,true], ['cancel','files','image/png',true,true], ['download',true],
    ]);
    console.log('PASS private PNG handoff, cancellation without download and unsupported fallback');
    // Privacy and opt-in measurement use only the isolated fixture.
    const usage = page.locator('#usageConsent');
    await usage.locator('xpath=ancestor::details').locator('summary').click();
    assert.equal(await usage.isChecked(),false);
    await page.evaluate(()=>recordUsage('portrait_share'));
    assert.deepEqual(await page.evaluate(()=>testUsageWrites),[]);
    await usage.check();
    await page.waitForFunction(()=>testUsageWrites.includes('visit'));
    await page.evaluate(()=>recordUsage('portrait_share'));
    await page.evaluate(()=>recordUsage('portrait_share'));
    assert.equal(await page.evaluate(()=>testUsageWrites.filter(k=>k==='portrait_share').length),1);
    const second = await page.context().newPage();
    try {
      await intercept(second);
      await second.goto(localOrigin+'/gizlilik.html');
      await second.evaluate(()=>localStorage.setItem('kafadengi_optional_usage_v1','no'));
      await page.waitForFunction(()=>!document.getElementById('usageConsent').checked);
      await page.evaluate(()=>recordUsage('match_share'));
      assert.equal(await page.evaluate(()=>testUsageWrites.includes('match_share')),false);
    } finally {await second.close();}
    await page.locator('#privacyRights summary').click();
    const submit=page.locator('#privacySubmit'), refresh=page.locator('#privacyRefresh'), status=page.locator('#privacyStatus');
    await refresh.click();
    await status.getByText('Henüz başvurun yok.').waitFor();
    page.once('dialog',d=>d.dismiss());
    await submit.click();
    assert.equal(await page.evaluate(()=>testPrivacyRows.length),0);
    await page.evaluate(()=>{window.testPrivacyGate=new Promise(r=>window.releasePrivacy=r)});
    page.once('dialog',d=>d.accept());
    await submit.click();
    assert.ok(await submit.isDisabled());
    assert.ok(await refresh.isDisabled());
    await page.evaluate(()=>window.releasePrivacy());
    await page.locator('#privacyList li').first().waitFor();
    assert.equal(await page.locator('#privacyList li').count(),1);
    assert.match(await page.locator('#privacyList').innerText(),/Bekliyor/);
    page.once('dialog',d=>d.accept());
    await submit.click();
    await status.getByText('Bu türde açık bir başvurun zaten var.').waitFor();
    await page.locator('#privacyKind').selectOption('erase_history');
    await page.evaluate(()=>window.testPrivacyFailure=true);
    page.once('dialog',d=>d.accept());
    await submit.click();
    await status.getByText('Başvuru gönderilemedi. Tekrar dene.').waitFor();
    assert.equal(await page.evaluate(()=>testPrivacyRows.length),1);
    await verify('privacy rights and usage controls');
    const kind = page.locator('#privacyKind');
    await kind.selectOption('delete_account');
    let warning;
    page.once('dialog', d => { warning = d.message(); return d.dismiss(); });
    await submit.click();
    assert.match(warning, /Hesabın hemen silinmez/);
    assert.equal(await page.evaluate(() => testPrivacyRows.length), 1);
    page.once('dialog', d => d.accept());
    await submit.click();
    await status.getByText('Başvuru gönderilemedi. Tekrar dene.').waitFor();
    assert.equal(await kind.inputValue(), 'delete_account');
    await page.evaluate(() => {
      window.testPrivacyFailure = false;
      window.testPrivacyGate = new Promise(r => window.releasePrivacy = r);
    });
    page.once('dialog', d => d.accept());
    await submit.click();
    assert.ok(await kind.isDisabled());
    await page.evaluate(() => window.releasePrivacy());
    await page.locator('#privacyList li').filter({hasText:'Hesap silme · Bekliyor'}).waitFor();
    assert.equal(await kind.inputValue(), 'access');
    await kind.selectOption('delete_account');
    page.once('dialog', d => d.accept());
    await submit.click();
    await status.getByText('Bu türde açık bir başvurun zaten var.').waitFor();
    assert.equal(await page.evaluate(() => testPrivacyRows.length), 2);
    const cleared = await page.evaluate(() => {
      if (!currentPortrait || !portraitExports.size || !myAnswerCount()) throw Error('Missing private fixture');
      window.testSignOut();
      const preview = document.getElementById('portraitPreview');
      return [myAnswerCount(), currentPortrait, portraitExports.size, preview.hasAttribute('src'),
        preview.alt, roundOwner, ownVotesReady, document.querySelectorAll('.historical-peer').length];
    });
    assert.deepEqual(cleared, [0, null, 0, false, '', null, false, 0]);
    console.log('PASS remote sign-out clears votes, portrait, image metadata and export cache');
    assert.equal(await kind.inputValue(), 'access');
    assert.equal(await page.locator('#privacyList li').count(), 0);
    console.log('PASS deletion request cancel, error, retry, lock, duplicate and session reset');
    console.log('PASS consent default, deduplication, cross-tab opt-out, privacy cancel, pending, duplicate and retry');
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
    // Repeat secondary-page accessibility with a saved explicit light preference.
    await page.goto(localOrigin);
    await page.locator('#themePreference').selectOption('light');
    theme = 'light';
    for (const name of ['gizlilik', 'iletisim', 'grup']) {
      await page.goto(localOrigin + '/' + name + '.html');
      if (name === 'grup') await page.locator('#start').waitFor({ state: 'visible' });
      await verify(name + ' light');
    }
    await page.goto(localOrigin);
    await page.locator('#themePreference').selectOption('system');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    await page.waitForFunction(() => ownVotesReady);
    await page.evaluate(() => window.releaseTotals());
    const card = page.locator('#feed .quick-current');
    const answered = new Set();
    assert.equal(await page.evaluate(()=>quickRound.ids.length),10);
    assert.equal(await page.locator('#firstCardProgress').isVisible(),false);
    assert.equal(await page.locator('#nextAnswerGoal').isVisible(),false);
    assert.equal(await page.locator('#quickFocusMeter').getAttribute('value'),'0');
    const choices=await card.locator('.side.vote').all();
    const choiceBoxes=await Promise.all(choices.map(c=>c.boundingBox()));
    assert.ok(choiceBoxes[1].y>=choiceBoxes[0].y+choiceBoxes[0].height,'stacked mobile choices');
    assert.ok(choiceBoxes.every(b=>b.height>=48),'mobile touch targets');
    for (let n = 0; n < 5; n++) {
      const id = await card.getAttribute('id');
      assert.ok(!answered.has(id), 'repeated card ' + id);
      answered.add(id);
      await card
        .locator('.side.vote')
        .nth(n % 2)
        .tap();
      await card.locator('[data-quick-continue]').waitFor({state:'visible'});
      assert.equal(await card.getAttribute('id'),id);
      assert.equal(await page.locator('#quickFocusMeter').getAttribute('value'),String(n+1));
      assert.match(await card.locator('.kd-choice-insight').innerText(),/Bu kararın:/);
      if(n===0){
        await page.waitForTimeout(900);
        assert.equal(await card.getAttribute('id'),id);
        assert.equal(await card.locator('.results.visible').isVisible(),true);
      }
      if (n < 4) {
        await card.locator('[data-quick-continue]').click();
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
    await card.locator('[data-quick-profile]').click();
    await page.locator('#portraitPreview').waitFor({ state: 'visible' });
    await page.locator('#portraitPreview').evaluate((img) => img.decode());
    assert.equal(await page.evaluate(() => testVotes.length), 5);
    await page.locator('#portraitPeerSummary').waitFor({state:'visible'});
    assert.equal(await page.locator('#portraitDetails').evaluate(el=>el.open), false);
    assert.equal(await page.locator('#portraitIncludePeer').isChecked(), true);
    assert.equal(await page.locator('#portraitShareOpen').isVisible(), true);
    assert.equal(await page.locator('#portraitQuickContinue').isVisible(), true);
    assert.equal(await page.locator('#portraitQuickInvite').isVisible(), false);
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    assert.equal(await page.locator('#socialShare').isVisible(), false);
    const bounds = await page.locator('#portraitQuickContinue').boundingBox();
    assert.ok(bounds.y + bounds.height <= (await page.locator('.section-nav').boundingBox()).y, 'continue above navigation');
    await page.locator('#portraitShareOpen').click();
    assert.equal(await page.locator('#portraitShareOpen').getAttribute('aria-expanded'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#socialShare').isVisible(), false);
    await page.locator('#portraitShareOpen').click();

    assert.equal(await page.evaluate(()=>document.getElementById('portraitPeerSummary').textContent.includes(historicalPeer(currentPortrait)[0])), true);
    await page.waitForFunction(()=>['story','post'].every(f=>{const e=portraitExports.get(f);return e?.ready&&e.model.peer?.name===historicalPeer(currentPortrait)[0]}));
    const format = page.locator('#portraitFormat');
    assert.equal(await format.isVisible(), true);
    assert.equal(await page.locator('#copyPortraitCaption').isVisible(), true);
    for (const [value, height] of [['story', 1920], ['post', 1350]]) {
      await format.selectOption(value);
      await page.waitForFunction(expected => {
        const image = document.getElementById('portraitPreview');
        return image.complete && image.naturalWidth === 1080 && image.naturalHeight === expected &&
          portraitShareCache?.url === image.src;
      }, height);
    }
    const caption = await page.evaluate(async () => {
      const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
      try {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
        await document.getElementById('copyPortraitCaption').onclick();
        const text = document.getElementById('storyLinkStatus').textContent;
        return [text.includes(currentPortrait.title), text.includes(currentPortrait.quote),
          text.endsWith(publicShareURL()), !text.includes(roundOwner)];
      } finally {
        if (original) Object.defineProperty(navigator, 'clipboard', original);
        else delete navigator.clipboard;
      }
    });
    assert.deepEqual(caption, [true, true, true, true]);
    await verify('first card format and caption fallback');
    console.log('PASS five taps, reload after two, optional Pusula reveal, both PNG previews and caption fallback');
    // Finish the same ten-card round. Mock totals only in this isolated browser.
    await page.locator('#portraitQuickContinue').click();
    if(await card.locator('.results.visible').isVisible())await card.locator('[data-quick-continue]').click();
    for(let n=5;n<10;n++){
      const id=await card.getAttribute('id');
      assert.ok(!answered.has(id),'repeated story '+id);answered.add(id);
      const story_id=Number(id.slice(7));
      await page.evaluate(({story_id,n})=>{
        window.testVoteTotals=n===5?[{story_id,choice:0,total:6},{story_id,choice:1,total:4}]:n===6?[{story_id,choice:0,total:1}]:[];
        window.testTotalsFailure=n===7;
      },{story_id,n});
      await card.locator('.side.vote').first().tap();
      const proceed=card.locator('[data-quick-continue]');
      await proceed.waitFor({state:'visible'});
      assert.equal(await card.getAttribute('id'),id);
      const result=card.locator('.results.visible');
      if(n===5){assert.match(await result.innerText(),/60%/);assert.match(await result.innerText(),/40%/);assert.match(await result.innerText(),/10 topluluk oyu/);}
      if(n===6){assert.match(await result.innerText(),/100%/);assert.match(await result.innerText(),/1 topluluk oyu/);assert.doesNotMatch(await result.innerText(),/Çoğunluk/);}
      if(n===7){assert.match(await result.innerText(),/alınamıyor/);assert.equal(await result.locator('.bar').count(),0);}
      await proceed.click();
    }
    assert.equal(await page.evaluate(()=>testVotes.length),10);
    await page.locator('#quickRoundOutcome').waitFor({state:'visible'});
    assert.match(await page.locator('#quickRoundSummary').innerText(),/10 \/ 10/);
    const compass=page.locator('#roundCompass');
    const compassState=await page.evaluate(()=>{
      const entries=quickRound.ids.map(id=>({id,choice:votesLocal[id]?.choice}));
      const actual=KDCompass.score(entries);
      return {actual,code:KDCompass.encode(KDCompass.score(entries.map(e=>({...e,choice:1-e.choice}))))};
    });
    if(compassState.actual.ready){
      await compass.locator('.kd-compass-dot').waitFor({state:'visible'});
      assert.equal(await compass.locator('.kd-compass-dot').count(),1);
      assert.doesNotMatch(await compass.innerText(), /[+−-]100|Bireysel ↔ Ortak|Esnek ↔ İlkeli/);
      await compass.locator('.kd-compass-compare summary').click();
      await compass.locator('input[aria-label="Paylaşılan Pusula kodu"]').fill(compassState.code);
      await compass.locator('input.kd-compass-alias').fill('Test arkadaşı');
      await compass.getByRole('button',{name:'Ekle',exact:true}).click();
      assert.equal(await compass.locator('.kd-compass-dot').count(),2);
      assert.match(await compass.locator('.kd-compass-selected').innerText(),/Test arkadaşı/);
      const png=await page.evaluate(async()=>{
        const p=KDCompass.score(quickRound.ids.map(id=>({id,choice:votesLocal[id]?.choice})));
        const c=KDCompass.card(p),blob=await new Promise(r=>c.toBlob(r,'image/png'));
        return {w:c.width,h:c.height,size:blob.size};
      });
      assert.equal(png.w,1080);assert.equal(png.h,1350);assert.ok(png.size>1000);
      await compass.getByRole('button',{name:'Test arkadaşı kaldır'}).click();
      assert.equal(await compass.locator('.kd-compass-dot').count(),1);
      assert.ok(await compass.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      console.log('PASS actual round quadrant, friend code, mobile bounds and PNG');
    }else{
      assert.equal(await compass.locator('.kd-compass-dot').count(),0);
    }

    const resultImage=page.locator('#quickRoundImage');
    await resultImage.waitFor({state:'visible'});
    await resultImage.evaluate(img=>img.decode());
    assert.equal(await page.evaluate(()=>roundImageEntry.model.total),10);
    assert.equal(await page.evaluate(()=>roundImageEntry.model.peer),null);
    assert.ok(await page.evaluate(()=>roundImageEntry.blob.size>1000));
    assert.deepEqual(await resultImage.evaluate(img=>[img.naturalWidth,img.naturalHeight]),[1080,1350]);
    const imagePayload=await page.evaluate(async()=>{
      Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
      Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.roundCardPayload=data;}});
      await shareRoundImage();
      return {files:window.roundCardPayload.files.map(f=>({name:f.name,type:f.type,size:f.size})),keys:Object.keys(window.roundCardPayload)};
    });
    assert.deepEqual(imagePayload.keys,['files']);
    assert.equal(imagePayload.files[0].name,'kafadengi-10-karar.png');
    assert.equal(imagePayload.files[0].type,'image/png');
    assert.ok(imagePayload.files[0].size>1000);

    const payload=await page.evaluate(async()=>{
      window.roundShare=null;
      Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.roundShare=data;}});
      await shareQuickRound();
      return {shared:window.roundShare,owner:roundOwner,title:roundPortrait().title,usage:testUsageWrites};
    });
    assert.match(payload.shared.text,/10 ikilemi/);
    assert.ok(payload.shared.text.includes(payload.title));
    assert.equal(payload.shared.url,localOrigin+'/');
    assert.ok(!JSON.stringify(payload.shared).includes(payload.owner));
    assert.deepEqual(payload.usage,[]);
    await verify('ten answer result and share');
    console.log('PASS ten saved decisions, honest totals, low count, offline totals and token-free share');
    await checkRecovery(page, verify);
    const invite = await context.newPage();
    invite.setDefaultTimeout(8000);
    invite.on('pageerror', e => errors.push(e.message));
    await intercept(invite);
    const ids = await page.evaluate(() => cases.slice(0, 10).map(c => c.id));
    await invite.addInitScript(question_ids => {
      window.testInvite = { status: 'pending', owner: false, question_ids };
      window.savedTestVotes = question_ids.slice(0, Number(sessionStorage.getItem('answered') || 6))
        .map(story_id => ({story_id, choice: 0, created_at: '2026-01-01T12:00:00Z'}));
    }, ids);
    await invite.goto(localOrigin + '/#uyum=00000000-0000-4000-8000-000000000099');
    const resume = invite.locator('#matchQuestions');
    await resume.waitFor({state:'visible'});
    assert.match(await resume.innerText(), /4 ikilem/);
    await resume.click();
    const seventh = invite.locator('#feed .quick-current#ikilem-' + ids[6]);
    await seventh.waitFor({state:'visible'});
    const depth = await invite.evaluate(() => history.length);
    await invite.reload();
    await seventh.waitFor({state:'visible'});
    assert.equal(await invite.evaluate(() => history.length), depth);
    await invite.evaluate(() => sessionStorage.setItem('answered','10'));
    await invite.reload();
    await invite.locator('#matchFinish:enabled').waitFor({state:'visible'});
    assert.equal(await resume.isVisible(), false);
    assert.equal(await invite.evaluate(() => testCalls.some(c => c.name === 'kafa_story_finish')), false);
    await invite.close();
    console.log('PASS invitation resume across pages, reload and explicit finish');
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
async function galleryCheck() {
  const browser=await chromium.launch();
  try {
    for(const width of [390,1280,320]){
      const page=await browser.newPage({viewport:{width,height:width===320?568:844},reducedMotion:'reduce',serviceWorkers:'block'});
      await intercept(page);
      await page.goto(localOrigin);
      await page.waitForFunction(()=>ownVotesReady);
      await profile(page,5);
      await page.evaluate(()=>{document.querySelector('#portraitDetails').open=false;window.scrollTo({top:0,behavior:'instant'})});
      const img=await page.locator('#portraitPreview').boundingBox();
      const button=await page.locator('#portraitQuickContinue').boundingBox();
      console.log('Card geometry',width,img,button);
      if(process.env.GITHUB_HEAD_REF==='design/kartim-gallery-20261218'){
        const data=(await page.screenshot({type:'jpeg',quality:68})).toString('base64');
        for(let i=0;i<data.length;i+=6000)console.log('CARD-FIXTURE-'+width+' '+data.slice(i,i+6000));
      }
      assert.ok(width>=760?img.x+img.width<=button.x:img.y+img.height<=button.y);
      assert.ok(button.y+button.height<780);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      await page.close();
    }
  } finally {await browser.close()}
}
module.exports = { intercept, scan, profile, localOrigin, checkHeadlines };
if (require.main === module)
  (async () => {
    await galleryCheck();
    for (const engine of [webkit, chromium])
      for (const width of [320, 390]) await exercise(engine, width);
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
