// 功能回归：新增模块（store/search/daily/air/alerts/retry/providerId）。离线、无框架。
const assert=require('node:assert/strict')
const path=require('node:path')
const root=path.resolve(__dirname,'..')
const places=require(path.join(root,'miniprogram/lib/places'))
const weather=require(path.join(root,'miniprogram/lib/weather'))
const store=require(path.join(root,'miniprogram/lib/store'))
const search=require(path.join(root,'miniprogram/lib/search'))
let tests=0
const pass=s=>{console.log('PASS',s);tests++}
const wait=ms=>new Promise(r=>setTimeout(r,ms))

function createPage(){
  let p,storeMem={},calls=[]
  global.Page=d=>{p=d;p.setData=patch=>Object.assign(p.data,patch)}
  global.wx={
    getWindowInfo:()=>({pixelRatio:2,windowWidth:390}),
    getMenuButtonBoundingClientRect:()=>({top:48,left:292,height:32}),
    getStorageSync:k=>storeMem[k],setStorageSync:(k,v)=>{storeMem[k]=v},
    request(o){calls.push(o);return {abort(){o.aborted=true}}},
    onNetworkStatusChange(cb){p._netCb=cb;return ()=>{p._netCb=null}},
    canIUse:()=>true,setNavigationBarColor(){}
  }
  delete require.cache[require.resolve(path.join(root,'miniprogram/pages/home/home'))]
  require(path.join(root,'miniprogram/pages/home/home'));p.onLoad()
  return {p,calls,storeMem}
}
function fakeWeather(temp=20,code=0){
  const current={temperature_2m:temp,weather_code:code,time:'2026-01-01T23:30',is_day:0,wind_speed_10m:8,relative_humidity_2m:60}
  return {current,hourly:{time:['2026-01-01T23:00','2026-01-02T00:00'],temperature_2m:[18,17],weather_code:[61,73],is_day:[0,0]},daily:{time:['2026-01-01','2026-01-02'],temperature_2m_max:[24,22],temperature_2m_min:[12,8],sunrise:['2026-01-01T07:00','2026-01-02T07:01'],sunset:['2026-01-01T17:30','2026-01-02T17:31']}}
}

