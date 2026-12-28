// Optional server-side QWeather v1 adapter. Never import this module in the Mini Program.
// Server host and key come from the operator. No browser/mini-program secrets.
const codeMap={100:0,101:2,102:1,103:1,104:3,300:80,301:81,302:95,303:95,304:96,305:61,306:63,307:65,308:82,309:51,310:82,311:82,312:82,313:66,314:63,315:65,316:82,317:82,318:82,399:61,400:71,401:73,402:75,403:75,404:71,405:71,406:85,407:85,408:73,409:75,410:75,499:71,500:45,501:45,502:45,503:45,504:45,507:45,508:45,509:45,510:45,511:45,512:45,513:45,514:45,515:45}
function local(s){
 if(typeof s!=='string'||!/([+-]\d\d:\d\d|Z)$/.test(s))return ''
 const stamp=Date.parse(s)
 return Number.isFinite(stamp)?new Date(stamp+28800000).toISOString().slice(0,16):''
}
function adapt(current,hourly,daily){
 const days=(daily.days||[]).map(d=>({date:local(d.forecastStartTime).slice(0,10),max:d.temperatureMax?.value,min:d.temperatureMin?.value,rise:local(d.astro?.sunrise),set:local(d.astro?.sunset)}))
 const convert=(row,time)=>{
  const key=+row.condition?.code
  const day=days.find(d=>d.date===time.slice(0,10))
  const light=day?.rise&&day.set?(time>=day.rise&&time<day.set):(+time.slice(11,13)>=6&&+time.slice(11,13)<18)
  const speed=row.wind?.speed
  return {time,temperature_2m:row.temperature?.value,weather_code:codeMap[key]??999,originalLabel:row.condition?.text,
    is_day:light?1:0,wind_speed_10m:Number.isFinite(speed?.value)?speed.value*(speed.unit==='m/s'?3.6:1):null,
    wind_direction_10m:row.wind?.direction?.degree,relative_humidity_2m:Number.isFinite(row.humidity)?row.humidity*100:null,
    apparent_temperature:row.feelsLike?.value,precipitation:row.precipitation?.amount?.value}
 }
 const now=convert(current,local(current.validTime))
 if(!now.time||!Number.isFinite(now.temperature_2m))throw Error('Malformed current weather')
 const hours=(hourly.hours||[]).map(h=>convert(h,local(h.forecastTime))).filter(v=>v.time>now.time).sort((a,b)=>a.time.localeCompare(b.time))
 const columns=Object.fromEntries(Object.keys(now).map(k=>[k,hours.map(p=>p[k])]))
 return {provider:'QWeather',attributions:[...new Set([current,hourly,daily].flatMap(r=>r.metadata?.attributions||[]))],utc_offset_seconds:28800,
   current:now,hourly:columns,daily:{time:days.map(d=>d.date),sunrise:days.map(d=>d.rise),sunset:days.map(d=>d.set),temperature_2m_min:days.map(d=>d.min),temperature_2m_max:days.map(d=>d.max)}}
}
async function load(lat,lon,fetcher=fetch,env=process.env){
 const host=env.QWEATHER_HOST,key=env.QWEATHER_KEY
 if(!host||!key||!/^[a-z0-9.-]+\.qweatherapi\.com$/i.test(host))throw Error('Missing QWeather configuration')
 async function get(part,query){
  const url=new URL('https://'+host+'/weather/v1/'+part+'/'+lat.toFixed(2)+'/'+lon.toFixed(2))
  url.search=new URLSearchParams({lang:'zh',localTime:'false',...query})
  const r=await fetcher(url,{headers:{'X-QW-Api-Key':key},redirect:'error',signal:AbortSignal.timeout(7500)})
  if(!r.ok)throw Error('Unavailable: '+r.status)
  return r.json()
 }
 const [current,hourly,daily]=await Promise.all([get('current',{}),get('hourly',{hours:14}).catch(()=>({})),get('daily',{days:2}).catch(()=>({}))])
 return adapt(current,hourly,daily)
}
module.exports={load,adapt}
