// Offline regression checks; no credentials, no network, no WeChat DevTools required.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const weather=require('../miniprogram/lib/weather')
const store=require('../miniprogram/lib/store')
const places=require('../miniprogram/lib/places')
const tiles=require('../miniprogram/lib/tiles')
const {model}=require('../miniprogram/lib/geometry')
const {theme}=require('../miniprogram/lib/tone')
const {stage}=require('../miniprogram/lib/scene')
const availability=require('../miniprogram/lib/availability')
const {expr}=require('../scripts/build-preview.js')
const render=require('../miniprogram/lib/renderer')
const fixtures=require('./fixtures.cjs')
const lib=path.join(__dirname,'../miniprogram')
const tests=[]
const test=(label,run)=>tests.push([label,run])
const wait=()=>new Promise(r=>setTimeout(r,5))
function fakeWeather(temp=20,code=0){
  const current={temperature_2m:temp,weather_code:code,time:'2026-01-01T23:30',is_day:0,wind_speed_10m:8,relative_humidity_2m:60}
  return {current,hourly:{time:['2026-01-01T23:00','2026-01-02T00:00'],temperature_2m:[18,17],weather_code:[61,73],is_day:[0,0]},daily:{time:['2026-01-01','2026-01-02'],temperature_2m_max:[24,22],temperature_2m_min:[12,8]}}
}
test('WMO 代码、日夜、雨雪与异常值',()=>{
  for(const [kind,codes] of Object.entries({clear:[0],partly:[1],cloud:[2],overcast:[3],rain:[51,53,55,56,57,61,63,65,66,67,80,81,82],snow:[71,73,75,77,85,86],storm:[95,96,99],fog:[45,48],unknown:[111,null]})){
    for(const code of codes)assert.equal(weather.type(code),kind)
  }
  assert.equal(theme(weather.decode(fakeWeather()).points[0]).dark,true)
  assert.throws(()=>weather.decode({current:{}}))
  assert.throws(()=>weather.decode(fakeWeather(null)))
  assert.equal(weather.windDirection(359),'北风')
})
test('当地时间选择与跨午夜预报，高低温跟随日期',()=>{
  const p=weather.decode(fakeWeather(0,73)).points
  assert.equal(p[0].temp,'0')
  assert.equal(p[0].sky,'snow')
  assert.equal(p[0].range,'24° / 12°')
  assert.equal(p.length,2);assert.equal(p[1].title,'00时');assert.equal(p[1].range,'22° / 8°')
  const q=weather.query(places.curated[1])
  assert.equal(q.timezone,'auto');assert.ok(q.hourly.includes('is_day'))
})
test('日落只在当地落日晚霞时间段改变天空',()=>{
  const w=fakeWeather();Object.assign(w.current,{is_day:1,time:'2026-01-01T17:30'})
  w.daily.sunset=['2026-01-01T17:49'];w.daily.sunrise=['2026-01-01T07:00']
  assert.equal(theme(weather.decode(w).points[0]).kind,'sunset')
  w.daily.sunset=['2026-01-01T21:00'];assert.equal(theme(weather.decode(w).points[0]).kind,'clear')
})
test('decode 与 demo 统一返回普通对象结构，demo 走同一解码器',()=>{
  const res=weather.decode({...fakeWeather(20,1),utc_offset_seconds:28800,attributions:['src A']})
  assert.equal(Array.isArray(res),false);assert.equal(res.demo,false);assert.equal(res.providerId,'open-meteo')
  assert.equal(res.attributions,'src A')
  assert.equal(res.dataAt,Date.parse('2026-01-01T23:30:00Z')-28800000)
  assert.equal(res.points.length,2);assert.equal(res.daily.length,2);assert.equal(res.points.daily,undefined)
  assert.equal(res.points[0].title,'现在')
  for(let i=0;i<weather.modes.length;i++){
    const d=weather.demo(i)
    assert.equal(Array.isArray(d),false);assert.equal(d.demo,true);assert.equal(d.providerId,'open-meteo')
    assert.equal(d.points.length,13);assert.equal(d.daily.length,4);assert.equal(d.points.daily,undefined)
    assert.equal(d.points[0].title,'现在');assert.equal(d.daily[0].day,'今天');assert.equal(d.daily[1].day,'明天')
    assert.notEqual(d.daily[2].day,'周三','演示多日标签按真实星期推导，不写死周三周四')
    assert.ok(d.dataAt>0)
  }
  assert.equal(weather.demo(3).points[0].temp,'-2')
  assert.equal(theme(weather.demo(6).points[0]).kind,'sunset')
  assert.equal(weather.demo(7).points[0].day,false)
  assert.equal(store.validPlace,places.valid)
  assert.equal(availability.sourceLabel({demo:true,active:0,hourlyStatus:'live',source:'当前天气'}),'天气演示')
  assert.equal(availability.sourceLabel({demo:false,active:1,hourlyStatus:'cache',source:'当前天气'}),'缓存预报')
  assert.equal(availability.sourceLabel({demo:false,active:0,hourlyStatus:'live',source:'上次缓存'}),'上次缓存')
  assert.equal(expr('mode === "晴空" ? "晴空" : name'),'d.mode === "晴空" ? "晴空" : d.name')
  assert.equal(expr(String.raw`'a \' b' + sky`),String.raw`'a \' b' + d.sky`)
  assert.equal(expr('item.label + foo.bar + weather'),'item.label + d.foo.bar + d.weather')
})
test('地名：中文、拼音、英文及同名地区，过滤越界坐标',()=>{
  assert.equal(places.local('shijiazhuang')[0].name,'石家庄')
  assert.equal(places.local('上海市')[0].style,'pearl')
  assert.equal(places.local('New York')[0].name,'纽约')
  const matches=places.merge('Cambridge',[{id:1,name:'剑桥',latitude:52.2,longitude:.1,country:'英国',feature_code:'PPL'},{id:2,name:'剑桥',latitude:42.3,longitude:-71,country:'美国',feature_code:'PPLA2'},{id:3,name:'错误',latitude:999,longitude:0}])
  assert.deepEqual(matches.map(m=>m.country),['英国','美国'])
  assert.equal(places.merge('上海',[{id:4,name:'上海',latitude:31.2,longitude:121.5}]).length,1)
})
test('地图请求范围、国际日期变更线与极区降级',()=>{
  for(const p of [...places.curated,{lat:0,lon:-180},{lat:84.9,lon:180}]){
    const meta=tiles.plan(p)
    assert.ok(meta.length>0&&meta.length<=4)
    let area=0
    for(const t of meta){assert.match(t.url,/\/14\/\d+\/\d+\.pbf$/);const [x,y,X,Y]=t.box;area+=(X-x)*(Y-y)}
    assert.ok(Math.abs(area-10000)<.00001)
  }
  assert.equal(tiles.plan({lat:90,lon:0}).length,0)
})
const vint=n=>n<128?[n]:[(n%128)|128,...vint(Math.floor(n/128))]
const fld=(id,vals)=>[...vint(id*8+2),...vint(vals.length),...vals]
const str=(id,s)=>fld(id,Array.from(Buffer.from(s)))
function fixture(){
 const feats=[]
 for(let i=0;i<5;i++){
   const geom=[9,(100+i*280)*2,200,26,400,0,0,400,399,0,15].flatMap(vint)
   feats.push(...fld(2,[...fld(2,[0,0]),24,3,...fld(4,geom)]))
 }
 const layer=[120,2,...str(1,'building'),...feats,...str(3,'render_height'),...fld(4,[40,42]),40,...vint(4096)]
 return Uint8Array.from(fld(3,layer))
}
test('合成 MVT 字节流：高度、顶点、裁切与损坏响应',()=>{
 const tile={x:-50,y:-50,scale:100,meters:1000,box:[-50,-50,50,50]}
 const parsed=tiles.decode(fixture(),tile)
 assert.equal(tiles.combine([parsed]).buildings.length,5)
 assert.equal(parsed.buildings[0].z,4.2)
 assert.equal(parsed.buildings[0].ring.length,4)
 assert.equal(tiles.area(tiles.clip([[-1,-1],[4,-1],[4,4],[-1,4]],[0,0,2,2])),4)
 assert.throws(()=>tiles.decode(Uint8Array.from([26,107,0]),tile))
 assert.throws(()=>tiles.decode(Uint8Array.from([31,139,4]),tile))
 assert.throws(()=>tiles.combine([{buildings:[],roads:[],fills:[]}]))
})
function context(){
 let draws=0,depth=0
 const ctx={save(){depth++},restore(){assert.ok(--depth>=0)},count(){return draws},balance(){return depth}}
 const method=(...args)=>{for(const v of args)if(typeof v==='number')assert.ok(Number.isFinite(v));draws++}
 for(const f of ['scale','translate','transform','clearRect','drawImage','beginPath','moveTo','lineTo','bezierCurveTo','arc','fill','stroke','fillRect','clip','fillText','closePath'])ctx[f]=method
 ctx.createLinearGradient=ctx.createRadialGradient=()=>({addColorStop:method})
 return ctx
}
test('全部内置城市与八种天气，画布指令无 NaN 且状态栈平衡',()=>{
 const c=context()
 places.curated.forEach((p,i)=>{
  const weatherPoint=fixtures.points(i%fixtures.scenes.length)[0]
  const frame=model(p,null)
  assert.ok(frame.objects.length>10)
  stage(c,390,300,frame,weatherPoint,i*.73,.95)
  stage(c,390,300,frame,weatherPoint,i*.73,4,false,24,-12)
  render.sky(c,390,300,theme(weatherPoint),weatherPoint,i*.72)
  render.atmosphere(c,390,300,theme(weatherPoint),weatherPoint,i*.77)
  assert.equal(c.balance(),0)
 })
 const parsed=tiles.decode(fixture(),{x:-50,y:-50,scale:100,meters:1000,box:[-50,-50,50,50]})
 stage(c,390,300,model(places.curated[0],parsed),fixtures.points(0)[0],.6,1)
 assert.ok(c.count()>30000)
})
test('页面静态检查：所有绑定可用、图标齐备、工程 JSON 正常',()=>{
 const cfg=JSON.parse(fs.readFileSync(path.join(__dirname,'../project.config.json')))
 assert.equal(cfg.miniprogramRoot,'miniprogram/')
 for(const f of ['app.json','sitemap.json','pages/home/home.json'])JSON.parse(fs.readFileSync(path.join(lib,f)))
 const source=fs.readFileSync(path.join(lib,'pages/home/home.wxml'),'utf-8')
 let p;global.Page=a=>p=a
 require('../miniprogram/pages/home/home')
 for(const [,handler] of source.matchAll(/(?:bind|catch)[a-z]+="(\w+)"/g))assert.equal(typeof p[handler],'function',handler)
 for(const [,file] of source.matchAll(/icons\/([\w-]+).svg/g))assert.ok(fs.existsSync(path.join(lib,'icons',file+'.svg')))
 for(let j=0;j<fixtures.scenes.length;j++)for(const q of fixtures.points(j))assert.ok(fs.existsSync(path.join(lib,'icons',q.icon+'.svg')))
})
function createPage() {
 let p,store={},calls=[]
 global.Page=d=>{p=d;p.setData=patch=>Object.assign(p.data,patch)}
 global.wx={
  getWindowInfo:()=>({pixelRatio:2,windowWidth:390}),
  getMenuButtonBoundingClientRect:()=>({top:48,left:292,height:32}),
  getStorageSync:k=>store[k],setStorageSync:(k,v)=>{store[k]=v},
  request(o){calls.push(o);return {abort(){o.aborted=true}}}
 }
 delete require.cache[require.resolve('../miniprogram/pages/home/home')]
 require('../miniprogram/pages/home/home');p.onLoad()
 return {p,calls,store}
}
test('切换城市时丢弃已取消的旧天气，同城重选走缓存',async()=>{
 const {p,calls}=createPage()
 const forecasts=()=>calls.filter(o=>o.url.includes('/forecast'))
 p.select(places.curated[14],false)
 const f=forecasts()
 assert.ok(f[0].aborted)
 f[1].success({statusCode:200,data:fakeWeather(17,63)})
 f[0].success({statusCode:200,data:fakeWeather(30,0)})
 await wait()
 assert.equal(p.data.city.name,'巴黎');assert.equal(p.data.point.temp,'17');assert.equal(p.data.point.sky,'rain')
 p.select(places.curated[14]);assert.equal(p.data.point.temp,'17');assert.equal(forecasts().length,2,'新鲜缓存命中不发新请求')
 p.refresh();forecasts().at(-1).fail({errMsg:'test'})
 await wait();assert.equal(p.data.source,'上次缓存')
 p.onUnload()
})
test('首启无网不伪造温度，搜索结果晚到不覆盖新输入',async()=>{
 const {p,calls}=createPage();calls.forEach(o=>o.fail({errMsg:'offline'}))
 await wait();assert.equal(p.data.point,null);assert.equal(p.data.source,'暂无实况')
 p.openSearch();p.searchValue('Dublin',0);await wait()
 const a=calls.at(-1)
 p.searchValue('北京',0);await wait()
 const b=calls.at(-1)
 a.success({statusCode:200,data:{results:[{id:22,name:'都柏林',latitude:53,longitude:-6}]}})
 b.success({statusCode:200,data:{results:[]}})
 await wait();assert.equal(p.data.results[0].name,'北京')
 p.onUnload()
})
test('独立地图、天气：瓦片失败不更改天气',async()=>{
 const {p,calls}=createPage()
 calls.find(o=>o.url.includes('/forecast')).success({statusCode:200,data:fakeWeather(11,45)})
 calls.filter(o=>o.url.endsWith('.pbf')).forEach(o=>o.fail({errMsg:'blocked'}))
 await wait();assert.equal(p.data.point.label,'雾');assert.equal(p.data.mapLive,false)
 p.onUnload()
})
test('暂停、销毁、恢复与无离屏画布降级',()=>{
 const c=context()
 let next=null,count=0
 const canvas={getContext:()=>c,requestAnimationFrame:cb=>{next=cb;return ++count},cancelAnimationFrame:()=>{next=null}}
 const r=render.create(canvas,390,300,2,()=>{throw Error('no offscreen')})
 r.update(places.curated[0],fixtures.points(2)[0],null);r.start()
 next();assert.ok(c.count()>100)
 r.pause(true);r.rotate(.5);r.magnify(1.3);r.reset();next()
 r.pause(false);r.stop();assert.equal(next,null)
 r.start();r.destroy();assert.equal(next,null)
})
;(async()=>{for(const [label,fn] of tests){await fn();console.log('PASS',label)} console.log('Validated '+tests.length+' test groups')})().catch(e=>{console.error(e);process.exitCode=1})
