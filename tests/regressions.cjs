// Audit regressions from first-principles review. Public-interface assertions only, offline.
const assert=require('node:assert/strict')
const path=require('node:path')
const root=path.resolve(__dirname,'..')
const weather=require(path.join(root,'miniprogram/lib/weather'))
const places=require(path.join(root,'miniprogram/lib/places'))
const availability=require(path.join(root,'miniprogram/lib/availability'))
const search=require(path.join(root,'miniprogram/lib/search'))
const share=require(path.join(root,'miniprogram/lib/share'))
const conf=require(path.join(root,'miniprogram/lib/config'))
const cn=require(path.join(root,'gateway/qweather.cjs'))
const {create:gwCreate}=require(path.join(root,'gateway/server.cjs'))
const wait=ms=>new Promise(r=>setTimeout(r,ms))

function createPage(options){
  let p,storeMem={},calls=[]
  global.Page=d=>{p=d;p.setData=patch=>Object.assign(p.data,patch)}
  global.wx={
    getWindowInfo:()=>({pixelRatio:2,windowWidth:390}),
    getMenuButtonBoundingClientRect:()=>({top:48,left:292,height:32}),
    getStorageSync:k=>storeMem[k],setStorageSync:(k,v)=>{storeMem[k]=v},
    request(o){calls.push(o);return {abort(){o.aborted=true}}},
    canIUse:()=>false
  }
  delete require.cache[require.resolve(path.join(root,'miniprogram/pages/home/home'))]
  require(path.join(root,'miniprogram/pages/home/home'));p.onLoad(options)
  return {p,calls,storeMem}
}
function omPayload(timeIso,temp=20){
  return {current:{temperature_2m:temp,weather_code:1,time:timeIso,is_day:1,wind_speed_10m:8,relative_humidity_2m:50,apparent_temperature:temp-1},
    hourly:{time:['2026-01-01T15:00','2026-01-01T16:00'],temperature_2m:[21,22],weather_code:[0,1],is_day:[1,1],wind_speed_10m:[5,5],relative_humidity_2m:[50,50]},
    daily:{time:['2026-01-01','2026-01-02'],temperature_2m_max:[24,22],temperature_2m_min:[12,10]},utc_offset_seconds:0}
}
const groups=[
  ['Open-Meteo 整点源时间：抓取后 75 分钟仍新鲜，超 3 小时的旧数据仍拒绝',async()=>{
    const realNow=Date.now
    let clock=Date.parse('2026-01-01T14:50:00Z')
    Date.now=()=>clock
    try{
      const {p,calls}=createPage()
      calls.filter(o=>o.url.includes('/forecast')).at(-1).success({statusCode:200,data:omPayload('2026-01-01T14:00',19)})
      await wait(5)
      assert.equal(p.data.availability.current.status,'live')
      clock+=75*60000
      p.checkFreshness()
      assert.notEqual(p.data.availability.current.status,'unavailable','整点数据抓取后 75 分钟（16:05，源起点 14:00 已超 2h）仍应可用')
      p.onUnload()
    }finally{Date.now=realNow}
    const stamp=Date.parse('2026-01-01T14:20:00Z')
    Date.now=()=>stamp
    try{
      const payload=hh=>({current:{temperature_2m:20,weather_code:1,time:'2026-01-01T'+hh+':00',is_day:1,wind_speed_10m:5,relative_humidity_2m:50},hourly:{time:[],temperature_2m:[],weather_code:[],is_day:[]},daily:{time:[],temperature_2m_max:[],temperature_2m_min:[]},utc_offset_seconds:0})
      global.wx={request(o){setTimeout(()=>o.success({statusCode:200,data:payload('13')}),5);return {abort(){}}}}
      const net=require(path.join(root,'miniprogram/lib/network')).create()
      await net.forecast({lat:31,lon:121,domestic:false})
      global.wx={request(o){setTimeout(()=>o.success({statusCode:200,data:payload('11')}),5);return {abort(){}}}}
      await assert.rejects(net.forecast({lat:31,lon:121,domestic:false}),/stale weather/,'距源时间起点已超 3 小时的数据仍拒绝')
    }finally{Date.now=realNow}
  }],
  ['预警刷新失败保留未过期条目并标缓存，超 120s 未刷新统一转为不可用',async()=>{
    const old=conf.domesticForecast
    conf.domesticForecast='https://api.example.com/v1/cn-forecast'
    try{
      const {p,calls}=createPage()
      const dom=places.domestic.find(x=>x.name==='上海')
      p.select(dom,false)
      const alertsCalls=()=>calls.filter(o=>o.url.endsWith('/v1/cn-alerts'))
      alertsCalls().at(-1).success({statusCode:200,data:{alerts:[
        {id:'a',eventType:{name:'大风'},color:{code:'blue'},expireTime:null},
        {id:'b',eventType:{name:'暴雨'},color:{code:'red'},expireTime:new Date(Date.now()+180000).toISOString()}]}})
      await wait(5)
      assert.equal(p.data.alerts.length,2)
      assert.equal(p.data.availability.alerts.status,'live')
      p.refresh()
      alertsCalls().at(-1).fail({errMsg:'offline'})
      await wait(5)
      assert.equal(p.data.alerts.length,2,'刷新失败但已有预警仍在 2 分钟有效期内，不得清空')
      assert.equal(p.data.availability.alerts.status,'cache','刷新失败保留的预警标为缓存而非实时')
      const clock=Date.now
      try{Date.now=()=>clock()+121000;p.checkFreshness()}finally{Date.now=clock}
      assert.equal(p.data.availability.alerts.status,'unavailable','超过 2 分钟未成功刷新预警，即使单条未到期也标不可用')
      assert.equal(p.data.alerts.length,0)
      p.onUnload()
    }finally{conf.domesticForecast=old}
  }],
  ['空气时效兼容整点源时间与和风 fetchedAt，手动刷新强制重新拉取',async()=>{
    const now=Date.now()
    const hourBase=now-(now%3600000)
    assert.equal(availability.airFresh({aqi:40,dataAt:hourBase-45*60000,receivedAt:now},now),true,'整点空气源时间距下次整点不足一小时仍应判新鲜')
    assert.equal(availability.airFresh({aqi:40,dataAt:hourBase-125*60000,receivedAt:now},now),false,'超 2 小时源时间的空气判不新鲜')
    const env={QWEATHER_HOST:'sample.qweatherapi.com',QWEATHER_KEY:'fake'}
    const rawAir=await cn.loadAir(31.23,121.47,async()=>Response.json({metadata:{attributions:['QWeather']},indexes:[{code:'us-epa',aqi:52}],pollutants:[]}),env)
    assert.ok(Number.isFinite(rawAir.fetchedAt),'和风空气结果带网关抓取时间 fetchedAt')
    const parsed=weather.parseAir(rawAir)
    assert.equal(parsed.dataAt,rawAir.fetchedAt,'parseAir 使用 fetchedAt 作为数据时间')
    assert.match(parsed.time,/^\d{4}-\d\d-\d\dT\d\d:\d\d$/)
    const {p,calls}=createPage()
    const airCalls=()=>calls.filter(o=>o.url.includes('air-quality'))
    const n0=airCalls().length
    airCalls().at(-1).success({statusCode:200,data:{current:{us_aqi:40,pm2_5:10,time:new Date(Date.now()+28800000).toISOString().slice(0,13)+':00'},utc_offset_seconds:28800}})
    await wait(5)
    assert.equal(p.data.air.aqi,40)
    p.refresh()
    assert.ok(airCalls().length>n0,'手动刷新会重新请求空气质量')
    airCalls().at(-1).success({statusCode:200,data:{current:{us_aqi:41,pm2_5:10,time:new Date(Date.now()+28800000).toISOString().slice(0,13)+':00'},utc_offset_seconds:28800}})
    await wait(5)
    assert.equal(p.data.air.aqi,41)
    p.onUnload()
  }],
  ['和风适配：湿度范围防呆、风速单位按单位表换算、缺失 astro 时按纬度季节估算昼夜',async()=>{
    const now=Date.now()
    const curTime=new Date(now).toISOString(),hTime=new Date(now+3600e3).toISOString()
    const mk=(patch={},time=curTime)=>({validTime:time,condition:{code:'100',text:'晴'},temperature:{value:20},humidity:0.8,wind:{speed:{value:2,unit:'m/s'},direction:{degree:90}},...patch})
    const hmk=patch=>({...mk(patch,hTime),forecastTime:hTime})
    assert.equal(cn.adapt(mk({humidity:1}),{hours:[]},{days:[]}).current.relative_humidity_2m,100,'humidity=1 对应 100%')
    const a=cn.adapt(mk({humidity:80}),{hours:[hmk({})]},{days:[]})
    assert.equal(a.current.relative_humidity_2m,null,'humidity 契约是 0-1 小数，越界值 80 必须拒绝而非显示 8000% 或猜测单位')
    const b=cn.adapt(mk({humidity:1.5}),{hours:[hmk({})]},{days:[]})
    assert.equal(b.current.relative_humidity_2m,null,'超出 0-1 范围的湿度不伪造百分比')
    const c=cn.adapt(mk({wind:{speed:{value:10,unit:'km/h'}}}),{hours:[hmk({wind:{speed:{value:10,unit:'KT'}}}),hmk({wind:{speed:{value:10,unit:'mph'}}}),hmk({wind:{speed:{value:10,unit:'bogus'}}})]},{days:[]})
    assert.equal(c.current.wind_speed_10m,10,'km/h 不乘 3.6')
    assert.ok(Math.abs(c.hourly.wind_speed_10m[0]-18.52)<0.01,'KT 节换算为 km/h')
    assert.ok(Math.abs(c.hourly.wind_speed_10m[1]-16.09344)<0.01,'mph 换算为 km/h')
    assert.equal(c.hourly.wind_speed_10m[2],null,'未知风速单位不瞎换算')
    const winter=cn.adapt(mk({validTime:'2026-01-15T06:20:00+08:00'}),{hours:[{...mk({}),forecastTime:'2026-01-15T07:20:00+08:00'}]},{days:[]},31.23)
    assert.equal(winter.current.is_day,0,'冬季 06:20 在当地日出前，不能按固定 6 点判白天')
    const summer=cn.adapt(mk({validTime:'2026-06-15T05:30:00+08:00'}),{hours:[{...mk({}),forecastTime:'2026-06-15T06:30:00+08:00'}]},{days:[]},31.23)
    assert.equal(summer.current.is_day,1,'夏季 05:30 已日出，不能按固定 6 点判夜晚')
  }],
  ['分享参数只解码一次；显式 demo=1 才能开启演示模式，拒绝 mode=0 注入',async()=>{
    const place={id:'geo77',name:'A%20B 区',country:'中国',lat:30.5,lon:120.5,countryCode:'CN'}
    const q=share.write(place,null,false,false,0,false).query
    const opts=Object.fromEntries(new URLSearchParams(q))
    assert.equal(share.read(opts).place.name,'A%20B 区','onLoad 参数已解码一次，read 不得二次 decodeURIComponent')
    const injected=share.read({city:'p1',mode:'0'})
    assert.equal(injected.mode,null,'不带 demo=1 的分享参数不得通过 mode=0 强开演示')
    assert.equal(injected.demo,false)
    const {p}=createPage({city:'p1',mode:'0'})
    assert.equal(p.data.demo,false,'手动拼接 mode=0 的链接必须走在线天气')
    p.onUnload()
    const {p:d}=createPage()
    d.modeTap({currentTarget:{dataset:{index:3}}})
    const sq=d.onShareAppMessage().path.split('?')[1]
    const sp=share.read(Object.fromEntries(new URLSearchParams(sq)))
    assert.equal(sp.demo,true);assert.equal(sp.mode,3)
    d.onUnload()
    const opened=createPage(Object.fromEntries(new URLSearchParams(sq)))
    assert.equal(opened.p.data.demo,true);assert.equal(opened.p.data.mode,3)
    opened.p.onUnload()
  }],
  ['短重名地级市保留本地即时结果并补充在线同名地点，精选精确命中保持零请求',async()=>{
    assert.equal(search.shouldOnline(places,'朝阳',false),true,'朝阳存在重名地级市与市辖区，本地精确同名也应允许在线补充')
    assert.equal(search.shouldOnline(places,'天津',false),false,'精选热门城市精确命中仍不联网')
    assert.equal(search.shouldOnline(places,'shanghai',false),false)
    assert.equal(search.shouldOnline(places,'sjz',false),false)
    let calls=0,received=null
    const ctl=search.create(places,{isDemo:()=>false,search:()=>{calls++;return Promise.resolve([{id:991,name:'朝阳',admin1:'北京市',country:'中国',country_code:'CN',latitude:39.92,longitude:116.44,feature_code:'PPLA2'}])},onCancel(){},onResults:r=>{received=r}})
    const r=ctl.run('朝阳',0)
    assert.equal(r.online,true)
    assert.equal(r.results[0].name,'朝阳','本地结果立即返回')
    await wait(20)
    assert.equal(calls,1,'允许对短重名城市做在线补充')
    assert.ok(received&&received.results.some(x=>x.id==='geo991'),'在线返回的北京市朝阳区进入结果列表')
    ctl.cancel()
  }],
  ['网关：缓存命中不吃限流配额，并发未命中合并回源，X-Cache-Age 与上游状态码透传',async()=>{
    const prevHost=process.env.QWEATHER_HOST,prevKey=process.env.QWEATHER_KEY
    process.env.QWEATHER_HOST='sample.qweatherapi.com';process.env.QWEATHER_KEY='fake'
    let alertUp=0,airUp=0
    const fake=async url=>{
      const u=String(url)
      if(u.includes('/weatheralert/')){alertUp++;return Response.json({alerts:[]})}
      if(u.includes('/airquality/')){airUp++;await wait(40);return Response.json({indexes:[{code:'us-epa',aqi:44}],pollutants:[]})}
      if(u.includes('name=NotFound'))return new Response('{}',{status:404})
      if(u.includes('latitude=31.1'))return new Response('{}',{status:400})
      if(u.includes('latitude=31.2'))return new Response('{}',{status:429})
      return Response.json({ok:true})
    }
    const server=gwCreate(fake,{shortCache:16})
    await new Promise(r=>server.listen(0,'127.0.0.1',r))
    try{
      const base='http://127.0.0.1:'+server.address().port
      let allOk=true
      for(let i=0;i<70;i++){
        const r=await fetch(base+'/v1/cn-alerts?latitude=31.23&longitude=121.47')
        if(r.status!==200)allOk=false
      }
      assert.equal(allOk,true,'70 次相同坐标请求（缓存命中）不得触发按 IP 限流 429')
      assert.equal(alertUp,1,'70 次缓存命中只回源 1 次')
      const r1=await fetch(base+'/v1/cn-air?latitude=31.23&longitude=121.47')
      assert.equal(r1.headers.get('x-cache'),'miss')
      assert.ok(Number.isFinite(Number((await r1.json()).fetchedAt)))
      const r2=await fetch(base+'/v1/cn-air?latitude=31.23&longitude=121.47')
      assert.equal(r2.headers.get('x-cache'),'hit')
      assert.ok(r2.headers.get('x-cache-age')!==null&&Number(r2.headers.get('x-cache-age'))>=0,'缓存命中返回 X-Cache-Age')
      const settled=await Promise.all(Array.from({length:5},()=>fetch(base+'/v1/cn-air?latitude=39.90&longitude=116.40').then(r=>r.json())))
      assert.ok(settled.every(v=>v.aqi===44))
      assert.equal(airUp,2,'5 个并发同坐标缓存未命中合并为 1 次上游请求（含此前 1 次共 2 次）')
      assert.equal((await fetch(base+'/v1/forecast?latitude=31.1&longitude=121')).status,400,'上游 400 透传而非统一 502')
      assert.equal((await fetch(base+'/v1/search?name=NotFound')).status,404,'上游 404 透传')
      const r429=await fetch(base+'/v1/forecast?latitude=31.2&longitude=121')
      assert.equal(r429.status,429);assert.ok(r429.headers.get('retry-after'))
    }finally{
      await new Promise(r=>server.close(r))
      if(prevHost==null)delete process.env.QWEATHER_HOST;else process.env.QWEATHER_HOST=prevHost
      if(prevKey==null)delete process.env.QWEATHER_KEY;else process.env.QWEATHER_KEY=prevKey
    }
  }]
]

;(async()=>{
  const failures=[]
  let passed=0
  for(const [name,fn] of groups){
    try{await fn();console.log('PASS',name);passed++}
    catch(e){failures.push(name);console.log('RED',name,'->',e.message)}
  }
  if(failures.length){console.error('Failed '+failures.length+'/'+groups.length+' regression groups');process.exitCode=1;return}
  console.log('Validated '+passed+' audit regression groups')
})().catch(e=>{console.error(e);process.exitCode=1})
