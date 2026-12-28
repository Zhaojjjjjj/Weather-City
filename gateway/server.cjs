// Optional single-domain adapter. No generic proxy, keys or third-party packages.
// Node.js >= 20. Bind localhost only, run behind your own authenticated/limited HTTPS ingress.
// Routes: /v1/search, /v1/forecast, /planet/latest/... (Open-Meteo + OpenFreeMap),
//         /v1/cn-forecast, /v1/cn-air, /v1/cn-alerts (QWeather v1 via server-side key).
const http=require('node:http')
const qweather=require('./qweather.cjs')
const weather=require('../miniprogram/lib/weather')
const config={geocoding:'https://geocoding-api.open-meteo.com/v1/search',forecast:'https://api.open-meteo.com/v1/forecast',tiles:'https://tiles.openfreemap.org/planet/latest'}
// 固定上游 + 有限路径参数校验。不接受任意转发目标。
function upstream(route){
  const {pathname,searchParams:q}=new URL(route,'http://localhost')
  let target
  if(pathname==='/v1/search'){
    const name=(q.get('name')||'').trim().slice(0,65)
    if(name.length<2)return null
    target=new URL(config.geocoding)
    target.search=new URLSearchParams({name,count:16,language:'zh',format:'json'})
  }else if(pathname==='/v1/forecast'){
    if(!q.get('latitude')||!q.get('longitude'))return null
    const lat=Number(q.get('latitude')),lon=Number(q.get('longitude'))
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return null
    target=new URL(config.forecast)
    target.search=new URLSearchParams(weather.query({lat,lon}))
  }else{
    const m=pathname.match(/^\/planet\/latest\/14\/(\d{1,5})\/(\d{1,5})\.pbf$/)
    if(!m||+m[1]>=16384||+m[2]>=16384)return null
    target=new URL(config.tiles+'/14/'+Number(m[1])+'/'+Number(m[2])+'.pbf')
  }
  return target
}
// 解析并校验经纬度参数：缺省、空串与越界一律拒绝（Number('')/Number(null) 会得到 0，必须显式排除）。
function coord(params){
  const a=params.get('latitude'),b=params.get('longitude')
  if(a==null||b==null||String(a).trim()===''||String(b).trim()==='')return null
  const lat=Number(a),lon=Number(b)
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return null
  return {lat,lon}
}
// 简单 LRU（Map 迭代顺序即访问顺序）。用于瓦片与短时效响应，避免重复消耗上游配额。
function lru(max){
  const m=new Map()
  return {
    get(k){if(!m.has(k))return null;const v=m.get(k);m.delete(k);m.set(k,v);return v},
    set(k,v){if(m.has(k))m.delete(k);else if(m.size>=max)m.delete(m.keys().next().value);m.set(k,v)},
    get size(){return m.size}
  }
}
function create(fetcher=fetch,opts={}){
  let active=0,minute=0,count=0
  const ipWindow=new Map() // ip -> {minute,count}
  const tiles=lru(opts.tileCache||96)
  const short=lru(opts.shortCache||192)
  const log=opts.log||null
  function note(entry){if(log)try{log(Object.assign({ts:new Date().toISOString()},entry))}catch(e){}}
  return http.createServer(async(req,res)=>{
    const answer=(code,body,kind='application/json',extra={})=>{
      res.writeHead(code,Object.assign({'Content-Type':kind,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'},extra));res.end(body)
    }
    if(req.method!=='GET')return answer(405,'{}')
    if(req.url==='/health')return answer(200,'{"ok":true}')
    // 路径归一与鉴权：/v1/cn-air、/v1/cn-alerts、/v1/cn-forecast 分别映射到各自 QWeather 上游。
    let target,routeKind='open'
    const u=req.url||'/'
    const pathOnly=u.split('?')[0]
    if(pathOnly==='/v1/cn-forecast'){routeKind='cn-forecast';target=(()=>{try{return upstream(u.replace('/v1/cn-forecast','/v1/forecast'))}catch{return null}})()}
    else if(pathOnly==='/v1/cn-air'||pathOnly==='/v1/cn-alerts'){
      routeKind=pathOnly==='/v1/cn-air'?'cn-air':'cn-alerts'
      let params
      try{params=new URL(u,'http://x').searchParams}catch{return answer(400,'{}')}
      target=coord(params)
      if(!target)return answer(400,'{}')
    }
    else{try{target=upstream(u)}catch{}}
    if(!target)return answer(400,'{}')
    // 每 IP 与全局限流。
    const tick=Math.floor(Date.now()/60000),ip=(req.socket&&req.socket.remoteAddress)||'unknown'
    if(tick!==minute){minute=tick;count=0;ipWindow.clear()}
    const seen=ipWindow.get(ip)
    const perIp=seen&&seen.minute===tick?seen.count:0
    if(active>=8||++count>120||perIp>=60){
      note({event:'rate_limited',route:routeKind,ip})
      return answer(429,'{}')
    }
    ipWindow.set(ip,{minute:tick,count:perIp+1})
    active++
    try{
      if(routeKind==='cn-forecast'||routeKind==='cn-air'||routeKind==='cn-alerts'){
        if(!process.env.QWEATHER_KEY||!process.env.QWEATHER_HOST)return answer(503,'{}')
        const lat=routeKind==='cn-forecast'?Number(target.searchParams.get('latitude')):target.lat
        const lon=routeKind==='cn-forecast'?Number(target.searchParams.get('longitude')):target.lon
        // 坐标取 2 位小数（≈1km）做缓存键，与 QWeather 取整精度一致。
        const key=routeKind+':'+lat.toFixed(2)+','+lon.toFixed(2)
        const hit=short.get(key)
        if(hit&&hit.expires>Date.now())return answer(200,JSON.stringify(hit.value))
        let data
        if(routeKind==='cn-forecast')data=await qweather.load(lat,lon,fetcher)
        else if(routeKind==='cn-alerts')data=await qweather.loadAlerts(lat,lon,fetcher)
        else{const air=await qweather.loadAir(lat,lon,fetcher);if(!air.supported)return answer(200,JSON.stringify({providerId:'qweather',supported:false})) ;data=air}
        const ttl=routeKind==='cn-alerts'?60*1000:5*60*1000
        short.set(key,{value:data,expires:Date.now()+ttl})
        return answer(200,JSON.stringify(data))
      }
      // 透明代理路线：瓦片可长缓存（内容不可变），JSON 不缓存由客户端控制。
      const isTile=target.pathname.endsWith('.pbf')
      if(isTile){const hit=tiles.get(target.href);if(hit)return answer(200,hit,'application/vnd.mapbox-vector-tile',{'X-Cache':'hit'})}
      const r=await fetcher(target,{redirect:'error',signal:AbortSignal.timeout(8500),headers:{'user-agent':'QingYuCityWeather/0.1'}})
      if(!r.ok){note({event:'upstream_error',route:routeKind,status:r.status});return answer(r.status===429?429:502,'{}')}
      const chunks=[];let len=0
      for await(const chunk of r.body){
        len+=chunk.length
        if(len>3*1024*1024)throw new Error('payload too large')
        chunks.push(Buffer.from(chunk))
      }
      const b=Buffer.concat(chunks)
      if(isTile){tiles.set(target.href,b)}
      else JSON.parse(b.toString('utf8'))
      return answer(200,b,isTile?'application/vnd.mapbox-vector-tile':'application/json',isTile?{'X-Cache':'miss'}:{})
    }catch(e){
      note({event:'error',route:routeKind,message:String(e&&e.message||e).slice(0,120)})
      return answer(502,'{}')
    }finally{active--}
  })
}
if(require.main===module){
  const port=Number(process.env.PORT)||8088
  const log=process.env.GATEWAY_LOG==='silent'?null:line=>console.log(JSON.stringify(line))
  create(fetch,{log}).listen(port,'127.0.0.1',()=>console.log('QingYu gateway listening on 127.0.0.1:'+port))
}
module.exports={upstream,create,lru}
