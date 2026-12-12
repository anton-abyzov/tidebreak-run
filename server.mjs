import http from 'node:http'
import {engine} from './engine.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {WebSocketServer} from 'ws'

const pub=path.resolve('public'), data=process.env.DATA_DIR||'.data'
fs.mkdirSync(data,{recursive:true,mode:0o700})
const file=data+'/rooms.json'
const types={hdr:'image/vnd.radiance',txt:'text/plain',mp3:'audio/mpeg',webmanifest:'application/manifest+json',svg:'image/svg+xml',js:'text/javascript',css:'text/css',html:'text/html',jpg:'image/jpeg',glb:'model/gltf-binary',woff2:'font/woff2',png:'image/png',webp:'image/webp'}
const server=http.createServer((req,res)=>{
 const url=req.url.split('?')[0]
 if(url==='/healthz')return res.end('ok')
 const base=url.startsWith('/three/')?path.resolve('node_modules/three'):pub
 const name=path.resolve(base,'.'+(base===pub?url==='/'?'/index.html':url:url.slice(6)))
 const type=url==='/three/LICENSE'?'text/plain':types[path.extname(name).slice(1)]
 if(!type||!name.startsWith(base+path.sep)||!fs.statSync(name,{throwIfNoEntry:false})?.isFile()){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',type)
 res.setHeader('Cache-Control',/\.(jpg|glb|woff2|png|mp3)$/.test(name)?'public, max-age=3600':'no-cache')
 res.setHeader('Content-Length',fs.statSync(name).size)
 if(req.method==='HEAD')return res.end()
 fs.createReadStream(name).on('error',()=>res.destroy()).pipe(res)
})
const saved=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):[]
const rooms=new Map(saved.rooms||saved),wallets=new Map(saved.wallets||[])
const save=()=>{fs.writeFileSync(file+'.tmp',JSON.stringify({rooms:[...rooms],wallets:[...wallets]}),{mode:0o600});fs.renameSync(file+'.tmp',file)}
const wss=new WebSocketServer({server,maxPayload:1024,verifyClient:({origin,req})=>{try{return new URL(origin).host===req.headers.host}catch{return false}}})
const game=engine(rooms,save,undefined,wallets)
wss.on('connection',ws=>{game.connect(ws);ws.on('pong',()=>ws.alive=true)})
setInterval(game.advance,12)
setInterval(()=>{for(const ws of wss.clients){if(!ws.alive)ws.terminate();else{ws.alive=false;ws.ping()}}},5000)
server.listen(process.env.PORT||4387,process.env.HOST||'127.0.0.1',()=>console.log('Listening',server.address()))
