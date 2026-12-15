// Regression guard for the three reviewed Supabase Auth email templates.
// This checks the repository files, not the templates deployed in Supabase.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const templateDir = path.join(__dirname, '..', 'docs', 'auth-emails');
const action = '{{ .ConfirmationURL }}';
const templates = {
  'confirmation.html': ['E-posta adresini doğrula', 'E-postamı doğrula'],
  'recovery.html': ['Şifreni yenile', 'Şifremi yenile'],
  'email_change.html': ['E-posta değişikliğini onayla', 'Değişikliği onayla'],
};

// Deliberately narrow allowlist for these static, inline-styled email files.
function checkTemplate(html, heading, cta) {
  assert.match(html, /<!doctype html>\s*<html lang="tr">/i);
  assert.match(html, /<\/html>\s*$/i);
  assert.ok(html.includes('kafadengi.app'));
  assert.ok(html.toLocaleLowerCase('tr-TR').includes(heading.toLocaleLowerCase('tr-TR')));
  assert.ok(html.includes(cta));
  assert.deepEqual(html.match(/{{[\s\S]*?}}/g), [action]);
  assert.equal((html.match(/<a\b/gi) || []).length, 1);
  assert.deepEqual([...html.matchAll(/\bhref\s*=\s*["']([^"']*)["']/gi)].map(m => m[1]), [action]);
  assert.match(html, /<a\s+href="\{\{ \.ConfirmationURL \}\}"/);
  assert.doesNotMatch(html, /<(?:script|iframe|object|embed|img|form|input|link|meta|svg|video|audio)\b/i);
  assert.doesNotMatch(html, /\b(?:src|srcset|background|on\w+)\s*=|\burl\s*\(|@import|https?:\/\//i);
}

for (const [name, [heading, cta]] of Object.entries(templates)) {
  test(name + ': Turkish copy, single Supabase action and no external content', () => {
    checkTemplate(fs.readFileSync(path.join(templateDir, name), 'utf8'), heading, cta);
  });
}

const baseline = fs.readFileSync(path.join(templateDir, 'recovery.html'), 'utf8');
const [heading, cta] = templates['recovery.html'];
for (const [name, mutate] of [
  ['missing recovery action', html => html.replace(action, '')],
  ['duplicated action', html => html.replace(action, action + action)],
  ['external replacement', html => html.replace(action, 'https://example.invalid')],
  ['tracking image', html => html.replace('</body>', '<img src="https://example.invalid/pixel"></body>')],
  ['second link', html => html.replace('</body>', '<a href="https://example.invalid">extra</a></body>')],
]) {
  test('rejects ' + name, () => assert.throws(() => checkTemplate(mutate(baseline), heading, cta)));
}
