# Kafadengi — Grubunla karşılaştır (tasarım, henüz yayında değil)

## Akış
- Karşılaştır ekranı: Arkadaşınla karşılaştır / Grubunla karşılaştır (önerilen ikinci seçenek).
- Grup oluşturucu, takma ad ve grup adı ile 10 yayımlanmış ikilemden değişmez bir set seçer; önce paylaşım onayı alınır.
- WhatsApp'a tek bir yüksek entropili davet bağlantısı; 7 gün, en fazla 20 katılımcı. Anonim Supabase oturumu kimlik sağlar, e-posta zorunlu değil.
- Her üye aynı 10 soruyu cevaplar, ayrı bir onay ile sonuçlara katılır. Üç tamamlayan kişi olmadan sonuç yok.
- Grup yüzdesi tüm farklı ikililerin aynı cevap oranının aritmetik ortalamasıdır; eğlence amaçlı, psikometrik ölçüm değildir.
- Mobilde önce grup skoru ve kişinin kendi karşılaştırmaları; 20x20 matris yerine kaydırılabilir/erişilebilir liste. Tüm ikili skorları yalnızca açıkça onaylayan üyelerle paylaş; grup skoru ve kendi skorları ile başlamak daha güvenli. Tekil cevaplar, açıklamalar, e-posta, bölge bilgisi gösterilmez. Küçük grup skorlarından bazı cevap ilişkileri çıkarılabilir, bunu katılım onayında açıkla.
- Takma adlar sunucuda doğrulanır, HTML olarak yorumlanmaz; kişi başına bir üyelik, grup başına sınırlı oluşturma hızı. Ayrılma ve grup silme; sonuçları tekrar hesapla. Bağlantı ile üyelik aynı yetki değildir; daveti bilen ancak katılmamış kişi sonuçları okuyamaz. Davet bağlantısını kamuya açık paylaşım kartına ekleme.
- İlk beta: 7 gün davet ve sonuç erişimi; belirlenen saklama süresi sonunda sunucu temizliği. Gizlilik metnini güncelle ve saklama/silme işlevini test et.
## Güvenlik ve yayın kapısı
Özel tablo şeması, RLS, tablo grant'leri ve üyelik kontrolü; anonim oturumlar da authenticated rolünde, auth.uid() ile yetki doğrulanmalı. API'de ham oylar bulunmamalı. Üyelik/katılım limitleri işlem içinde kilitlenmeli. Davet sızıntısı, farklı grup erişimi, aynı kişinin tekrar katılması, süre bitimi, ayrılma, eski sonuç, anonim oturum kaybı ve mobil WhatsApp dönüşü test edilmeli. Sunucu ve tarayıcı uçtan uca testi tamamlanmadan navigasyonda çalışan özellik olarak gösterme.
## Mevcut durum
Karşılaştır isim değişikliği; test amaçlı grup skoru referans modeli scripts/group-score.cjs. Canlı veritabanı veya grup API değişikliği yok.
