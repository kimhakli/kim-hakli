// Run against the disposable CLI stack in kd-auth-mail.yml only.
const { createServer } = require('node:http');
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const assert = require('node:assert/strict');

const api = 'http://127.0.0.1:54321';
const site = 'http://127.0.0.1:3000';
const inbox = 'http://127.0.0.1:54324/api/v1';
const email = 'recovery-' + randomUUID() + '@example.com';
const key = process.env.ANON_KEY;
const password = () => randomUUID() + 'Aa9!';
let stage = 'configuration';

async function recoveryLink() {
  for (let attempt = 0; attempt < 30; attempt++) {
    const { messages } = await (await fetch(inbox + '/messages')).json();
    const mail = messages.find(m => m.To.some(to => to.Address === email));
    if (mail) {
      const message = await (await fetch(inbox + '/message/' + mail.ID)).json();
      const link = new URL(message.HTML.match(/href="([^"]+)"/i)[1].replaceAll('&amp;', '&'));
      assert.equal(link.origin, api);
      assert.equal(link.pathname, '/auth/v1/verify');
      assert.equal(link.searchParams.get('type'), 'recovery');
      assert.equal(link.searchParams.get('redirect_to'), site + '/');
      return link.href;
    }
    await delay(500);
  }
  throw Error('No recovery message');
}

async function run() {
  assert.ok(key);
  const html = readFileSync('index.html', 'utf8')
    .replace(/const SUPABASE_URL='[^']+';/, "const SUPABASE_URL='" + api + "';")
    .replace(/const SUPABASE_KEY='[^']+';/, "const SUPABASE_KEY='" + key + "';");
  assert.ok(html.includes("const SUPABASE_URL='" + api + "';"));
  stage = 'local signup';
  const signup = await fetch(api + '/auth/v1/signup', {
    method: 'POST', redirect: 'error',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: password() }),
  });
  assert.ok(signup.ok);
  const { user } = await signup.json();
  assert.ok(user?.email_confirmed_at);

  stage = 'open app';
  const browser = await chromium.launch();
  const server = createServer((request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(html);
  });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(3000, '127.0.0.1', resolve);
    });
    const context = await browser.newContext({ serviceWorkers: 'block' });
    context.setDefaultTimeout(15000);
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === api && url.pathname.startsWith('/auth/v1/')) return route.continue();
      if (url.origin === api && url.pathname.startsWith('/rest/v1/'))
        return route.fulfill({ json: [] });
      if (url.origin === site && url.pathname === '/')
        return route.continue();
      if (url.origin === site && url.pathname === '/kafadengi-theme.js')
        return route.fulfill({ path: 'kafadengi-theme.js' });
      if (url.href === 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2')
        return route.fulfill({ path: 'auth-client.js', contentType: 'application/javascript' });
      return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', error => console.log('Page error', error.name));
    page.on('response', response => {
      const url = new URL(response.url());
      if (url.origin === api) console.log(url.pathname, response.status());
    });
    await page.goto(site + '/?utm_source=fixture#ikilem-59');
    await page.waitForFunction(() => !ownVotesLoading);
    stage = 'request recovery from account dialog';
    await page.click('#accountOpen');
    await page.fill('#accountEmail', email);
    await page.click('#accountForgot');
    await page.getByText(/kayıtlı bir hesap varsa/).waitFor();
    stage = 'Mailpit delivery and callback URL';
    const link = await recoveryLink();
    console.log('PASS recovery email delivered to local Mailpit with clean callback');
    stage = 'follow recovery link';
    const redirect = await context.request.get(link, { maxRedirects: 0 });
    const callback = new URL(redirect.headers().location);
    assert.equal(callback.origin, site);
    assert.equal(new URLSearchParams(callback.hash.slice(1)).get('type'), 'recovery');
    await page.goto(callback.href);
    await page.waitForSelector('#accountNewPassword');
    assert.equal(new URL(page.url()).origin, site);
    assert.ok(!page.url().includes('access_token'));
    stage = 'update recovered account';
    const next = password();
    await page.fill('#accountNewPassword', next);
    await page.fill('#accountRepeatPassword', next);
    await page.click('#accountSavePassword');
    await page.getByText(/Şifren kaydedildi/).waitFor();
    await page.waitForFunction(() => !ownVotesLoading);
    await page.click('#accountLogout');
    await page.waitForSelector('#accountEmail');
    await page.waitForFunction(() => !ownVotesLoading);
    stage = 'sign in with updated password';
    await page.fill('#accountEmail', email);
    await page.fill('#accountPassword', next);
    await page.click('#accountLogin');
    await page.waitForSelector('#accountLogout');
    await page.getByText('Giriş başarılı.', { exact: true }).waitFor();
    const id = await page.evaluate(async () => (await db.auth.getUser()).data.user?.id);
    assert.equal(id, user.id);
    console.log('PASS recovery callback, password update, logout and same-account sign-in');
    stage = 'second tab signed in';
    const other = await context.newPage();
    await other.goto(site + '/');
    await other.waitForFunction(expected => roundOwner === expected && ownVotesReady, id);
    await other.evaluate(() => {
      for (const story of cases.filter(c => c.publishedAt <= publicationDay()).slice(0, 5))
        votesLocal[story.id] = { choice: 0, createdAt: new Date().toISOString() };
      buildProfile();
      openScreen('profilePanel');
    });
    await other.waitForSelector('#portraitPreview');
    stage = 'cross-tab sign-out';
    await page.click('#accountLogout');
    await other.waitForFunction(() => !currentPortrait && !myAnswerCount() && !portraitExports.size);
    await other.waitForFunction(previous => ownVotesReady && roundOwner && roundOwner !== previous, id);
    assert.equal(await other.locator('#portraitPreview').getAttribute('src'), null);
    assert.equal(await other.locator('#accountOpen').innerText(), 'Giriş / Üyelik');
    console.log('PASS second tab clears private portrait and switches to guest');
  } finally {
    server.close();
    await browser.close();
  }
}

// Browser errors can include the full callback URL. Never print credentials or tokens.
run().catch(error => {
  console.error('Recovery check failed during ' + stage + ' (' + error.name + ')');
  process.exitCode = 1;
});