;(async()=>{
  // ---- search ----
  assert.equal(search.exactHit(places,'shanghai'),true)
  assert.equal(search.exactHit(places,'sjz'),true)
  assert.equal(search.exactHit(places,'湖北省武汉市'),true)
  assert.equal(search.exactHit(places,'shang'),false)
  assert.equal(search.shouldOnline(places,'shanghai',false),false,'精确拼音不应联网')
  assert.equal(search.shouldOnline(places,'shang',false),true)
  assert.equal(search.shouldOnline(places,'shanghai',true),false)
  pass('精确命中（拼音/英文/首字母/省市连写）不触发在线搜索，前缀才补充')

  {
    let calls=0,results=[]
    const ctl=search.create(places,{isDemo:()=>false,search:q=>{calls++;return Promise.resolve([{id:1,name:'剑桥',latitude:52.2,longitude:.1,country:'英国',feature_code:'PPL'}])},onCancel(){},onResults:r=>results.push(r)})
    const r1=ctl.run('shanghai',0)
    assert.equal(r1.online,false);assert.equal(r1.results[0].name,'上海')
    await wait(10);assert.equal(calls,0)
    ctl.run('剑桥',0);await wait(10);assert.equal(calls,1)
    ctl.run('cam',0);ctl.run('dub',0);await wait(10)
    assert.ok(results.length>=1)
    ctl.cancel()
  }
  pass('搜索状态机：本地优先、精确短路、模糊防抖、取消清理')

  // ---- store ----
  {
    const mem={},st={get:k=>mem[k],set:(k,v)=>{mem[k]=JSON.parse(JSON.stringify(v))}}
    const p1=places.curated[0],p2=places.curated[1],p3=places.curated[2]
    store.pushRecent(st,p1,places.restore)
    store.pushRecent(st,p2,places.restore)
    store.pushRecent(st,p3,places.restore)
    store.pushRecent(st,p1,places.restore)
    assert.deepEqual(store.loadRecent(st,places.restore).map(r=>r.id),[p1.id,p3.id,p2.id])
    for(let i=0;i<8;i++)store.pushRecent(st,{id:'x'+i,name:'X'+i,lat:1,lon:1},places.restore)
    assert.equal(store.loadRecent(st,places.restore).length,store.RECENT_MAX)
    const f0=store.toggleFavorite(st,p1,places.restore);assert.equal(f0.added,true)
    assert.equal(store.isFavorite(st,p1),true)
    const f1=store.toggleFavorite(st,p1,places.restore);assert.equal(f1.added,false)
    assert.equal(store.loadFavorites(st,places.restore).length,0)
    const now=Date.now(),pts=weather.demo(0),daily=pts.daily
    store.storeCache(st,p1,{points:pts,daily,air:null,alerts:[]},weather.PROVIDERS.openMeteo,now,weather)
    const hit=store.cacheHit(store.cacheRecord(st,p1,weather).rec,p1,weather.PROVIDERS.openMeteo,weather,now+1000)
    assert.ok(hit&&hit.daily.length===4)
    assert.equal(store.cacheHit(store.cacheRecord(st,p1,weather).rec,p1,weather.PROVIDERS.qweather,weather,now+1000),null,'provider 不一致不复用')
    assert.equal(store.cacheHit(store.cacheRecord(st,p1,weather).rec,p1,weather.PROVIDERS.openMeteo,weather,now+store.STALE+1),null,'超过 2 小时丢弃')
    const prevTime=store.cacheRecord(st,p1,weather).rec.time
    store.mergeExtras(st,p1,{air:{aqi:46,label:'优',tone:'good'}})
    const merged=store.cacheRecord(st,p1,weather).rec
    assert.equal(merged.time,prevTime,'晚到空气不改变天气时间戳')
    assert.equal(merged.air.aqi,46)
    assert.equal(store.cacheHit(merged,p1,weather.PROVIDERS.openMeteo,weather,prevTime+2000).air.aqi,46)
  }
  pass('store：最近/收藏 LRU、缓存 provider 隔离、2h 过期、extras 合并不改时间戳')

  // ---- daily / air / alerts ----
  {
    const cur={temperature_2m:20,weather_code:3,time:'2026-01-01T10:00',is_day:1,wind_speed_10m:8,relative_humidity_2m:60}
    const data={current:cur,hourly:{time:['2026-01-01T11:00'],temperature_2m:[21],weather_code:[61],is_day:[1],wind_speed_10m:[5],relative_humidity_2m:[70]},
      daily:{time:['2026-01-01','2026-01-02','2026-01-03'],weather_code:[3,61,0],temperature_2m_max:[24,22,26],temperature_2m_min:[12,11,13],sunrise:['2026-01-01T07:00','2026-01-02T07:01','2026-01-03T07:02'],sunset:['2026-01-01T17:30','2026-01-02T17:31','2026-01-03T17:32'],precipitation_probability_max:[10,80,0],uv_index_max:[3,1,5]}}
    const pts=weather.decode(data)
    assert.equal(pts.daily.length,3)
    assert.equal(pts.daily[0].day,'今天');assert.equal(pts.daily[1].day,'明天')
    assert.deepEqual(pts.daily.map(d=>d.label),['阴','小雨','晴'])
    assert.equal(pts.daily[1].rain,'80%')
    assert.equal(pts[0].sunrise,'07:00');assert.equal(pts[0].sunset,'17:30')
    assert.equal(pts[0].providerId,'open-meteo')
    assert.deepEqual(weather.aqiInfo(46),{aqi:46,label:'优',tone:'good'})
    assert.deepEqual(weather.aqiInfo(178),{aqi:178,label:'中度污染',tone:'poor'})
    assert.equal(weather.parseAir({current:{us_aqi:46,pm2_5:11.4}}).pm25,11)
    assert.equal(weather.parseAir({current:{}}),null)
    const alerts=weather.parseAlerts({alerts:[
      {id:'b',eventType:{name:'大风'},color:{code:'blue'},headline:'某地大风蓝色预警',description:'d',issuedTime:'2025-10-24T11:19+08:00'},
      {id:'r',eventType:{name:'暴雨'},color:{code:'red'},headline:'某地暴雨红色预警',description:'x'}]})
    assert.equal(alerts[0].color,'red');assert.equal(alerts[1].event,'大风')
    assert.equal(alerts.length,2)
    assert.deepEqual(weather.parseAlerts({alerts:[]}),[])
  }
  pass('多日预报、日出日落、AQI 分级、预警排序与未知字段兜底')

  // ---- page ----
  {
    const {p,calls}=createPage()
    const fc=()=>calls.filter(o=>o.url.includes('/forecast'))
    const airCalls=()=>calls.filter(o=>o.url.includes('air-quality'))
    fc()[0].fail({errMsg:'offline'})
    await wait(5)
    assert.equal(p.data.source,'暂无实况')
    assert.equal(p._failCount,1)
    assert.equal(p.retryDelay(),30000,'首次失败 30 秒后重试')
    p._failCount=2;assert.equal(p.retryDelay(),60000)
    p._failCount=3;assert.equal(p.retryDelay(),120000)
    p._netCb({isConnected:true})
    await wait(5)
    assert.ok(fc().length>=2,'网络恢复触发刷新')
    fc().at(-1).success({statusCode:200,data:fakeWeather()})
    await wait(5)
    assert.equal(p._failCount,0)
    assert.equal(p.data.daily.length,2)
    assert.ok(airCalls().length>=1,'空气独立请求')
    assert.equal(calls.filter(o=>o.url.includes('cn-alerts')).length,0,'未配置国内网关不请求预警')
    const before=calls.length
    p.openSearch();p.searchValue('shanghai',0)
    await wait(450)
    assert.equal(calls.filter(o=>o.url.includes('geocoding')).length,0,'精确拼音不发网络地名请求')
    p.searchValue('shang',0);await wait(450)
    assert.ok(calls.length>before&&calls.some(o=>o.url.includes('geocoding')),'前缀仍请求在线补充')
    p.closeSearch()
    p.toggleFavorite();assert.equal(p.data.isFavorite,true);assert.equal(p.data.favorites.length,1)
    const share=p.onShareAppMessage();assert.ok(share.title.includes('上海'))
    p.toggleFavorite();assert.equal(p.data.isFavorite,false)
    p.onUnload()
  }
  pass('页面：失败退避 30/60/120s、网络恢复刷新、空气独立、预警未配置不发、精确拼音零请求、收藏与分享')

  // domestic gateway
  {
    const conf=require(path.join(root,'miniprogram/lib/config'))
    const old={f:conf.domesticForecast,a:conf.domesticAir,l:conf.domesticAlerts}
    conf.domesticForecast='https://api.example.com/v1/cn-forecast';conf.domesticAir='';conf.domesticAlerts=''
    const {p,calls}=createPage()
    const domP=places.domestic.find(x=>x.name==='上海')
    p.select(domP,false)
    const fore=calls.filter(o=>o.url.endsWith('/v1/cn-forecast')).at(-1)
    // 网关 /v1/cn-forecast 返回 qweather.adapt 的归一结构（和风原始响应在服务端转换）。
    const cn=require(path.join(root,'gateway/qweather.cjs'))
    const stamp=new Date().toISOString().slice(0,16)+'Z'
    const adapted=cn.adapt(
      {validTime:stamp,condition:{code:'401',text:'中雪'},temperature:{value:-2},humidity:.8,wind:{direction:{degree:180},speed:{value:2,unit:'m/s'}},metadata:{attributions:['测试来源']}},
      {hours:[]},
      {days:[{forecastStartTime:stamp,temperatureMax:{value:7},temperatureMin:{value:-4},astro:{sunrise:stamp,sunset:stamp},daytime:{condition:{code:'400',text:'小雪'}}}]})
    fore.success({statusCode:200,data:adapted})
    await wait(5)
    assert.equal(p.data.point.providerId,'qweather')
    assert.equal(p.data.provider,'和风天气')
    assert.ok(calls.some(o=>o.url.endsWith('/v1/cn-air')),'空气走派生国内路径')
    assert.ok(calls.some(o=>o.url.endsWith('/v1/cn-alerts')),'预警走派生国内路径')
    calls.filter(o=>o.url.endsWith('/v1/cn-air')).at(-1).success({statusCode:200,data:{providerId:'qweather',aqi:68,pm25:33,primary:'PM2.5'}})
    calls.filter(o=>o.url.endsWith('/v1/cn-alerts')).at(-1).success({statusCode:200,data:{providerId:'qweather',alerts:[{id:'1',eventType:{name:'大风'},color:{code:'blue'},headline:'上海大风蓝色预警',description:'x'}]}})
    await wait(5)
    assert.equal(p.data.air.aqi,68);assert.equal(p.data.alerts.length,1)
    assert.equal(p.data.alerts[0].color,'blue')
    p.onUnload()
    Object.assign(conf,{domesticForecast:old.f,domesticAir:old.a,domesticAlerts:old.l})
  }
  pass('国内网关：预报/空气/预警走派生端点，providerId 与显示名分离')

  console.log('Validated '+tests+' feature groups')
})().catch(e=>{console.error(e);process.exitCode=1})
