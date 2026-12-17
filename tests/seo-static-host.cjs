// A deliberately small local model of Cloudflare Pages static route matching.
// It is NOT a production/edge test. No requests leave localhost.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const types={'.html':'text/html; charset=utf-8','.xml':'application/xml','.txt':'text/plain','.css':'text/css','.js':'application/javascript','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.avif':'image/avif','.woff2':'font/woff2'};
async function startStaticHost(dist){
 const root=path.resolve(dist);
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  let pathname;try{pathname=decodeURIComponent(url.pathname)}catch{pathname='/.invalid-encoding';}
  const fileFor=p=>path.resolve(root,'.'+p);
  const exists=p=>{const f=fileFor(p);return f.startsWith(root+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile();};
  const send=(p,status)=>{
   res.writeHead(status,{'Content-Type':types[path.extname(p)]||'application/octet-stream','Referrer-Policy':'no-referrer'});
   res.end(fs.readFileSync(fileFor(p)));
  };
  const redirect=p=>{res.writeHead(301,{Location:p+url.search});res.end();};
  if(pathname.startsWith('/_')||pathname.includes('\\'))return send('/404.html',404);
  if(pathname.endsWith('/index.html')&&exists(pathname))return redirect(pathname.slice(0,-'index.html'.length));
  if(pathname.endsWith('.html')&&pathname!=='/404.html'&&exists(pathname))return redirect(pathname.slice(0,-5));
  if(pathname.endsWith('/')&&exists(pathname+'index.html'))return send(pathname+'index.html',200);
  if(!pathname.endsWith('/')&&exists(pathname+'/index.html'))return redirect(pathname+'/');
  if(exists(pathname))return send(pathname,200);
  if(!pathname.endsWith('/')&&exists(pathname+'.html'))return send(pathname+'.html',200);
  return send('/404.html',404);
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 return {origin:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(resolve=>server.close(resolve))};
}
module.exports={startStaticHost};
