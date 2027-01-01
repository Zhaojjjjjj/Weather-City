// Builds a standalone local preview from the same WXML, WXSS and Page code. No network/build dependencies.
// This is a deliberately narrow compiler for the project's trusted WXML subset, not a WeChat emulator.
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..'),mp=path.join(root,'miniprogram')
const read=p=>fs.readFileSync(path.join(mp,p),'utf8')
const q=JSON.stringify
function tokenize(markup){
  const top={children:[]},stack=[top]
  for(const chunk of markup.match(/<[^>]+>|[^<]+/g)){
    if(!chunk.trim())continue
    const parent=stack.at(-1)
    if(chunk.startsWith('</')){if(chunk.slice(2,-1)!==parent.type)throw Error(chunk);stack.pop();continue}
    if(chunk[0]!=='<'){parent.children.push({text:chunk.replace(/\\n/g,'\n')});continue}
    const [head,...args]=chunk.slice(1,chunk.endsWith('/>')?-2:-1).match(/[^\s=]+(?:="[^"]*")?/g)
    let attrs={}
    for(const item of args){
      const n=item.indexOf('=')
      if(n<0)attrs[item]=true
      else attrs[item.slice(0,n)]=item.slice(n+2,-1)
    }
    const node={type:head,attrs,children:[]}
    parent.children.push(node)
    if(!chunk.endsWith('/>'))stack.push(node)
  }
  if(stack.length!==1)throw Error('WXML unclosed')
  return top
}
function expr(raw){return raw.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|[a-zA-Z_$][a-zA-Z_$0-9]*/g,(key,at,s)=>key[0]==="'"||key[0]==='"'||s[at-1]==='.'||['true','false','item','index','null'].includes(key)?key:'d.'+key)}
function bind(s) {
  if(s===true)return 'true'
  return s.split(/(\{\{.*?\}\})/).filter(Boolean).map(x=>x.startsWith('{{')?'('+expr(x.slice(2,-2))+')':q(x)).join('+')||"''"
}
function children(p){
  return '['+p.children.map((n,i)=>{
    if(n.text)return 'T('+bind(n.text)+')'
    const attrs=Object.entries(n.attrs).filter(([k])=>!k.startsWith('wx:')).map(([k,v])=>q(k)+':'+bind(v)).join(',')
    let code='H('+q(n.type)+',{'+attrs+'},'+children(n)+')'
    if(n.attrs['wx:if'])code='('+bind(n.attrs['wx:if'])+'?'+code+':null)'
    if(n.attrs['wx:else'])code='('+bind(p.children[i-1].attrs['wx:if'])+'?null:'+code+')'
    if(n.attrs['wx:for'])code='...'+bind(n.attrs['wx:for'])+'.map((item,index)=>'+code+')'
    return code
  }).join(',')+']'
}
function build(){
  const markup=tokenize(read('pages/home/home.wxml'))
  const style=(read('app.wxss')+'\n'+read('pages/home/home.wxss')).replace(/\bpage\s*\{/g,'body {').replace(/(-?\d*\.?\d+)rpx/g,(_,n)=>'calc('+n+' * var(--u))')
  const icons={}
  for(const f of fs.readdirSync(path.join(mp,'icons')))icons['../../icons/'+f]='data:image/svg+xml;base64,'+Buffer.from(read('icons/'+f)).toString('base64')
  const modules=fs.readdirSync(path.join(mp,'lib')).filter(f=>f.endsWith('.js')).map(f=>'M['+q(f.slice(0,-3))+']=function(module,require){'+read('lib/'+f)+'\n}').join('\n')
  const text='<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>TinySky · 城市天气交互预览</title><style>'+style+'</style><style>'+fs.readFileSync(path.join(__dirname,'preview.css'),'utf8')+'</style><div id="frame"></div><script>\n'+
  'const M={},cache={},icons='+q(icons)+';\nfunction require(path){const name=path.split("/").pop();if(!cache[name]){const component={exports:{}};cache[name]=component;M[name](component,require)} return cache[name].exports}\n'+modules+'\n'+
  'const tree=d=>'+children(markup)+';\n'+
  fs.readFileSync(path.join(__dirname,'preview-runtime.js'),'utf8')+'\n'+read('pages/home/home.js')+'\nstart();\n</script></html>'
  fs.writeFileSync(path.join(root,'Weather-City-CN-Preview.html'),text)
  console.log('Preview built:',Buffer.byteLength(text),'bytes')
}
if(require.main===module)build()
module.exports={expr,tokenize,build}
