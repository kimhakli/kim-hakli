# Pusulam paylaşım kartları

4 geçerli cevaptan sonra Pusulam ekranında kart oluşturma düğmesi açılır. Kart, mevcut portre algoritmasının sonucunu kullanır; algoritma, soru/oy verileri ve üyelik eşikleri değiştirilmedi.

- 1080×1920 Hikâye ve 1080×1350 Gönderi seçenekleri.
- Oluşturulan PNG'nin gerçek önizlemesi; indirme ve desteklenen cihazlarda dosya paylaşımı.
- Öne çıkan en fazla üç değer, gerçek cevap payı (yuvarlanmış yüzde). Tarihten fikirdaş tematik ve eğlenceli bir eşleşmedir; bilimsel kişilik benzerliği değildir.
- Değerler ve fikirdaş bağımsız olarak kaldırılabilir. Kart yalnızca portre başlığı, kısa yorum, aşama, cevap sayısı, seçili alanlar ve genel site adresinden oluşur. İsim/e-posta, kullanıcı kimliği, tek tek cevaplar ve notlar eklenmez. Metin paylaşımı yalnızca portre başlığı ve cevap sayısı içerir.
- Kart hazırlanırken eski önizleme kaldırılır ve indirme devre dışı kalır. Eski hesap veya önceki seçimlere ait asenkron görsel sonucu kullanılamaz.

## Doğrulama
`node scripts/test-beta.mjs`: tek ve ikili değer başlıkları, iki eşitlik senaryosu, iki biçim ve dört gizlilik kombinasyonu (528), yüzde hesaplamaları ve tahmini metin yerleşimi. Gerçek Canvas font ölçümü, iOS paylaşım menüsü ve Instagram yerleşimi ayrıca cihaz üzerinde kontrol edilmeli.
