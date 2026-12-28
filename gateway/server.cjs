// Optional single-domain adapter. No generic proxy, keys or third-party packages.
// Node.js >= 20. Bind localhost only, run behind your own authenticated/limited HTTPS ingress.
const http=require('node:http')
const qweather=require('./qweather.cjs')
const weather=require('../miniprogram/lib/weather')
const config={geocoding:'https://geocoding-api.open-meteo.com/v1/search',forecast:'https://api.open-meteo.com/v1/forecast',tiles:'https://tiles.openfreemap.org/planet/latest'}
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
function create(fetcher=fetch){
  let active=0,minute=0,count=0
  return http.createServer(async(req,res)=>{
    const answer=(code,body,kind='application/json')=>{
      res.writeHead(code,{'Content-Type':kind,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(body)
    }
    if(req.method!=='GET')return answer(405,'{}')
    if(req.url==='/health')return answer(200,'{"ok":true}')
    const domestic=req.url.startsWith('/v1/cn-forecast?')
    let target
    try{target=upstream(domestic?req.url.replace('/v1/cn-forecast?','/v1/forecast?'):req.url)}catch{}
    if(!target)return answer(400,'{}')
    const tick=Math.floor(Date.now()/60000)
    if(tick!==minute){minute=tick;count=0}
    if(active>=8||++count>120)return answer(429,'{}')
    active++
    try{
      if(domestic){
        if(!process.env.QWEATHER_KEY||!process.env.QWEATHER_HOST)return answer(503,'{}')
        const lat=Number(target.searchParams.get('latitude')),lon=Number(target.searchParams.get('longitude'))
        const data=await qweather.load(lat,lon,fetcher)
        return answer(200,JSON.stringify(data))
      }
      const r=await fetcher(target,{redirect:'error',signal:AbortSignal.timeout(8500),headers:{'user-agent':'QingYuCityWeather/0.1'}})
      if(!r.ok)return answer(r.status===429?429:502,'{}')
      const chunks=[];let len=0
      for await(const chunk of r.body){
        len+=chunk.length
        if(len>3*1024*1024)throw new Error('payload too large')
        chunks.push(Buffer.from(chunk))
      }
      const b=Buffer.concat(chunks)
      if(!target.pathname.endsWith('.pbf'))JSON.parse(b.toString('utf8'))
      answer(200,b,target.pathname.endsWith('.pbf')?'application/vnd.mapbox-vector-tile':'application/json')
    }catch{answer(502,'{}')}finally{active--}
  })
}
if(require.main===module){
  const port=Number(process.env.PORT)||8088
  create().listen(port,'127.0.0.1',()=>console.log('QingYu gateway listening on 127.0.0.1:'+port))
}
module.exports={upstream,create}
