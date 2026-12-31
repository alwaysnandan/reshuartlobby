// Tiny static file server for local preview: `node serve.js` then open http://localhost:5057
const http=require('http'),fs=require('fs'),path=require('path');
const root=require('path').join(__dirname,'..','dist'),port=process.env.PORT||5057;
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.json':'application/json','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif'};
http.createServer((req,res)=>{
  let p=decodeURIComponent(req.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';
  const f=path.join(root,path.normalize(p));
  if(!f.startsWith(root)){res.writeHead(403);return res.end()}
  // like GitHub Pages: /classes opens classes.html, anything unknown shows 404.html
  const send=(e,d)=>{if(e)return fs.readFile(path.join(root,'404.html'),(x,n)=>{res.writeHead(404,{'Content-Type':types['.html']});res.end(n||'Not found')});
    res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});res.end(d)};
  fs.readFile(f,(e,d)=>e&&!path.extname(f)?fs.readFile(f+'.html',(x,n)=>{if(x)return send(x);res.writeHead(200,{'Content-Type':types['.html']});res.end(n)}):send(e,d));
}).listen(port,()=>console.log('Reshu Art Lobby site on http://localhost:'+port));
