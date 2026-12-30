// Preview bridge. Default opens demo so the local file works offline; ?previewLive=1 starts live.
// Native mini program keeps config.startInDemo=false.
const previewLive=new URLSearchParams(window.location.search).get('previewLive')==='1'
require('config').startInDemo=!previewLive
let page,frame=document.querySelector('#frame'),queued=false,ready=false
const canvas=document.createElement('canvas')
canvas.requestAnimationFrame=callback=>window.requestAnimationFrame(callback)
canvas.cancelAnimationFrame=token=>window.cancelAnimationFrame(token)
function T(v){return document.createTextNode(v==null?'':String(v))}
function H(tag,attrs,kids){
  const node=tag==='canvas'?canvas:document.createElement(({view:'div',text:'span',image:'img','scroll-view':'div'})[tag]||tag)
  for(const [k,val] of Object.entries(attrs)){
    if(k==='src'){node.src=icons[val];continue}
    if(k==='bindtap'||k==='catchtap'){
      node.dataset.tap=val
      node.onclick=e=>{if(k==='catchtap')e.stopPropagation();page[val](e)}
      if(val!=='nop'){node.tabIndex=0;node.setAttribute('role','button');node.onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target===node){e.preventDefault();node.click()}}}
      continue
    }
    if(k==='bindinput'){node.oninput=e=>{if(!e.isComposing)page[val]({detail:{value:e.target.value}})};node.oncompositionend=e=>page[val]({detail:{value:e.target.value}});continue}
    if(k==='bindconfirm'){node.onkeydown=e=>{if(e.key==='Enter')page[val]()};continue}
    if(k==='class'){node.className=val;continue}
    if(k==='value'){node.value=val||'';continue}
    if(k==='focus'||k.includes('touch')||k.startsWith('scroll-')||k==='enhanced'||(k==='type'&&tag==='canvas'))continue
    if(k==='style')node.style.cssText=val
    else node.setAttribute(k,val)
  }
  for(const child of kids)if(child)node.appendChild(child)
  return node
}
function render(){
  queued=false
  const oldInput=frame.querySelector('input')
  const hadFocus=oldInput&&document.activeElement===oldInput
  const position=hadFocus?oldInput.selectionStart:null
  const scroll=frame.querySelector('.hours')?.scrollLeft||0,results=frame.querySelector('.search-scroll')?.scrollTop||0
  const [view]=tree(page.data)
  frame.replaceChildren(view)
  if(frame.querySelector('.hours'))frame.querySelector('.hours').scrollLeft=scroll
  if(frame.querySelector('.search-scroll'))frame.querySelector('.search-scroll').scrollTop=results
  const input=frame.querySelector('input')
  if(input&&(hadFocus||!oldInput&&window.innerWidth>600)){input.focus({preventScroll:true});if(position!=null)input.setSelectionRange(position,position)}
}
function Page(def){page=def;page.setData=function(values){Object.assign(page.data,values);if(!queued&&ready){queued=true;queueMicrotask(render)}}}
const wx={
  getWindowInfo:()=>({windowWidth:frame.clientWidth,pixelRatio:window.devicePixelRatio,statusBarHeight:14}),
  getMenuButtonBoundingClientRect:()=>({height:37,top:22,left:frame.clientWidth-63}),
  getStorageSync:key=>JSON.parse(localStorage.getItem('preview/'+key)||'null'),
  setStorageSync:(key,v)=>localStorage.setItem('preview/'+key,JSON.stringify(v)),
  createSelectorQuery:()=>({in(){return this},select(){return this},fields(){return this},exec(cb){cb([{node:canvas,width:canvas.clientWidth,height:canvas.clientHeight}])}}),
  createOffscreenCanvas:({width,height})=>{const v=document.createElement('canvas');v.width=width;v.height=height;return v},
  request(o){
    const url=new URL(o.url);for(const [k,v] of Object.entries(o.data||{}))url.searchParams.set(k,v)
    const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),o.timeout)
    fetch(url,{signal:abort.signal,credentials:'omit',referrerPolicy:'no-referrer'}).then(async response=>{
      const data=o.responseType==='arraybuffer'?await response.arrayBuffer():await response.json()
      o.success({statusCode:response.status,data})
    }).catch(e=>o.fail({errMsg:e.message})).finally(()=>clearTimeout(timeout))
    return {abort(){abort.abort()}}
  }
}
function start(){
  page.onLoad(Object.fromEntries(new URLSearchParams(window.location.search)));render();ready=true;page.onReady();page.onShow()
  document.addEventListener('visibilitychange',()=>document.hidden?page.onHide():page.onShow())
  window.addEventListener('pagehide',()=>page.onHide())
  window.addEventListener('pageshow',()=>page.onShow())
  window.addEventListener('resize',()=>page.onResize())
  const touches=new Map()
  canvas.onpointerdown=e=>{touches.set(e.pointerId,e);canvas.setPointerCapture(e.pointerId);page.touchStart({touches:[...touches.values()]})}
  canvas.onpointermove=e=>{if(touches.has(e.pointerId)){touches.set(e.pointerId,e);page.touchMove({touches:[...touches.values()]})}}
  canvas.onpointerup=canvas.onpointercancel=e=>{touches.delete(e.pointerId);page.touchEnd();if(touches.size)page.touchStart({touches:[...touches.values()]})}
  canvas.onwheel=e=>{e.preventDefault();page._engine?.magnify(Math.exp(-e.deltaY*.0013))}
}
