# Beta regresyon testleri

## Yayın öncesi

- `node scripts/test-beta.mjs` katalog, hızlı tur, kart eşikleri, paylaşım ve JavaScript denetimlerini çalıştırır.
- `for test in tests/*.test.cjs; do node "$test" || exit 1; done` çevrimdışı testleri çalıştırır.
- `node scripts/build-pages.cjs && node tests/release-check.cjs` Cloudflare çıktısındaki her bağlantıyı, yönlendirmeyi ve site haritasını doğrular. Tarihi gelmemiş ikilemlerin paylaşım sayfası olmamalı.
- Depodaki statik önizlemeleri ayrıca güncellemek için `node scripts/release-content.mjs --write` ve ardından `node scripts/release-content.mjs --check` çalıştır. Varsayılan adres https://kafadengi.app/.
- `index.html` değiştiğinde [yayın kontrolünü](../QUESTION-PUBLISHING.md) tamamla.

## Tarayıcı testleri

`npm install --no-save playwright@1.66.0 axe-core@4.14.1` ve `npx playwright install --with-deps chromium webkit` ile test ortamını hazırla. Önce Cloudflare çıktısını oluştur.

- `node tests/browser-journeys.cjs` iki yönde kaydırmayı, hatalı kayıt sonrası tekrar denemeyi, davetleri ve grup sonuçlarını dener.
- `node tests/browser-ui.cjs` Chromium ve WebKit ile 320 ve 390 pikselde klavye, odak, tema, kart başlıkları ve beş cevaplık ilk turu sınar.
- `node tests/responsive-audit.cjs` iki tema ve dört genişlikte beşer yüklemeyi ölçer. Her yüklemede akışı ve Pusula ekranını axe ile tarar. Beşinci yüklemedeki 16 görseli `screenshots/` dizinine kaydeder.

GitHub Actions canlı testi dağıtılan sürümü doğrular. Normal akışta sentetik cevaplar kullanır ve kesinti testinde Supabase isteklerini engeller. Gizlilik başvurusu iptal, bekleme, yinelenen başvuru ve hata durumları ile isteğe bağlı ölçümün varsayılan kapalı olması, tekilleştirilmesi ve sekmeler arası iptali de sentetik tarayıcıda sınanır. Gerçek oy kaydı, e-posta teslimi, ekran okuyucu ve telefonun paylaşım menüsü [beta pilotunda](beta-pilot.md) ayrıca denenmelidir.
