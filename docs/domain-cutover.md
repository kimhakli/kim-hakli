# Kafadengi.tr — kontrollü domain geçişi

Alastyr kayıt durumu Aktif olmadan ve DNS yönetimi açılmadan canlı domain değiştirilmez. Bu belge hazırlık içindir; GitHub Pages ve Supabase yapılandırmaları henüz değiştirilmedi.

## Sıralama
1. Alastyr alan adı tescili ve DNS yönetiminin açıldığını doğrula. GitHub Pages özel domain doğrulaması (TXT) ile alan adının sahipliğini doğrula. DNS üzerinde kontrol sahibi olmadan CNAME dosyası ekleme.
2. GitHub Pages özel alan adı kafadengi.tr olarak ayarlanırken, GitHub'ın o tarihteki DNS talimatlarını uygula. Önceden çalışan GitHub Pages adresini korumaya yönelik yönlendirmeleri kontrol et.
3. Supabase Authentication URL Configuration: mevcut GitHub Pages adresi korunarak yeni HTTPS adresini izin verilen yönlendirmelere ekle. Site URL ancak yeni adresin doğrulaması tamamlandıktan sonra güncellensin. E-posta doğrulama ve şifre sıfırlama gerçek hesapla test edilsin.
4. Kök domain ve www, HTTPS, yönlendirmeler, sertifika kontrolü. GitHub Pages'in Enforce HTTPS seçeneği kullanılabilir hale geldikten sonra etkinleştir.
5. Yeni URL doğrulandığında içerik yayın aracı:
   `KAFADENGI_SITE_URL=https://kafadengi.tr/ node scripts/release-content.mjs --write`
   Aynı ortam değişkeniyle `--check` çalıştır. Bu işlem ana sayfanın canonical/OG/Twitter URL'lerini ve yayın tarihi gelmiş ikilemlerin sosyal önizleme sayfalarını aynı domaine taşır. Henüz yayınlanmamış içerikleri açmaz.
6. Değişiklikleri inceleyerek commit et. X/WhatsApp bağlantı önizlemelerini, doğrudan ikilem bağlantılarını ve Kafa Uyumu davetini iki ayrı tarayıcı oturumunda dene.

## Veri ve erişim
- Supabase proje kimliği, soru ID'leri, kullanıcı/oy kayıtları değişmeyecek.
- Misafir oturumları tarayıcının origin'ine bağlıdır; yeni domain eski misafir oturumunu otomatik devralmaz. Üyelik ve giriş testi tamamlanmadan geniş kitleye paylaşma; eski adresin yeni domaine otomatik yönlendirmesi başlamadan önce gerekli kullanıcıları bilgilendir.
- X ve diğer sosyal medya profillerini yeni HTTPS adresi çalıştığında değiştir.
- Ücretli hosting veya SSL paketi alma.
- Geri dönüş: eski URL ile yayın aracını tekrar çalıştırabilirsin; DNS/Pages/Auth yapılandırmaları ayrıca kontrollü geri alınır.

## Son kontroller
Eski ve yeni adres, e-posta yönlendirme, ilk oy ve yenileme, dört cevapta Pusulam, on cevapta davet, beta geri bildirim ve yönetici erişimi. Gerçek cihaz testi zorunlu.
