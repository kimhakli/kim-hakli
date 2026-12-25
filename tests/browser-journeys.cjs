const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  http = require('node:http'),
  path = require('node:path');
const root = process.cwd(),
  origin = 'http://127.0.0.1:8765';
const server = http.createServer((req, res) => {
  const p = path.resolve(root, '.' + new URL(req.url, origin).pathname.replace(/^\/$/, '/index.html'));
  if (!p.startsWith(root + path.sep) || !fs.existsSync(p) || !fs.statSync(p).isFile()) {
    res.writeHead(404);
    return res.end();
  }
  res.setHeader(
    'Content-Type',
    {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css',
      '.js': 'application/javascript',
      '.webp': 'image/webp',
      '.svg': 'image/svg+xml',
    }[path.extname(p)] || 'application/octet-stream',
  );
  fs.createReadStream(p).pipe(res);
});
const { mock } = require('./browser-fixture.cjs');
(async () => {
  await new Promise((r) => server.listen(8765, '127.0.0.1', r));
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      acceptDownloads: true,
    });
    await context.route('**/*', (r) => {
      const u = r.request().url();
      if (u.includes('cdn.jsdelivr.net/npm/@supabase/supabase-js'))
        return r.fulfill({ contentType: 'application/javascript', body: mock });
      if (u.startsWith(origin + '/')) return r.continue();
      return r.abort();
    });
    const page = await context.newPage();
    await page.goto(origin + '/');
    await page.waitForFunction(() => typeof ownVotesReady !== 'undefined' && ownVotesReady);
    await page.locator('#homeHow').click();
    assert.equal(await page.locator('#homeHow').getAttribute('aria-expanded'), 'true');
    await page.locator('#homeHow').click();
    await page.locator('#accountOpen').click();
    await page.locator('#accountClose').click();
    console.log('PASS home and account modal');
    await page.locator('#feed article.case').first().waitFor({state:'attached'});
    assert.equal(await page.locator('#feed article.case').first().locator('button.vote').count(),2);
    assert.equal(await page.locator('#feed button[data-v="2"], #feed button[data-v="3"]').count(),0);
    console.log('PASS A/B-only voting controls');
    await page.evaluate(() => {
      const ids = cases
        .filter((c) => c.publishedAt <= publicationDay())
        .slice(0, 4)
        .map((c) => c.id);
      for (const id of ids) votesLocal[id] = { choice: 2, createdAt: new Date().toISOString() };
      buildProfile();
      openScreen('profilePanel');
    });
    assert.equal(await page.locator('#portraitShareOpen').isVisible(), false);
    await page.evaluate(() => {
      const c = cases.find((c) => c.publishedAt <= publicationDay() && !votesLocal[c.id]);
      votesLocal[c.id] = { choice: 2, createdAt: new Date().toISOString() };
      buildProfile();
    });
    await page.locator('#portraitPeerSummary').waitFor({ state: 'visible' });
    assert.ok(await page.locator('#portraitPeerSummary').innerText());
    assert.equal(await page.locator('#portraitDetails').evaluate((e) => e.open), false);
    await page.locator('#portraitDetails summary').first().click();
    await page.locator('.historical-peer').waitFor({ state: 'visible' });
    assert.ok(await page.locator('.historical-peer').innerText());
    console.log('PASS Pusula 4/5 and visible historical companion');
    // Known, isolated saved decisions: ensure the profile chart is real and does not alter the portrait.
    const profileQuadrant=await page.evaluate(()=>{
      const original={...votesLocal};
      for(const id of Object.keys(votesLocal))delete votesLocal[id];
      for(let id=112;id<=121;id++)votesLocal[id]={choice:id%2,createdAt:new Date().toISOString()};
      buildProfile();
      const p=KDCompass.score(Object.entries(votesLocal).map(([id,v])=>({id:Number(id),choice:v.choice})));
      const actual=document.querySelector('#profileCompass .kd-compass-current')?.textContent;
      const count=document.querySelectorAll('#profileCompass .kd-compass-dot').length;
      for(const id of Object.keys(votesLocal))delete votesLocal[id];Object.assign(votesLocal,original);buildProfile();
      return {ready:p.ready,expected:KDCompass.region(p),actual,count};
    });
    assert.equal(profileQuadrant.ready,true);assert.equal(profileQuadrant.actual,profileQuadrant.expected);assert.equal(profileQuadrant.count,1);
    console.log('PASS profile quadrant from saved decisions while preserving existing portrait');

    await page.evaluate(() => startQuickRound({ fresh: true }));
    const card = page.locator('#feed .quick-current');
    await card.waitFor({ state: 'visible' });
    const b = await card.boundingBox();
    await page.mouse.move(b.x + b.width * 0.5, b.y + Math.min(100, b.height * 0.3));
    await page.mouse.down();
    await page.mouse.move(b.x + b.width * 0.5 + 12, b.y + Math.min(100, b.height * 0.3), { steps: 5 });
    await page.mouse.up();
    assert.equal(
      await page.evaluate(() => testCalls.filter((x) => x.table === 'secure_votes').length),
      0,
    );
    console.log('PASS short swipe does not vote');
    const cdp = await context.newCDPSession(page);
    async function swipe(direction = -1) {
      const target = page.locator('#feed .quick-current .kd-story-hero').first();
      await target.scrollIntoViewIfNeeded();
      const b = await target.boundingBox();
      assert.ok(b && b.width > 200);
      const x = Math.round(b.x + b.width * (direction === 1 ? 0.28 : 0.72)),
        y = Math.round(b.y + Math.min(b.height * 0.45, 70));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let i = 1; i <= 8; i++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x + direction * i * 17, y }],
        });
        await page.waitForTimeout(20);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    const beforeId = await card.getAttribute('id');
    await page.evaluate(() => {
      window.failVote = true;
    });
    await swipe();
    await page.waitForFunction(() => testCalls.filter((x) => x.table === 'secure_votes').length === 1);
    await page.locator('#feed .quick-current .vote-save-error').waitFor({ state: 'visible' });
    assert.equal(await card.getAttribute('id'), beforeId);
    assert.equal(await page.evaluate(() => testVotes.length), 0);
    console.log('PASS touch swipe network failure retains card');
    await page.evaluate(() => {
      window.failVote = false;
    });
    await swipe();
    await page.waitForFunction(() => testVotes.length === 1);
    assert.equal(await page.evaluate(() => testVotes[0].choice), 0);
    const continueButton = card.locator('[data-quick-continue]');
    await continueButton.waitFor({state:'visible'});
    await page.waitForTimeout(1000); // former auto-advance deadline has passed
    assert.equal(await card.getAttribute('id'), beforeId);
    assert.equal(await card.locator('.results.visible').isVisible(), true);
    await continueButton.click();
    await page.waitForFunction(
      (id) => document.querySelector('#feed .quick-current')?.id !== id,
      beforeId,
    );
    assert.equal(
      await page.evaluate(() => testCalls.filter((x) => x.table === 'secure_votes').length),
      2,
    );
    console.log('PASS touch swipe retry saves once, retains result and advances explicitly');
    async function checkSwipe(direction) {
      const id = await card.getAttribute('id');
      const count = await page.evaluate(() => testVotes.length);
      await swipe(direction);
      if(await page.evaluate(()=>period==='quick'&&!quickRound?.friendGoal)){
        await card.locator('[data-quick-continue]').waitFor({state:'visible'});
        assert.equal(await card.getAttribute('id'),id);
        await card.locator('[data-quick-continue]').click();
      }
      await page.waitForFunction((id) => document.querySelector('#feed .quick-current')?.id !== id, id);
      const saved = await page.evaluate(() => testVotes);
      assert.equal(saved.length, count + 1);
      assert.equal(saved.at(-1).story_id, Number(id.split('-')[1]));
      assert.equal(saved.at(-1).choice, direction === 1 ? 1 : 0);
    }
    await checkSwipe(1);
    console.log('PASS right swipe saves B and advances explicitly');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => {
      const ids = cases
        .filter((c) => c.publishedAt <= publicationDay() && !votesLocal[c.id])
        .slice(0, 10)
        .map((c) => c.id);
      matchReady = true;
      matchToken = '00000000-0000-4000-8000-000000000003';
      matchInvite = { status: 'pending', owner: false, question_ids: ids };
      openScreen('matchPanel');
      updateMatchUI();
    });
    await page.locator('#matchQuestions').click();
    await page.waitForFunction(
      () => period === 'invite' && document.querySelector('#feed .quick-current'),
    );
    await checkSwipe(-1);
    await checkSwipe(1);
    console.log('PASS both swipe directions in a friend invitation with reduced motion');
    await cdp.detach();

    await page.goto(origin + '/grup.html');
    await page.locator('#start').waitFor({ state: 'visible' });
    await page.locator('#groupName').fill('Synthetic group');
    await page.locator('#nickname').fill('Test member');
    await page.locator('#consent').check();
    await page.locator('#adult').check();
    await page.locator('#begin').click();
    assert.equal(await page.locator('#choices button').count(), 2);
    assert.equal(await page.locator('.hero').isVisible(),false,'group introduction must not repeat during the quiz');
    assert.ok(await page.locator('#editIdentity').isVisible(),'identity editing remains available');
    assert.ok((await page.locator('#choices button').first().boundingBox()).height>=44,'group answer touch target');

    assert.equal(await page.locator('#next').isDisabled(), true);
    for (let i = 0; i < 10; i++) {
      await page.locator('#choices button').first().click();
      await page.locator('#next').click();
    }
    await page.locator('#result').waitFor({ state: 'visible' });
    const calls = await page.evaluate(() => testCalls.filter((x) => x.args?.p_action === 'create'));
    assert.equal(calls.length, 1);
    assert.equal(calls[0].args.p_answers.length, 10);
    console.log('PASS group consent, ten answers and single creation');
    const groupCompass=page.locator('#groupCompass');
    await groupCompass.locator('.kd-compass-dot').waitFor({state:'visible'});
    assert.equal(await groupCompass.locator('.kd-compass-dot').count(),1);
    const peerCode=await page.evaluate(()=>KDCompass.encode(KDCompass.score(QUESTIONS.map(q=>({id:q.id,choice:1})),'T')));
    await groupCompass.locator('.kd-compass-compare summary').click();
    await groupCompass.locator('input[aria-label="Paylaşılan Pusula kodu"]').fill(peerCode);
    await groupCompass.getByRole('button',{name:'Ekle',exact:true}).click();
    assert.equal(await groupCompass.locator('.kd-compass-dot').count(),2);
    assert.match(await groupCompass.locator('.kd-compass-selected').innerText(),/Arkadaş 1/);
    assert.ok(await groupCompass.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    // Exercise the actual PNG button (without a network or real native share).
    await page.evaluate(()=>{Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.compassPayload=data;}});});
    await groupCompass.getByRole('button',{name:'Pusula kartını paylaş'}).click();
    await page.waitForFunction(()=>window.compassPayload?.files?.length===1);
    const image=await page.evaluate(async()=>{const f=window.compassPayload.files[0],b=await createImageBitmap(f);return [f.name,f.type,f.size,b.width,b.height,Object.keys(window.compassPayload)];});
    assert.equal(image[0],'kafadengi-pusulam.png');assert.equal(image[1],'image/png');assert.ok(image[2]>1000);assert.deepEqual(image.slice(3),[1080,1350,['files']]);
    console.log('PASS group quadrant, opt-in comparison, mobile layout and actual PNG share');

    const originalGroupHash=await page.evaluate(()=>location.hash);
    await page.evaluate(()=>{window.testShares=[];window.open=(u)=>{window.testShares.push(u);return null;};});
    await page.locator('#share').click();
    await page.locator('#backToGroups').click();
    await page.locator('#groups button').filter({hasText:'Synthetic group'}).click();
    await page.locator('#result').waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>location.hash), originalGroupHash);
    assert.equal(await groupCompass.locator('.kd-compass-dot').count(),1);
    await page.locator('#share').click();
    const shared=await page.evaluate(()=>({urls:window.testShares,creates:testCalls.filter(x=>x.args?.p_action==='create').length}));
    assert.equal(shared.urls.length,2);
    assert.equal(shared.urls[0],shared.urls[1]);
    assert.ok(decodeURIComponent(shared.urls[1]).includes(originalGroupHash));
    assert.equal(shared.creates,1);
    console.log('PASS group return, reselect and reshare exact invitation');
    await page.goto(origin + '/grup.html?test=invite#00000000-0000-4000-8000-000000000002');
    await page.locator('#join').waitFor({ state: 'visible' });
    await page.locator('#nickname').fill('Test member');
    await page.locator('#consent').check();
    await page.locator('#adult').check();
    await page.locator('#begin').click();
    for (let i = 0; i < 10; i++) {
      await page.locator('#choices button').first().click();
      await page.locator('#next').click();
    }
    await page.locator('#scoreArea').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#score').innerText(), '%80');
    await page.locator('#groupCardPreview').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#matrix tbody tr').count(), 3);
    console.log('PASS group invitation, result and PNG');
    const groupState = await page.evaluate(async () => {
      const previous = db.rpc;
      let release;
      db.rpc = () => new Promise(resolve => { release = resolve; });
      const pending = $('refresh').onclick();
      await Promise.resolve();
      if (!release) throw Error('Group refresh did not reach the fixture');
      const oldResult = current;
      window.testSignOut();
      release({data: oldResult, error: null});
      await pending;
      db.rpc = previous;
      return [location.hash, $('nickname').value, $('consent').checked, $('adult').checked,
        $('choices').childElementCount, $('resultName').textContent, $('score').textContent,
        $('matrix').childElementCount, $('personal').childElementCount, $('groupCardPreview').hasAttribute('src'),
        $('result').hidden, $('status').querySelector('button')?.textContent];
    });
    assert.deepEqual(groupState, ['', '', false, false, 0, '', '', 0, 0, false, true, 'Yenile']);
    assert.equal(await page.locator('#groupCompass').locator('.kd-compass-dot').count(),0);
    assert.equal(await page.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('kd_group_compass_v1:')).length),0);
    console.log('PASS delayed group refresh after sign-out');
    await page.goto(origin + '/');
    await page.waitForFunction(() => typeof ownVotesReady !== 'undefined' && ownVotesReady);
    await page.evaluate(() => {
      const ids = cases
        .filter((c) => c.publishedAt <= publicationDay())
        .slice(0, 10)
        .map((c) => c.id);
      matchReady = true;
      matchToken = '00000000-0000-4000-8000-000000000003';
      matchInvite = { status: 'pending', owner: false, question_ids: ids };
      for (const id of ids.slice(0, 9)) votesLocal[id] = { choice: 2 };
      openScreen('matchPanel');
      updateMatchUI();
    });
    assert.equal(await page.locator('#matchFinish').isDisabled(), true);
    await page.evaluate(() => {
      votesLocal[matchInvite.question_ids[9]] = { choice: 2 };
      updateMatchUI();
    });
    await page.locator('#matchFinish').click();
    await page.locator('#matchResult').waitFor({ state: 'visible' });
    await page
      .locator('#matchResult canvas[aria-label*="Aynı kafa"][aria-label*="80"]')
      .waitFor({ state: 'visible' });
    await page.locator('#matchResult > details > summary').click();
    assert.ok(
      (await page.locator('#matchResult .match-readable').innerText()).includes('8 aynı, 2 farklı'),
    );
    console.log('PASS match 9/10 gate and result');
    const matchCompass=page.locator('#matchResult .kd-compass');
    assert.equal(await matchCompass.locator('.kd-compass-dot').count(),0,'Legacy non-A/B answers must not create a point');
    const matchCode=await page.evaluate(()=>KDCompass.encode(KDCompass.score(Array.from({length:10},(_,i)=>({id:112+i,choice:i%2})))));
    await matchCompass.locator('.kd-compass-compare summary').click();
    await matchCompass.locator('input[aria-label="Paylaşılan Pusula kodu"]').fill(matchCode);
    await matchCompass.getByRole('button',{name:'Ekle',exact:true}).click();
    assert.equal(await matchCompass.locator('.kd-compass-dot').count(),1);
    assert.match(await matchCompass.locator('.kd-compass-selected').innerText(),/Arkadaş 1/);
    console.log('PASS friend code comparison without inferring missing private answers');

    const stale = await page.evaluate(async () => {
      matchHistoryRows = [{id: matchToken, status: 'completed', same_count: 8, created_at: new Date().toISOString()}];
      renderMatchHistory();
      let release;
      const previous = matchRPC;
      matchRPC = () => new Promise(resolve => { release = resolve; });
      const pending = document.querySelector('#matchHistoryList button').onclick();
      window.testSignOut();
      release({status: 'completed', same_count: 8, insights: {}});
      await pending;
      matchRPC = previous;
      const result = document.getElementById('matchResult');
      return [result.hidden, result.childElementCount, document.getElementById('matchHistoryList').childElementCount];
    });
    assert.deepEqual(stale, [true, 0, 0]);
    console.log('PASS late friend history result after sign-out');
    await context.close();
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  server.close();
  process.exitCode = 1;
});
