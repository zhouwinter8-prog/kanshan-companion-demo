import http from 'node:http';
import {readFileSync} from 'node:fs';
const port=8794;
const files={'/':['demo.html','text/html'],'/demo':['demo.html','text/html'],'/demo.js':['demo.js','text/javascript'],'/demo.css':['demo.css','text/css'],'/kanshan-three-views.jpg':['kanshan-three-views.jpg','image/jpeg']};
http.createServer(async(req,res)=>{
  const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
  if(![`127.0.0.1:${port}`,`localhost:${port}`].includes(req.headers.host))return send(403,{error:'仅允许本机访问'});
  if(req.headers.origin&&!['http://127.0.0.1:8794','http://localhost:8794'].includes(req.headers.origin))return send(403,{error:'不允许跨站请求'});
  try{
    if(req.method==='GET'&&files[req.url]){const [file,type]=files[req.url];res.writeHead(200,{'Content-Type':type+(type.startsWith('text/')?'; charset=utf-8':''),'Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'"});return res.end(readFileSync(new URL('./public/'+file,import.meta.url)));}
    // Demo can only read public Zhihu data through the existing local service.
    if((req.url==='/api/zhihu/hot'&&req.method==='GET')||(req.url==='/api/zhihu/search'&&req.method==='POST')){
      let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>4000)return send(413,{error:'请求过大'});}
      const response=await fetch('http://127.0.0.1:8793'+req.url,{method:req.method,headers:{'Content-Type':'application/json'},...(req.method==='POST'?{body:raw}:{}),signal:AbortSignal.timeout(30000)});
      return send(response.status,await response.json());
    }
    send(404,{error:'演示接口不存在'});
  }catch{send(503,{error:'公开资料暂不可用，请确认刘看山 API 版已在 8793 启动。演示对话仍可使用。'});}
}).listen(port,'127.0.0.1',()=>console.log('Kanshan interactive demo: http://127.0.0.1:8794/'));
