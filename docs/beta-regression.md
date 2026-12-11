# Beta regresyon testleri

`node scripts/test-beta.mjs` bağımlılık kurmadan temel katalog, hızlı tur, aşama eşikleri, paylaşım metinleri, sonuç kartı eşikleri, HTML ID referansları ve JavaScript sözdizimini denetler. Poster yerleşimi tahmini metin genişliğiyle kontrol edilir; gerçek canvas/font render testi değildir.

Ardından `node scripts/release-content.mjs --check` ile yayın sayfalarının güncel olduğunu kontrol et. Tarih ilerlediğinde `--write` çalıştırıp oluşan değişiklikleri incele.

Tarayıcı, DNS, e-posta, HTTPS ve gerçek Supabase REST uçtan uca testlerinin yerine geçmez. Testler mevcut kullanıcı verilerini değiştirmez.
