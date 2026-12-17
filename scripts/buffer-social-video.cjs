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
 try{return wrap(c.title,23).length<=4&&wrap(c.a,31).length<=4&&wrap(c.b,31).length<=4;}catch{return false;}
}
function renderVideo(c){
 if(!eligible(c))throw Error('Story cannot fit video safely');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kd-social-'));
 try{
  const filters=[];
  const file=(name,lines)=>{const p=path.join(dir,name+'.txt');fs.writeFileSync(p,lines.join('\n'));return p;};
  const box=(x,y,w,h,color,enable)=>filters.push('drawbox=x='+x+':y='+y+':w='+w+':h='+h+':color='+color+':t=fill'+(enable?":enable='"+enable+"'":''));
  const draw=(name,lines,x,y,size,color,bold=false,enable)=>filters.push('drawtext=fontfile='+(bold?BOLD:FONT)+':textfile='+file(name,lines)+':expansion=none:fontsize='+size+':fontcolor='+color+':x='+x+':y='+y+':line_spacing=8'+(enable?":enable='"+enable+"'":''));
  const from="gte(t,3)",end="gte(t,11)";
  // Keep all text away from TikTok's bottom controls and right-side overlay.
  box(0,0,720,1280,'0x302039');box(46,105,82,9,'0xD8EF83');
  draw('brand',['kafadengi.'],46,135,45,'0xFFF9F2',true);
  draw('hook',['SEN OLSAN?'],46,224,26,'0xD8EF83',true);
  draw('title',wrap(c.title,23),46,280,42,'0xFFFFFF',true);
  box(46,538,580,196,'0xFF9A85',from);draw('alabel',['A'],67,552,25,'0x302039',true,from);draw('a',wrap(c.a,31),67,591,26,'0x302039',false,from);
  box(46,750,580,196,'0xB9A5F6',from);draw('blabel',['B'],67,764,25,'0x302039',true,from);draw('b',wrap(c.b,31),67,803,26,'0x302039',false,from);
  draw('cta',['A mı, B mi?'],46,982,34,'0xD8EF83',true,end);
  draw('link',['kafadengi.app'],46,1034,31,'0xFFF9F2',true,end);
  const out=path.join(dir,'kafadengi-'+c.id+'.mp4');
  const r=spawnSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=0x302039:s=720x1280:r=30:d=15','-f','lavfi','-i','anullsrc=r=44100:cl=stereo','-vf',filters.join(','),'-t','15','-c:v','libx264','-preset','veryfast','-crf','23','-pix_fmt','yuv420p','-c:a','aac','-b:a','48k','-movflags','+faststart','-threads','2',out],{encoding:'utf8',timeout:120000});
  if(r.status!==0)throw Error('Video render failed: '+(r.stderr||'unknown').slice(0,300));
  const data=fs.readFileSync(out);if(data.length<10000||data.length>10000000)throw Error('Video size out of bounds');
  return data;
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
module.exports={wrap,eligible,renderVideo};
