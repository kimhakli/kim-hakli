const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
function wrap(value,limit){
 const lines=[];let line='';
 for(const word of String(value).trim().split(/\s+/u)){
  if(Array.from(word).length>limit)throw Error('Unbreakable word in video');
  const next=line?line+' '+word:word;
  if(Array.from(next).length>limit){lines.push(line);line=word;}else line=next;
 }
 if(line)lines.push(line);
 return lines;
}
function eligible(c){
 try{return wrap(c.title,23).length<=4&&wrap("A "+c.a,33).length<=4&&wrap("B "+c.b,33).length<=4;}catch{return false;}
}
function renderVideo(c){
 if(!eligible(c))throw Error('Story cannot fit video safely');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kd-social-'));
 try{
  const scenes=JSON.parse(fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/const editorialCards=(.*);/)[1]);
  const stem=scenes[c.id]?.asset;
  if(stem&&!/^(?:story-\d+|kd-\d+-[a-z]+)$/.test(stem))throw Error('Unknown scene');
  const photo=path.join(__dirname,'../assets',stem?stem+'.webp':'social-cover.png');
  const filters=['scale=720:360:force_original_aspect_ratio=increase','crop=720:360','setsar=1','pad=720:1280:0:0:color=0x211932'];
  const file=(name,lines)=>{const p=path.join(dir,name+'.txt');fs.writeFileSync(p,lines.join('\n'));return p;};
  const box=(x,y,w,h,color,enable)=>filters.push('drawbox=x='+x+':y='+y+':w='+w+':h='+h+':color='+color+':t=fill'+(enable?":enable='"+enable+"'":''));
  const draw=(name,lines,x,y,size,color,bold=false,enable)=>filters.push('drawtext=fontfile='+(bold?BOLD:FONT)+':textfile='+file(name,lines)+':expansion=none:fontsize='+size+':fontcolor='+color+':x='+x+':y='+y+':line_spacing=8'+(enable?":enable='"+enable+"'":''));
  const from="gte(t,3)",end="gte(t,11)";
  // Keep all text away from TikTok's bottom controls and right-side overlay.
  box(0,62,274,62,'0x211932');
  draw('brand',['kafadengi.'],32,74,37,'white',true);
  draw('scene',['Temsili görsel'],36,378,20,'0xD2C9DF');
  draw('hook',['SEN OLSAN?'],414,376,22,'0xDAFF78',true);
  draw('title',wrap(c.title,23),36,425,36,'white',true);
  box(36,623,580,168,'0xFFAC95',from);
  draw('a',wrap('A  '+c.a,33),53,645,25,'0x211932',false,from);
  box(36,804,580,168,'0xC8B7FF',from);
  draw('b',wrap('B  '+c.b,33),53,826,25,'0x211932',false,from);
  draw('cta',['A mı, B mi?'],36,1002,31,'0xDAFF78',true,end);
  draw('link',['kafadengi.app'],36,1053,29,'white',true,end);
  const out=path.join(dir,'kafadengi-'+c.id+'.mp4');
  const r=spawnSync('ffmpeg',['-v','error','-y','-loop','1','-framerate','30','-i',photo,'-f','lavfi','-i','anullsrc=r=44100:cl=stereo','-vf',filters.join(','),'-t','15','-c:v','libx264','-preset','veryfast','-crf','23','-pix_fmt','yuv420p','-c:a','aac','-b:a','48k','-movflags','+faststart','-threads','2',out],{encoding:'utf8',timeout:120000});
  if(r.status!==0)throw Error('Video render failed: '+(r.stderr||'unknown').slice(0,300));
  const data=fs.readFileSync(out);if(data.length<10000||data.length>10000000)throw Error('Video size out of bounds');
  return data;
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
module.exports={wrap,eligible,renderVideo};
