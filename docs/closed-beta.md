# Kafadengi — Arkadaş çevresi beta yayın kontrolü

## Kapsam
Beta adresi https://kafadengi.app/
İlk tur: 5–10 güvendiğimiz kişi, 2–3 gün. Açık web adresidir; gerçek erişim kısıtlaması yoktur. Ücret ve premium yok. Öncelik üyelik zorunlu olmayan ikilemler, Pusulam, paylaşım, Kafa Uyumu ve geri bildirim. Dengini Bul yalnızca doğrulanmış 18+ üyeler içindir ve deneysel özellik olarak kalır.

## İlk paylaşım öncesi cihaz kontrolü
1. iPhone Safari ve/veya Android Chrome'da bağlantıyı aç, yeni gizli sekme ile misafir deneyimini dene.
2. Bir ikileme oy ver, sayfayı yenile, oyun aynı kaldığını kontrol et. Dört farklı soruyu daha cevapla. Beşinci cevaptan sonra ilk Pusula kartı açılmalı. Gerekirse geçmiş ikilemleri kullan.
3. A/B kaydırmayı, dikey kaydırmayı ve yanlışlıkla yapılan kısa hareketi dene.
4. Bir ikilemin bağlantısını kopyala; ikinci sekmede aynı soru açılmalı. Görsel kartı indir.
5. Ana sayfadaki Beta geri bildirimi formundan örnek bir mesaj gönder; başarı durumunu kontrol et.
6. Üyelik ve e-posta teslimatı ayrı test edilmeden test kullanıcılarını kayıt olmaya zorlamama. Doğrulanmış üye yoksa yönetici paneli de kullanılamaz; yetki yalnızca gerçek hesap kimliği doğrulandıktan sonra verilmeli.

## İçerik yayınları
Cloudflare her dağıtımda yayındaki soruların önizlemelerini üretir. Depodaki statik kopyalar için aşağıdaki komutlar kullanılabilir.

`node scripts/release-content.mjs --write`: İstanbul saatine göre yayını başlamış soruların statik önizleme sayfalarını ve bağlantı ID listesini günceller.
`node scripts/release-content.mjs --check`: katalog ve JS sözdizimi, bağlantı sayfaları; farklılıkta hata kodu döndürür.
Araç zamanlanmış değildir. İleri tarihli içerikler istemci kataloğunda yer alır; bu yayın tarihini uygulama içi kontrol eder, gizlilik sağlamaz. Yeni domain için KAFADENGI_SITE_URL değişkeni ve Auth ayarları ayrıca gerekir.

## Açık kalan lansman kapıları
- Gerçek cihazlarda Safari, Chrome ve WhatsApp içi tarayıcı testi.
- E-posta doğrulama/şifre sıfırlama teslimatı, kalıcı domain, yönetici yetkisi.
- KVKK veri sorumlusu iletişim bilgisi ve başvuruları sonuçlandırma süreci; geri bildirimlerin ve kullanıcı hikâyelerinin incelenmesi.
- Supabase güvenlik uyarılarının değerlendirilmesi ve kötüye kullanım kontrolleri.
- Açık lansman öncesi gerçek iki üyeli keşif ve moderasyon testi.

## Test verileri
Veritabanı testleri geçici hesaplar ve rollback kullanır. Mevcut kullanıcı oyları korunur. Beta geri bildirimi misafir hesabıyla gönderilebilir; panel yalnızca yetkili yöneticiye gösterir.
