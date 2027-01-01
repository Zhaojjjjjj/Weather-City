// 网关回归：固定路由、瓦片缓存、国内端点、按 IP 限流、错误路径。无外网。
const assert=require('node:assert/strict')
const {upstream,create,lru}=require('../gateway/server.cjs')
const qweather=require('../gateway/qweather.cjs')
const weather=require('../miniprogram/lib/weather')
assert.equal(upstream('/v1/search?name=上海').searchParams.get('name'),'上海')
assert.equal(upstream('/v1/forecast?latitude=30&longitude=119').searchParams.get('timezone'),'auto')
assert.equal(upstream('/v1/forecast?latitude=301&longitude=119'),null)
const airURL=upstream('/v1/air?latitude=31&longitude=121&current=other')
assert.equal(airURL.origin+airURL.pathname,'https://air-quality-api.open-meteo.com/v1/air-quality')
assert.equal(airURL.searchParams.get('current'),'us_aqi,pm2_5')
assert.equal(airURL.searchParams.get('timezone'),'auto')
assert.equal(upstream('/v1/air?latitude=&longitude=121'),null)
assert.equal(upstream('/planet/latest/14/16384/8000.pbf'),null)
assert.equal(upstream('/planet/latest/14/0/8000.pbf').hostname,'tiles.openfreemap.org')
assert.equal(upstream('/unrelated'),null)

// LRU：超过容量先驱逐最久未用
{
  const c=lru(2);c.set('a',1);c.set('b',2);c.get('a');c.set('c',3)
  assert.equal(c.get('b'),null);assert.equal(c.get('a'),1);assert.equal(c.get('c'),3)
}

