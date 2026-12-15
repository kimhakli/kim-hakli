# Kafadengi — Türkçe kimlik doğrulama e-postaları

Supabase Dashboard → Authentication → Email Templates. Mevcut şablonları yedekle; yalnızca konu ve HTML gövdesini değiştir. Kimlik doğrulama ayarlarına dokunma.

- confirmation.html — Kafadengi | E-posta adresini doğrula
- recovery.html — Kafadengi | Şifreni yenile
- email_change.html — Kafadengi | E-posta değişikliğini onayla

Her HTML dosyası Supabase ConfirmationURL değişkenini korur. Canlı kayıt, şifre sıfırlama ve e-posta değişikliği akışları kontrollü test hesabıyla ayrıca doğrulanmalıdır. Bu dosyalar Cloudflare Pages yayın listesine dahil değildir. Gönderen adresi ve SMTP bu değişiklikle yapılandırılmaz.

## Ücretsiz SMTP — kontrollü aktivasyon (henüz canlı değil)

1. Resend hesabında Free planı, kullanılabilir domain alanını ve ortak gönderim kotasını kontrol et. Belgelenen ücretsiz sınır 100 e-posta/gün ve 3.000/ay; Sonhâli ile aynı hesap kullanılıyorsa ortak tüketimi izle. Ücretli plana veya otomatik ücretli aşım seçeneğine geçme.
2. Gönderim için yalnızca `auth.kafadengi.app` alt alanı önerilir. Resend → Domains ekranındaki doğrulama kayıtlarını Cloudflare DNS'e birebir ekle; değerleri tahmin etme. Mevcut ana alan MX/SPF/Email Routing ve Sonhâli kayıtlarını değiştirme. Gönderim alanının Verified olmasını bekle.
3. Resend'de açık ve tıklama takibini kapat: doğrulama/kurtarma bağlantıları yeniden yazılmamalı. Supabase'in [Resend entegrasyonu](https://supabase.com/partners/resend) varsa doğru projeyi ve yalnızca Kafadengi alanına yönelik gönderim erişimini onayla; aksi halde Kafadengi için alan kısıtlı Sending access anahtarı kullan. Anahtarı Sonhâli ile paylaşma; koda, GitHub'a, loglara veya sohbet mesajına koyma.
4. Supabase Dashboard → Authentication → SMTP Settings: önce mevcut gizli olmayan ayarları ve e-posta şablonlarını güvenli biçimde yedekle. Doğrulanmış alan için gönderen `Kafadengi <no-reply@auth.kafadengi.app>`, sunucu `smtp.resend.com`, TLS portu `465`, kullanıcı `resend`, parola ilgili API anahtarıdır. Yalnızca güvenli kontrol panelinde gir. Mevcut doğrulama zorunluluğu, güvenli e-posta değişikliği, oturum ve redirect kısıtlarını koru. Mevcut Site URL ve izinli kurtarma adreslerini canlı uygulama ile karşılaştır; kapsamı joker karakterle genişletme.
5. Kontrol panelinde üç Türkçe HTML şablonunu yukarıdaki konularla uygula. Şablonların kayıt, kurtarma ve e-posta değişikliği dışındaki Auth şablonlarına dokunma. SMTP'yi ancak DNS, anahtar ve güvenli bağlantı hazır olduğunda etkinleştir. Auth gönderim oranı sınırlarını gözden geçir; testte art arda gönderim/tetikleme yapma.
6. Beta kapısı: ekip üyesi olmayan, izinli bir test alıcısına gerçek kayıt e-postası; doğru Türkçe konu/gövde, SPF/DKIM doğrulama, güvenli callback, yeniden giriş, şifre kurtarma, yeni parola ile tekrar giriş ve e-posta değişikliği. Eski oturumların davranışını ve hatalı/süresi geçmiş bağlantıyı da gözlemle. E-posta adreslerini, token'ları ve parolaları rapora/GitHub'a yazma; yalnızca zaman ve sonuç kaydet. Test hesabını kimliği doğrulandıktan ve testler tamamlandıktan sonra kapsamı tek hesapla sınırlayarak temizle.
7. Teslimat hatası varsa kullanıcı kayıtlarını/oylarını değiştirme; önce SMTP kayıtlarını ve gönderim kotasını kontrol et. Eski ayarlara kontrollü dönüş gerekirse önceki şablonları geri yükle ve SMTP yapılandırmasını geri al; Supabase varsayılan göndericisinin ekip dışına gönderemediğini unutma. Doğrulanmamış canlı sürüme beta GO verme.

## Otomatik kontrol

`node --test tests/auth-email-templates.test.cjs` — depodaki üç şablon için Türkçe içerik, tek Supabase doğrulama bağlantısı ve izleme/harici içerik yasağı. Bozuk bağlantı ve takip pikseli örnekleriyle negatif kontroller de içerir. Bu test, Supabase'e yüklenen şablonları veya gerçek e-posta teslimatını doğrulamaz.

Kaynaklar: [Supabase özel SMTP](https://supabase.com/docs/guides/auth/auth-smtp), [Resend SMTP](https://resend.com/changelog/smtp-service), [ücretsiz plan](https://resend.com/pricing).
