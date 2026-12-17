// Keep editorial provenance in the catalog; present the dilemma itself first.
(function(root){
 function displayStory(value){
  return String(value||'')
   .replace(/^[^.!?\n]{0,220}(?:esinlenen (?:varsayımsal )?(?:örnek(?: olay)?|genel ikilem|kurgusal bir olay)|doğrulanmadığından örnek bir senaryo|Örnek olay)\s*:\s*/iu,'')
   .replace(/^[^.!?\n]{0,220}esinlenen örnek[;,][^.!?\n]{0,150}\.\s*/iu,'')
   .replace(/\s*(?:Senaryo kurgu|Konuşmanın tamamı bağımsız doğrulanmadı|Gerçek videonun tüm koşulları doğrulanmadı)\.\s*$/u,'')
   .trim();
 }
 if(typeof module==='object'&&module.exports) module.exports={displayStory};
 else root.kdDisplayStory=displayStory;
})(typeof globalThis==='object'?globalThis:this);
