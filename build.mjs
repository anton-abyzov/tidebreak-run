import {fileURLToPath} from 'node:url'
import {cpSync,existsSync,mkdirSync,readdirSync} from 'node:fs'
import path from 'node:path'

// Keep the deployed tree and the portable game's dependency list identical.
export const threeFiles=['build/three.module.js','build/three.core.js',
 'examples/jsm/loaders/HDRLoader.js','examples/jsm/objects/Water.js','examples/jsm/loaders/GLTFLoader.js',
 'examples/jsm/utils/BufferGeometryUtils.js','examples/jsm/utils/SkeletonUtils.js','LICENSE']
function files(root){
 return readdirSync(root,{recursive:true,withFileTypes:true}).filter(e=>e.isFile())
  .map(e=>path.relative(root,path.join(e.parentPath,e.name)))
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const source=new Set([...files('public'),...threeFiles.map(f=>path.join('three',f))])
 if(existsSync('dist')){
  const unknown=files('dist').filter(f=>!source.has(f))
  if(unknown.length)throw Error('Build stopped. Unexpected files in dist: '+unknown.join(', '))
 }
 cpSync('public','dist',{recursive:true})
 for(const f of threeFiles){
  const out='dist/three/'+f
  mkdirSync(path.dirname(out),{recursive:true})
  cpSync('node_modules/three/'+f,out)
 }
}
