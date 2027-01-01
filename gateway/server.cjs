// Optional single-domain adapter. No generic proxy, keys or third-party packages.
// Node.js >= 20. Bind localhost only, run behind your own authenticated/limited HTTPS ingress.
// Routes: /v1/search, /v1/forecast, /v1/air, /planet/latest/... (Open-Meteo + OpenFreeMap),
//         /v1/cn-forecast, /v1/cn-air, /v1/cn-alerts (QWeather v1 via server-side key).
const http=require('node:http')
const qweather=require('./qweather.cjs')
const weather=require('../miniprogram/lib/weather')
const MAX_BODY=3*1024*1024
const config={geocoding:'https://geocoding-api.open-meteo.com/v1/search',forecast:'https://api.open-meteo.com/v1/forecast',air:'https://air-quality-api.open-meteo.com/v1/air-quality',tiles:'https://tiles.openfreemap.org/planet/latest'}
// 固定上游 + 有限路径参数校验。不接受任意转发目标。
function upstream(route){
  const {pathname,searchParams:q}=new URL(route,'http://localhost')
  let target
  if(pathname==='/v1/search'){
    const name=(q.get('name')||'').trim().slice(0,65)
    if(name.length<2)return null
    target=new URL(config.geocoding)
    target.search=new URLSearchParams({name,count:16,language:'zh',format:'json'})
  }else if(pathname==='/v1/forecast'||pathname==='/v1/air'){
    const p=coord(q)
    if(!p)return null
    const air=pathname==='/v1/air'
    target=new URL(air?config.air:config.forecast)
    target.search=new URLSearchParams(air?weather.airQuery(p):weather.query(p))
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
  const inflight=new Map()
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
    if(['/v1/cn-forecast','/v1/cn-air','/v1/cn-alerts'].includes(pathOnly)){
      routeKind=pathOnly.slice(4)
      let params
      try{params=new URL(u,'http://x').searchParams}catch{return answer(400,'{}')}
      target=coord(params)
      if(!target)return answer(400,'{}')
    }
    else{try{target=upstream(u)}catch{}}
    if(!target)return answer(400,'{}')
    const cnRoute=routeKind==='cn-forecast'||routeKind==='cn-air'||routeKind==='cn-alerts'
    const cnKey=cnRoute?routeKind+':'+target.lat.toFixed(2)+','+target.lon.toFixed(2):null
    const cacheHeaders=(storedAt)=>({'X-Cache':'hit','X-Cache-Age':String(Math.max(0,Math.floor((Date.now()-storedAt)/1000)))})
    if(cnRoute){
      const hit=short.get(cnKey),now=Date.now()
      if(hit&&hit.expires>now)return answer(200,JSON.stringify(hit.value),'application/json',cacheHeaders(hit.storedAt))
    }else if(target.pathname.endsWith('.pbf')){
      const entry=tiles.get(target.href)
      if(entry)return answer(200,entry.buf,'application/vnd.mapbox-vector-tile',cacheHeaders(entry.storedAt))
    }
    const tick=Math.floor(Date.now()/60000),ip=(req.socket&&req.socket.remoteAddress)||'unknown'
    if(tick!==minute){minute=tick;count=0;ipWindow.clear()}
    const seen=ipWindow.get(ip)
    const perIp=seen&&seen.minute===tick?seen.count:0
    if(active>=8||++count>120||perIp>=60){
      note({event:'rate_limited',route:routeKind})
      return answer(429,'{}','application/json',{'Retry-After':String(active>=8?1:60-Math.floor(Date.now()/1000)%60)})
    }
    ipWindow.set(ip,{minute:tick,count:perIp+1})
    active++
    const started=Date.now()
    res.once('finish',()=>note({event:'request',route:routeKind,status:res.statusCode,durationMs:Date.now()-started}))
    try{
      if(cnRoute){
        if(!process.env.QWEATHER_KEY||!process.env.QWEATHER_HOST)return answer(503,'{}')
        const {lat,lon}=target,ttl=routeKind==='cn-alerts'?60*1000:5*60*1000
        let job=inflight.get(cnKey)
        if(!job){
          job=(async()=>{
            if(routeKind==='cn-forecast')return qweather.load(lat,lon,fetcher)
            if(routeKind==='cn-alerts')return qweather.loadAlerts(lat,lon,fetcher)
            const air=await qweather.loadAir(lat,lon,fetcher)
            return air.supported?air:{providerId:'qweather',supported:false}
          })().then(data=>{
            inflight.delete(cnKey)
            const now=Date.now()
            if(!(data.providerId==='qweather'&&data.supported===false))short.set(cnKey,{value:data,expires:now+ttl,storedAt:now})
            return data
          },err=>{inflight.delete(cnKey);throw err})
          inflight.set(cnKey,job)
        }
        const data=await job
        return answer(200,JSON.stringify(data),'application/json',{'X-Cache':'miss','X-Cache-Age':'0'})
      }
      const isTile=target.pathname.endsWith('.pbf')
      const r=await fetcher(target,{redirect:'error',signal:AbortSignal.timeout(8500),headers:{'user-agent':'WeatherCity/0.1'}})
      if(!r.ok){
        note({event:'upstream_error',route:routeKind,status:r.status})
        const code=[400,404].includes(r.status)?r.status:r.status===429?429:502
        const retry=r.headers&&typeof r.headers.get==='function'?r.headers.get('retry-after'):null
        return answer(code,'{}','application/json',code===429?{'Retry-After':/^\d+$/.test(retry||'')?retry:'60'}:{})
      }
      const chunks=[];let len=0
      for await(const chunk of r.body){
        len+=chunk.length
        if(len>MAX_BODY)throw new Error('payload too large')
        chunks.push(Buffer.from(chunk))
      }
      const b=Buffer.concat(chunks)
      if(isTile)tiles.set(target.href,{buf:b,storedAt:Date.now()})
      else JSON.parse(b.toString('utf8'))
      return answer(200,b,isTile?'application/vnd.mapbox-vector-tile':'application/json',isTile?{'X-Cache':'miss','X-Cache-Age':'0'}:{})
    }catch(e){
      note({event:'error',route:routeKind,reason:e?.name==='TimeoutError'?'timeout':'upstream'})
      return answer(502,'{}')
    }finally{active--}
  })
}
if(require.main===module){
  const port=Number(process.env.PORT)||8088
  const log=process.env.GATEWAY_LOG==='silent'?null:line=>console.log(JSON.stringify(line))
  create(fetch,{log}).listen(port,'127.0.0.1',()=>console.log('Weather City gateway listening on 127.0.0.1:'+port))
}
module.exports={upstream,create,lru}
