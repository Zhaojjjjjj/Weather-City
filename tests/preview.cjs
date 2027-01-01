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
const requests=[]
function fakeWeather(){
  return {current:{temperature_2m:21,weather_code:73,time:'2026-01-01T10:15',is_day:1,wind_speed_10m:12,wind_direction_10m:120,relative_humidity_2m:87,apparent_temperature:19},
    hourly:{time:['2026-01-01T11:00','2026-01-01T12:00','2026-01-01T13:00'],temperature_2m:[22,23,24],weather_code:[73,2,0],is_day:[1,1,1],precipitation_probability:[80,25,0]},
    daily:{time:['2026-01-01','2026-01-02'],weather_code:[73,2],temperature_2m_max:[24,22],temperature_2m_min:[12,10],sunrise:['2026-01-01T07:05','2026-01-02T07:06'],sunset:['2026-01-01T17:20','2026-01-02T17:21'],precipitation_probability_max:[80,20]}}
}
const fetchMock=async url=>{
  requests.push(String(url))
  if(String(url).includes('/forecast'))return {status:200,json:async()=>fakeWeather(),arrayBuffer:async()=>new ArrayBuffer(0)}
  if(String(url).includes('air-quality'))return {status:200,json:async()=>({current:{us_aqi:46,pm2_5:11,time:'2026-01-01T10:00'},utc_offset_seconds:28800}),arrayBuffer:async()=>new ArrayBuffer(0)}
  throw Error('mock offline: '+url)
}
function createPreview(search=''){
  const localFrame=new E('div'),localRequests=[]
  const localDoc={createElement:t=>new E(t),querySelector:()=>localFrame,createTextNode:t=>Object.assign(new E('#text'),{text:t}),addEventListener(){}}
  const fetcher=async url=>{localRequests.push(String(url));return fetchMock(url)}
  const ctx=vm.createContext({document:localDoc,window:{location:{search},addEventListener(){},requestAnimationFrame(){return 1},cancelAnimationFrame(){},devicePixelRatio:1},queueMicrotask,console,setInterval(){},clearInterval(){},setTimeout,clearTimeout,URL,URLSearchParams,AbortController,fetch:fetcher})
  vm.runInContext(source,ctx)
  return {ctx,frame:localFrame,requests:localRequests,page:vm.runInContext('page',ctx)}
}
const visibleText=node=>(node.text!=null?node.text:'')+node.children.map(visibleText).join(' ')
const wait=()=>new Promise(r=>setTimeout(r,1))
;(async()=>{
  {
    const {page,frame,requests}=createPreview('')
    for(let i=0;i<5;i++)await wait()
    assert.equal(page.data.demo,true,'预览默认进入演示模式')
    assert.equal(requests.filter(u=>u.includes('/forecast')).length,0,'演示首屏不发天气请求')
    assert.ok(!/undefined|NaN/.test(visibleText(frame)),'可见文本无 undefined/NaN')
    assert.ok(frame.find('stage'));assert.equal(page.data.city.name,'上海')
    assert.ok(frame.find('flat-control'),'演示入口可见')
    frame.find('flat-control').click();await wait()
    assert.ok(frame.find('options'))
    frame.flat().filter(n=>n.dataset.tap==='modeTap')[3].click();await wait()
    assert.equal(page.data.point.sky,'snow');assert.equal(page.data.demo,true)
    assert.equal(frame.flat().filter(n=>n.tag==='img'&&!n.src).length,0)
    assert.match(visibleText(frame.find('brand')),/TinySky/)
    frame.find('day').click();await wait()
    assert.match(visibleText(frame.find('day-detail')),/最高紫外线指数 3/)
    frame.flat().filter(n=>n.className==='detail-hour')[2].click();await wait()
    assert.equal(page.data.active,2);assert.ok(!frame.find('day-detail'))
    frame.find('city').click();await wait();assert.ok(frame.find('input'))
    frame.find('input').oninput({target:{value:'巴黎'}});await wait()
    frame.find('result').click();await wait();assert.equal(page.data.city.name,'巴黎')
    frame.flat().filter(n=>n.dataset.tap==='chooseHour')[3].click();await wait();assert.equal(page.data.active,3)
    assert.ok(frame.find('h-rain'));assert.equal(page.data.mapLabel,'特色地标')
    frame.find('map-tag').click();await wait();assert.equal(page.data.info,true)
    assert.equal(frame.find('map-retry'),undefined)
    page.onUnload()
  }
  {
    const {page,frame,requests}=createPreview('?previewLive=1')
    for(let i=0;i<5;i++)await wait()
    assert.equal(page.data.demo,false,'previewLive=1 进入在线模式')
    assert.ok(requests.some(u=>u.includes('/forecast')),'在线预览首屏请求天气接口')
    assert.equal(page.data.point.temp,'21');assert.equal(page.data.point.sky,'snow')
    frame.find('map-tag').click();await wait()
    const tileCount=()=>requests.filter(u=>u.endsWith('.pbf')).length
    const before=tileCount();assert.ok(before>0)
    frame.find('map-retry').click();await wait();assert.equal(tileCount(),before*2)
    assert.ok(!/undefined|NaN/.test(visibleText(frame)),'在线首屏可见文本无 undefined/NaN')
    page.onUnload()
  }
  console.log('PASS HTML preview DOM simulation: demo offline start, snow mode, icons, search, hourly selection, previewLive=1 online start')
})().catch(e=>{console.error(e);process.exitCode=1})