;(async()=>{
  let tileHits=0,forecastHits=0
  const server=create(async target=>{
    if(target.pathname==='/v1/air-quality')return Response.json({current:{us_aqi:46,pm2_5:11}})
    if(target.pathname.endsWith('.pbf')){tileHits++;return new Response(Buffer.from([1,2,3]))}
    forecastHits++;return new Response(JSON.stringify({city:target.searchParams.get('name')||'forecast'}))
  },{tileCache:4,shortCache:8})

  // QWeather 适配层：预警与空气归一
  const point={validTime:new Date().toISOString().slice(0,16)+'Z',condition:{code:'401',text:'中雪'},temperature:{value:-2},humidity:.8,wind:{direction:{degree:180},speed:{value:2,unit:'m/s'}},metadata:{attributions:['测试来源']}}
  const adapted=qweather.adapt(point,{hours:[{...point,forecastTime:new Date(Date.now()+3600e3).toISOString().slice(0,16)+'Z'}]},{days:[{forecastStartTime:point.validTime,temperatureMax:{value:7},temperatureMin:{value:-4},astro:{sunrise:point.validTime,sunset:point.validTime},daytime:{condition:{code:'400',text:'小雪'}},uvIndexMax:2}]})
  assert.equal(adapted.providerId,'qweather')
  assert.equal(adapted.daily.rows.length,1)
  assert.equal(weather.decode(adapted).points[0].sky,'snow')
  assert.equal(adapted.daily.rows[0].uv,2)

  const alertsData={metadata:{attributions:['https://developer.qweather.com/attribution.html']},alerts:[{id:'1',eventType:{name:'大风'},color:{code:'blue'},headline:'x',description:'y'}]}
  const airData={metadata:{attributions:[]},indexes:[{code:'us-epa',aqi:46,name:'AQI (US)',primaryPollutant:{name:'PM 2.5'}},{code:'qaqi',aqi:.9}],pollutants:[{code:'pm2p5',concentration:{value:11.0,unit:'μg/m3'}}]}
  const fake=async url=>{
    if(String(url).includes('/weatheralert/'))return Response.json(alertsData)
    if(String(url).includes('/airquality/'))return Response.json(airData)
    return Response.json(point)
  }
  const qserver=create(fake,{shortCache:8})
  await new Promise(r=>qserver.listen(0,'127.0.0.1',r))
  const prevHost=process.env.QWEATHER_HOST,prevKey=process.env.QWEATHER_KEY
  process.env.QWEATHER_HOST='sample.qweatherapi.com';process.env.QWEATHER_KEY='fake'
  try{
    const qbase='http://127.0.0.1:'+qserver.address().port
    const air=await (await fetch(qbase+'/v1/cn-air?latitude=31.23&longitude=121.47')).json()
    assert.equal(air.aqi,46);assert.equal(air.pm25,11);assert.equal(air.providerId,'qweather')
    const al=await (await fetch(qbase+'/v1/cn-alerts?latitude=31.23&longitude=121.47')).json()
    assert.equal(al.alerts.length,1);assert.equal(al.providerId,'qweather')
    // 缓存：同一取整坐标（2 位小数）第二次不再打上游；不同取整坐标各自请求
    let up=0
    const counted=create(async url=>{up++;return fake(url)},{shortCache:8})
    await new Promise(r=>counted.listen(0,'127.0.0.1',r))
    try{
      const cb='http://127.0.0.1:'+counted.address().port
      await fetch(cb+'/v1/cn-alerts?latitude=31.230&longitude=121.470')
      await fetch(cb+'/v1/cn-alerts?latitude=31.234&longitude=121.474')
      assert.equal(up,1,'同取整坐标预警短缓存命中')
      await fetch(cb+'/v1/cn-alerts?latitude=31.24&longitude=121.48')
      assert.equal(up,2,'不同取整坐标各自请求')
    }finally{await new Promise(r=>counted.close(r))}
    assert.equal((await fetch(qbase+'/v1/cn-air?latitude=91&longitude=0')).status,400)
    assert.equal((await fetch(qbase+'/v1/cn-air')).status,400,'缺省坐标拒绝')
    assert.equal((await fetch(qbase+'/v1/cn-air?latitude=&longitude=')).status,400,'空坐标拒绝')
    assert.equal((await fetch(qbase+'/v1/cn-alerts?latitude=abc&longitude=121')).status,400,'非法坐标拒绝')
    assert.equal((await fetch(qbase+'/v1/cn-forecast?latitude=%20&longitude=121')).status,400,'天气和附加接口使用同样的坐标校验')
  }finally{
    qserver.close()
    if(prevHost==null)delete process.env.QWEATHER_HOST;else process.env.QWEATHER_HOST=prevHost
    if(prevKey==null)delete process.env.QWEATHER_KEY;else process.env.QWEATHER_KEY=prevKey
  }

  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  try{
    const base='http://127.0.0.1:'+server.address().port
    const go=async path=>await fetch(base+path)
    assert.deepEqual(await (await go('/v1/search?name=Shanghai')).json(),{city:'Shanghai'})
    assert.equal((await go('/other')).status,400)
    assert.equal((await go('/health')).status,200)
    assert.equal(weather.parseAir(await (await go('/v1/air?latitude=31&longitude=121')).json()).aqi,46)
    // 瓦片缓存：第二次命中内存，不再请求上游
    const t1=await go('/planet/latest/14/1/2.pbf');assert.equal(t1.headers.get('x-cache'),'miss')
    const t2=await go('/planet/latest/14/1/2.pbf');assert.equal(t2.headers.get('x-cache'),'hit')
    assert.equal(tileHits,1)
    assert.ok(forecastHits>=1)
    // 未配置和风密钥时国内端点 503
    assert.equal((await go('/v1/cn-forecast?latitude=31&longitude=121')).status,503)
    let limited=false
    for(let i=0;i<70;i++){
      const response=await go('/v1/search?name=Shanghai')
      if(response.status!==429)continue
      assert.match(response.headers.get('retry-after')||'',/^\d+$/)
      limited=true;break
    }
    assert.ok(limited,'每 IP 限流实际返回 429')
    console.log('PASS optional gateway: fixed routes, tile cache, cn routes, per-IP rate limit, error paths')
  }finally{server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
