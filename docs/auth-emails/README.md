# Kafadengi — Türkçe kimlik doğrulama e-postaları

Supabase Dashboard → Authentication → Email Templates. Mevcut şablonları yedekle; yalnızca konu ve HTML gövdesini değiştir. Kimlik doğrulama ayarlarına dokunma.

- confirmation.html — Kafadengi | E-posta adresini doğrula
- recovery.html — Kafadengi | Şifreni yenile
- email_change.html — Kafadengi | E-posta değişikliğini onayla

Her HTML dosyası Supabase ConfirmationURL değişkenini korur. Canlı kayıt, şifre sıfırlama ve e-posta değişikliği akışları kontrollü test hesabıyla ayrıca doğrulanmalıdır. Bu dosyalar Cloudflare Pages yayın listesine dahil değildir. Gönderen adresi ve SMTP bu değişiklikle yapılandırılmaz.
