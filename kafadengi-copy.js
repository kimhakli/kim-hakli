// Keep editorial provenance in the catalog; present the dilemma itself first.
(function(root){
 function displayStory(value){
  const text=String(value||'');
  // Older news-derived entries need neutral, hypothetical phrasing rather than factual claims.
  if(text.startsWith('12 Kasım tarihli haberde bu tutarın istendiği bildirildi;'))return 'Bir veli hediye bütçesini yüksek buluyor. Hediye zorunlu değil; mesleki tarafsızlık ve geçerli etik kurallar da korunmalı.';
  if(text.startsWith('Sosyal medyadaki görünüm tartışmalarından esinlenen örnek.'))return 'Bir fenomenin görünümündeki değişimi takipçileri sorguluyor.';
  if(text.startsWith('Bir kamuya açık kişinin gazeteciye verdiği cevap üzerine çıkan tartışmadan esinlenen örnek.'))return 'Bir röportajda bir kişinin gazeteciye verdiği cevabı duyduğunu düşün.';
  if(text.startsWith("Atlantik'teki bir katamaranın göçmenleri taşıyan tekneyle karşılaşmasını gösteren videodan esinlenen varsayımsal ikilem."))return 'Denizde yardıma ihtiyacı olan bir tekneyle karşılaştığını düşün. Yardım etmek ile kendi yolcularının güvenliği arasında kalıyorsun.';
  return text
   .replace(/^[^.!?\n]{0,220}(?:esinlenen (?:varsayımsal )?(?:örnek(?: olay)?|genel ikilem|kurgusal bir olay)|doğrulanmadığından örnek bir senaryo|Örnek olay)\s*:\s*/iu,'')
   .replace(/^[^.!?\n]{0,220}esinlenen örnek[;,][^.!?\n]{0,150}\.\s*/iu,'')
   .replace(/\s*(?:Senaryo kurgu|Konuşmanın tamamı bağımsız doğrulanmadı|Gerçek videonun tüm koşulları doğrulanmadı)\.\s*$/u,'')
   .replace(/; gerçek bir uygulama iddiası değil\.$/u,'.')
   .trim();
 }
 if(typeof module==='object'&&module.exports) module.exports={displayStory};
 else root.kdDisplayStory=displayStory;
})(typeof globalThis==='object'?globalThis:this);
