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

function createPage(options){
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
  require(path.join(root,'miniprogram/pages/home/home'));p.onLoad(options)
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
    const now=Date.now(),pts=require('./fixtures.cjs').points(0),res=weather.demo(0),daily=res.daily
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
    store.touchHit(st,p1,merged,weather,now+9*60000)
    const touched=store.cacheRecord(st,p1).rec
    assert.equal(touched.time,now,'LRU 访问不得延长天气寿命')
    assert.equal(store.cacheHit(touched,p1,weather.PROVIDERS.openMeteo,weather,now+store.STALE),null)
    const partial=store.storeCache(st,p2,{points:[pts[0]]},weather.PROVIDERS.openMeteo,now)
    assert.equal(store.cacheHit(partial,p2,weather.PROVIDERS.openMeteo,weather,now+1),partial,'只返回当前天气也能缓存')
    const old=store.storeCache(st,p3,{points:[pts[0]],dataAt:now-185*60000},weather.PROVIDERS.openMeteo,now)
    assert.equal(store.cacheHit(old,p3,weather.PROVIDERS.openMeteo,weather,now+60*60000),null,'获取时间不可掩盖源数据过期（超过 1h 整点容差 + 2h 寿命）')
  }
  pass('store：最近/收藏 LRU、缓存 provider 隔离、2h 过期、extras 合并不改时间戳')

  // ---- daily / air / alerts ----
  {
    const cur={temperature_2m:20,weather_code:3,time:'2026-01-01T10:00',is_day:1,wind_speed_10m:8,relative_humidity_2m:60}
    const data={current:cur,hourly:{time:['2026-01-01T11:00'],temperature_2m:[21],weather_code:[61],is_day:[1],wind_speed_10m:[5],relative_humidity_2m:[70]},
      daily:{time:['2026-01-01','2026-01-02','2026-01-03'],weather_code:[3,61,0],temperature_2m_max:[24,22,26],temperature_2m_min:[12,11,13],sunrise:['2026-01-01T07:00','2026-01-02T07:01','2026-01-03T07:02'],sunset:['2026-01-01T17:30','2026-01-02T17:31','2026-01-03T17:32'],precipitation_probability_max:[10,80,0],uv_index_max:[3,1,5]}}
    data.hourly.precipitation_probability=[0]
    const decoded=weather.decode(data),pts=decoded.points
    assert.equal(decoded.daily.length,3)
    assert.equal(decoded.daily[0].day,'今天');assert.equal(decoded.daily[1].day,'明天')
    assert.deepEqual(decoded.daily.map(d=>d.label),['阴','小雨','晴'])
    assert.equal(decoded.daily[1].rain,'80%')
    assert.equal(pts[0].sunrise,'07:00');assert.equal(pts[0].sunset,'17:30')
    assert.equal(pts[0].providerId,'open-meteo')
    assert.equal(pts[1].rain,'0%','真实零概率不能当成无数据')
    assert.equal(pts[0].rain,'','当前实况不凭空生成概率')
    data.daily.temperature_2m_min[0]=null
    assert.equal(weather.decode(data).daily[0].day,'明天','第一天缺失不能错标日期')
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
    const ranked=weather.parseAlerts({alerts:[
      {id:'expired',color:{code:'red'},expireTime:'2025-01-01T19:00+08:00'},
      {id:'cancelled',color:{code:'red'},messageType:'cancel'},
      ...Array.from({length:4},(_,i)=>({id:'low'+i,color:{code:'blue'}})),
      {id:'urgent',color:{code:'red'},expireTime:'2026-01-02T19:00+08:00'}]},Date.parse('2026-01-02T00:00Z'))
    assert.deepEqual(ranked.map(a=>a.id),['urgent','low0','low1','low2'])
    assert.equal(ranked[0].expiresAt,Date.parse('2026-01-02T11:00Z'))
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
    for(const delay of [60000,120000]){
      p.refresh();fc().at(-1).fail({errMsg:'offline'});await wait(5)
      assert.equal(p.retryDelay(),delay,'同城连续失败实际递增退避')
    }
    p._netCb({isConnected:true})
    await wait(5)
    assert.ok(fc().length>=2,'网络恢复触发刷新')
    fc().at(-1).success({statusCode:200,data:fakeWeather()})
    await wait(5)
    assert.equal(p._failCount,0)
    assert.equal(p.data.daily.length,2)
    assert.ok(airCalls().length>=1,'空气独立请求')
    assert.equal(calls.filter(o=>o.url.includes('cn-alerts')).length,0,'未配置国内网关不请求预警')
    assert.equal(p.data.availability.alerts.status,'unsupported')
    p.chooseHour({currentTarget:{dataset:{index:1}}})
    const hour=p.data.point.time
    const shared=p.onShareAppMessage()
    assert.match(shared.title,/预报/)
    assert.ok(shared.path.includes('city=p0')&&shared.path.includes(encodeURIComponent(hour)))
    p.refresh();fc().at(-1).success({statusCode:200,data:fakeWeather(21)});await wait(5)
    assert.equal(p.data.point.time,hour,'同城刷新不得退出仍有效的逐时选择')
    assert.equal(p.data.availability.current.status,'live')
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
    p.chooseHour({currentTarget:{dataset:{index:1}}})
    const hourTime=p.data.point.time
    const hourShare=p.onShareTimeline()
    assert.match(hourShare.title,/预报/)
    p.onUnload()
    const opened=createPage(Object.fromEntries(new URLSearchParams(hourShare.query)))
    assert.equal(opened.p.data.city.id,'p0')
    opened.calls.filter(o=>o.url.includes('/forecast')).at(-1).success({statusCode:200,data:fakeWeather()})
    await wait(5)
    assert.equal(opened.p.data.point.time,hourTime,'分享时段在重新取数后仍被选中')
    assert.ok(opened.calls.some(o=>o.url.includes('/forecast')),'分享打开必须取真实数据')
    opened.p.onUnload()
    const live=createPage()
    live.calls.filter(o=>o.url.includes('/forecast')).at(-1).success({statusCode:200,data:fakeWeather()})
    await wait(5)
    live.p.openSearch();live.p.searchValue('Dublin',0)
    await wait(450)
    assert.ok(live.calls.some(o=>o.url.includes('geocoding')),'演示外可联网补充搜索')
    live.p.closeSearch()
    assert.ok(live.calls.some(o=>o.url.includes('geocoding')&&o.aborted),'关闭搜索中止在途地名请求')
    live.p.onUnload()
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
      {hours:[{forecastTime:new Date(Date.now()+3600000).toISOString(),condition:{code:305},temperature:{value:3},precipitation:{probability:.8,amount:{value:2.5}}}]},
      {days:[{forecastStartTime:stamp,temperatureMax:{value:7},temperatureMin:{value:-4},astro:{sunrise:stamp,sunset:stamp},daytime:{condition:{code:'400',text:'小雪'},precipitation:{probability:.01}},nighttime:{precipitation:{probability:.95}}}]})
    fore.success({statusCode:200,data:adapted})
    await wait(5)
    assert.equal(p.data.point.providerId,'qweather')
    assert.equal(p.data.provider,'和风天气')
    assert.equal(p.data.points[1].rain,'80%');assert.equal(p.data.points[1].precipitation,2.5)
    assert.equal(p.data.daily[0].rain,'95%')
    assert.ok(calls.some(o=>o.url.endsWith('/v1/cn-air')),'空气走派生国内路径')
    assert.ok(calls.some(o=>o.url.endsWith('/v1/cn-alerts')),'预警走派生国内路径')
    calls.filter(o=>o.url.endsWith('/v1/cn-air')).at(-1).success({statusCode:200,data:{providerId:'qweather',aqi:68,pm25:33,primary:'PM2.5'}})
    calls.filter(o=>o.url.endsWith('/v1/cn-alerts')).at(-1).success({statusCode:200,data:{providerId:'qweather',alerts:[{id:'1',eventType:{name:'大风'},color:{code:'blue'},headline:'上海大风蓝色预警',description:'x'}]}})
    await wait(5)
    assert.equal(p.data.air.aqi,68);assert.equal(p.data.alerts.length,1)
    assert.equal(p.data.alerts[0].color,'blue')
    assert.equal(p.data.availability.alerts.status,'live')
    p.refresh()
    calls.filter(o=>o.url.endsWith('/v1/cn-forecast')).at(-1).fail({errMsg:'offline'})
    calls.filter(o=>o.url.endsWith('/v1/cn-alerts')).at(-1).success({statusCode:200,data:{alerts:[]}})
    await wait(5)
    assert.equal(p.data.source,'上次缓存')
    assert.equal(p.data.availability.alerts.status,'empty','无预警和天气失败独立')
    p.refresh()
    calls.filter(o=>o.url.endsWith('/v1/cn-alerts')).at(-1).success({statusCode:200,data:{error:'bad payload'}})
    await wait(5)
    assert.equal(p.data.availability.alerts.status,'unavailable','错误响应不能显示无预警')
    p.fetchAlerts(domP,p._epoch)
    calls.filter(o=>o.url.endsWith('/v1/cn-alerts')).at(-1).success({statusCode:200,data:{alerts:[{id:'expires',color:{code:'red'},expireTime:new Date(Date.now()+60000).toISOString()}]}})
    await wait(5)
    const clock=Date.now
    try{Date.now=()=>clock()+61000;p.checkFreshness()}finally{Date.now=clock}
    assert.equal(p.data.alerts.length,0,'预警过期时无需等待服务器清除')
    assert.equal(p.data.availability.alerts.status,'unavailable')
    p.onUnload()
    Object.assign(conf,{domesticForecast:old.f,domesticAir:old.a,domesticAlerts:old.l})
  }
  pass('国内网关：预报/空气/预警走派生端点，providerId 与显示名分离')

  {
    const availability=require('../miniprogram/lib/availability')
    const airOld=weather.parseAir({current:{us_aqi:46,time:'2026-01-01T08:00'},utc_offset_seconds:28800})
    assert.equal(availability.airFresh({...airOld,receivedAt:Date.now()}),false,'旧空气数据不算新鲜')
    const airNow=weather.parseAir({current:{us_aqi:46,time:new Date(Date.now()+28800000).toISOString().slice(0,16)},utc_offset_seconds:28800})
    assert.equal(availability.airFresh({...airNow,receivedAt:Date.now()}),true,'当前空气数据新鲜')
    const gw=require('../gateway/qweather.cjs')
    const base=new Date().toISOString()
    const cap=gw.adapt({validTime:base,condition:{code:'100'},temperature:{value:20}},
      {hours:Array.from({length:14},(_,i)=>({forecastTime:new Date(Date.now()+(i+1)*3600e3).toISOString(),condition:{code:'101'},temperature:{value:21}}))},{days:[]})
    assert.equal(cap.hourly.time.length,12,'网关逐时上限12小时')
    assert.equal(weather.decode(cap).points.length,13)
    const conf=require('../miniprogram/lib/config')
    const old={f:conf.domesticForecast,l:conf.domesticAlerts}
    conf.domesticForecast='https://api.example.com/v1/cn-forecast';conf.domesticAlerts=''
    const {p,calls}=createPage()
    p._net.forecast=()=>Promise.reject(new Error('offline'))
    p.select(places.domestic.find(x=>x.name==='上海'),false)
    await wait(5)
    assert.ok(calls.some(o=>o.url.endsWith('/v1/cn-alerts')),'主天气失败仍独立请求预警')
    assert.equal(p.data.availability.current.status,'unavailable')
    p.onUnload()
    Object.assign(conf,{domesticForecast:old.f,domesticAlerts:old.l})
  }
  pass('空气时效按源时间判断；预警不依赖天气成功')

  {
    const share=require('../miniprogram/lib/share')
    const city=places.merge('Dublin',[{id:77,name:'都柏林',country:'爱尔兰',country_code:'IE',latitude:53.35,longitude:-6.26}]).find(p=>p.id==='geo77')
    const query=share.write(city,null,false,false,0,false).query
    const incoming=share.read(Object.fromEntries(new URLSearchParams(query)))
    assert.equal(incoming.place.name,'都柏林');assert.equal(incoming.place.lon,-6.26)
    assert.equal(share.read({city:'geo77',name:'bad',lat:'',lon:'0'}).place,undefined)
    const {p,calls}=createPage({city:'p1',time:'2026-01-02T00:00'})
    assert.equal(p.data.city.name,'北京')
    calls.find(o=>o.url.endsWith('/forecast')).success({statusCode:200,data:fakeWeather()})
    await wait(5)
    assert.equal(p.data.active,1);assert.equal(p.data.point.time,'2026-01-02T00:00')
    assert.equal(p.data.availability.current.localTime,'23:30')
    p.onUnload()
  }
  pass('分享入口：预报时段恢复、在线搜索点还原、拒绝缺失坐标')

  {
    const {p,storeMem, calls}=createPage({city:'p0',demo:'1'})
    const tap=index=>({currentTarget:{dataset:{index}}})
    assert.match(p.onShareAppMessage().title,/TinySky/)
    p.chooseDay(tap(1))
    assert.equal(p.data.detailDay.day,'明天')
    assert.equal(p.data.detailDay.uv,2)
    assert.deepEqual(p.data.detailDay.hours,[])
    p.chooseDay(tap(1));assert.equal(p.data.detailDay,null)
    p.chooseDay(tap(2));p.chooseHour(tap(3));assert.equal(p.data.detailDay,null)
    p.chooseDay(tap(1));p.chooseCity({currentTarget:{dataset:{group:'hot',index:1}}})
    assert.equal(p.data.detailDay,null)
    assert.equal(p.data.recent.length,1)
    p.toggleFavorite();p.clearRecent()
    assert.equal(p.data.recent.length,0);assert.deepEqual(storeMem[store.KEYS.RECENT],[])
    assert.equal(p.data.favorites.length,1)
    for(const place of places.curated.slice(2,14)){p.select(place,true);p.toggleFavorite()}
    assert.equal(p.data.favorites.length,12);assert.equal(p.data.isFavorite,false)
    assert.ok(p.data.favorites.some(x=>x.id==='p1'),'满额不得丢掉旧收藏')
    p.removeFavorite(tap(0));assert.equal(p.data.favorites.length,11)
    p.toggleFavorite();assert.equal(p.data.isFavorite,true)
    p.removeFavorite(tap(0));assert.equal(p.data.isFavorite,false)
    p.modeTap(tap(7));assert.equal(p.data.oldGradient,'')
    p.chooseDay(tap(1));assert.equal(p.data.detailDay.hours[0].clock,'00:00')
    assert.equal(p.data.detailDay.hours[0].index,3)
    assert.equal(calls.length,0)
    p.onUnload()
  }
  pass('新名称、逐日详情、城市切换、历史清空与收藏满额保护')
  {
    const conf=require('../miniprogram/lib/config'),old=conf.domesticAlerts
    conf.domesticAlerts='https://api.example.com/v1/cn-alerts'
    try{
      const {p,calls}=createPage()
      const lastAlert=()=>calls.filter(o=>o.url===conf.domesticAlerts).at(-1)
      assert.ok(calls.some(o=>o.url===conf.forecast))
      lastAlert().success({statusCode:200,data:{alerts:[{id:'warn',headline:'强风'}]}})
      await wait(5)
      for(let i=0;i<2;i++){
        p.refresh();lastAlert().fail({errMsg:'offline'});await wait(5)
        assert.equal(p.data.alerts[0].id,'warn');assert.equal(p.data.availability.alerts.status,'cache')
      }
      const tiles=()=>calls.filter(o=>o.url.endsWith('.pbf'))
      tiles()[0].fail({errMsg:'offline'});await wait(5)
      assert.equal(p.data.mapStatus,'unavailable')
      const n=tiles().length;p.retryMap();p.retryMap()
      assert.equal(tiles().length,2*n);assert.equal(p.data.mapStatus,'loading')
      p.select(places.curated.find(x=>!x.domestic),false)
      assert.equal(p.data.alerts.length,0);assert.equal(p.data.availability.alerts.status,'unsupported')
      p.onUnload()
    }finally{conf.domesticAlerts=old}
  }
  pass('独立预警端点、重复失败保留缓存、地图独立重试、海外切换')
  {
    const {p}=createPage({city:'p0',demo:'1'})
    let zoom=1,dx=0
    p._engine={beginGesture(){},endGesture(){},magnify(f){return zoom*=f},pan(x){dx+=x},destroy(){}}
    p.touchStart({touches:[{x:80,y:100},{x:160,y:100}]})
    p.touchMove({touches:[{x:40,y:100},{x:200,y:100}]})
    p.touchEnd({touches:[]})
    assert.equal(zoom,2,'CanvasTouch x/y 也支持双指缩放')
    assert.equal(p.data.zoom,2)
    p.touchStart({touches:[{clientX:80,clientY:100}]})
    p.touchMove({touches:[{clientX:105,clientY:100}]})
    assert.equal(dx,25)
    p.touchEnd({touches:[]});p.onUnload()
  }
  pass('小程序 CanvasTouch 与浏览器坐标均可缩放和平移')
  console.log('Validated '+tests+' feature groups')
})().catch(e=>{console.error(e);process.exitCode=1})
