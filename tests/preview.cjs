// Executes the compiled preview in a minimal in-memory DOM. This is not a browser/device assertion.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const source=fs.readFileSync(path.join(__dirname,'../Weather-City-CN-Preview.html'),'utf8').split('<script>')[1].split('</script>')[0]
class E{
  constructor(tag){this.tag=tag;this.style={};this.dataset={};this.children=[];this.clientWidth=390;this.clientHeight=300}
  appendChild(c){this.children.push(c)}
  replaceChildren(...c){this.children=c}
  setAttribute(k,v){if(k.startsWith('data-'))this.dataset[k.slice(5)]=v;else this[k]=v}
  flat(){return [this,...this.children.flatMap(q=>q.flat())]}
  find(cls){return this.flat().find(q=>(q.className||'').split(' ').includes(cls))}
  querySelector(q){return q[0]==='.'?this.find(q.slice(1)):this.flat().find(x=>x.tag===q)}
  focus(){doc.activeElement=this}
  setSelectionRange(){}
  getContext(){return {scale(){}}}
  click(){this.onclick({currentTarget:this,stopPropagation(){}})}
}
const frame=new E('div')
const doc={createElement:t=>new E(t),querySelector:()=>frame,createTextNode:t=>Object.assign(new E('#text'),{text:t}),addEventListener(){}}
const ctx=vm.createContext({document:doc,window:{location:{search:''},addEventListener(){},requestAnimationFrame(){return 1},cancelAnimationFrame(){},devicePixelRatio:1},queueMicrotask,console,setInterval(){},clearInterval(){},setTimeout,clearTimeout,URL,URLSearchParams,AbortController,fetch:async()=>{throw Error('mock offline')}})
vm.runInContext(source,ctx)
const page=vm.runInContext('page',ctx)
const visibleText=node=>(node.text!=null?node.text:'')+node.children.map(visibleText).join(' ')
const wait=()=>new Promise(r=>setTimeout(r,1))
;(async()=>{
 await wait()
 assert.ok(!/undefined|NaN/.test(visibleText(frame)),'可见文本无 undefined/NaN')
 assert.ok(frame.find('stage'));assert.equal(page.data.demo,true);assert.equal(page.data.city.name,'上海')
 assert.equal(frame.flat().filter(n=>n.tag==='img'&&!n.src).length,0)
 frame.find('flat-control').click();await wait()
 assert.ok(frame.find('options'))
 frame.flat().filter(n=>n.dataset.tap==='modeTap')[3].click();await wait()
 assert.equal(page.data.point.sky,'snow')
 frame.find('city').click();await wait();assert.ok(frame.find('input'))
 frame.find('input').oninput({target:{value:'巴黎'}});await wait()
 frame.find('result').click();await wait();assert.equal(page.data.city.name,'巴黎')
 frame.flat().filter(n=>n.dataset.tap==='chooseHour')[3].click();await wait();assert.equal(page.data.active,3)
 assert.ok(frame.find('h-rain'));assert.equal(page.data.mapLabel,'特色地标')
 frame.find('map-tag').click();await wait();assert.equal(page.data.info,true)
 page.onUnload()
 console.log('PASS HTML preview DOM simulation: start, icons, snow, search, switch city, hourly selection, info')
})().catch(e=>{console.error(e);process.exitCode=1})
