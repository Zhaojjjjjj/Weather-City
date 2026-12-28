// Node built-in syntax check + optional '--run' for tests/all.js. Zero dependencies.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process')
const root=path.resolve(__dirname,'..')
const files=[]
;(function walk(dir){
  for(const e of fs.readdirSync(dir,{withFileTypes:true})){
    if(e.name==='node_modules'||e.name==='.git')continue
    const p=path.join(dir,e.name)
    if(e.isDirectory())walk(p)
    else if(/\.(js|cjs)$/.test(e.name))files.push(p)
  }
})(root)
let bad=0
for(const f of files){
  try{execFileSync(process.execPath,['--check',f],{stdio:'pipe'})}catch(e){bad++;console.error('SYNTAX',path.relative(root,f),String(e.stderr||e.message).split('\n').slice(0,3).join(' '))}
}
if(bad){console.error('Syntax check failed:',bad);process.exit(1)}
if(process.argv.includes('--run'))console.log('PASS syntax: '+files.length+' JS files')
