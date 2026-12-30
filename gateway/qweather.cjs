// Optional server-side QWeather v1 adapter. Never import this module in the Mini Program.
// Server host and key come from the operator. No browser/mini-program secrets.
// 注意：国内网关（/v1/cn-forecast、/v1/cn-air、/v1/cn-alerts）各自独立调用上游，网关层按坐标短缓存减少配额消耗。
const weather=require('../miniprogram/lib/weather')
const codeMap={100:0,101:2,102:1,103:1,104:3,300:80,301:81,302:95,303:95,304:96,305:61,306:63,307:65,308:82,309:51,310:82,311:82,312:82,313:66,314:63,315:65,316:82,317:82,318:82,399:61,400:71,401:73,402:75,403:75,404:71,405:71,406:85,407:85,408:73,409:75,410:75,499:71,500:45,501:45,502:45,503:45,504:45,507:45,508:45,509:45,510:45,511:45,512:45,513:45,514:45,515:45}
function local(s){
 if(typeof s!=='string'||!/([+-]\d\d:\d\d|Z)$/.test(s))return ''
 const stamp=Date.parse(s)
 return Number.isFinite(stamp)?new Date(stamp+28800000).toISOString().slice(0,16):''
}
function probability(r){
 const v=r?.precipitation?.probability
 return Number.isFinite(v)&&v>=0&&v<=1?v*100:null
}
function dailyRain(d){
 const day=probability(d.daytime),night=probability(d.nighttime)
 return {rain:day===null?night:night===null?day:Math.max(day,night),
   rainPeriod:day===null?(night===null?'':'夜间'):night===null?'白天':'昼夜最高'}
}
const WIND_TO_KMH={'m/s':3.6,'km/h':1,'kn':1.852,'kt':1.852,'mph':1.609344}
function windKmh(speed){
 if(!speed||!Number.isFinite(speed.value))return null
 const unit=String(speed.unit||'m/s').toLowerCase()
 return Object.prototype.hasOwnProperty.call(WIND_TO_KMH,unit)?speed.value*WIND_TO_KMH[unit]:null
}
function humidityPct(h){
 return Number.isFinite(h)&&h>=0&&h<=1?h*100:null
}
const ZENITH_DEG=90.833,OBLIQUITY_MAX_DEG=23.45,STANDARD_MERIDIAN_DEG=120,DEG=Math.PI/180
function approxLight(time,lat,lon){
 if(!time||!Number.isFinite(lat))return +time.slice(11,13)>=6&&+time.slice(11,13)<18
 const y=+time.slice(0,4),m=+time.slice(5,7),d=+time.slice(8,10)
 const dayOfYear=Math.floor(Date.UTC(y,m-1,d)/86400000)-Math.floor(Date.UTC(y,0,1)/86400000)+1
 const b=2*Math.PI*(dayOfYear-81)/364
 const decl=OBLIQUITY_MAX_DEG*DEG*Math.sin(2*Math.PI*(284+dayOfYear)/365)
 const la=lat*DEG
 const cosH=(Math.cos(ZENITH_DEG*DEG)-Math.sin(la)*Math.sin(decl))/(Math.cos(la)*Math.cos(decl))
 if(cosH<=-1)return true
 if(cosH>=1)return false
 const hourAngleDeg=Math.acos(cosH)/DEG
 const eotMin=9.87*Math.sin(2*b)-7.53*Math.cos(b)-1.5*Math.sin(b)
 const meridian=Number.isFinite(lon)?lon:STANDARD_MERIDIAN_DEG
 const localNoon=12-(meridian-STANDARD_MERIDIAN_DEG)/15-eotMin/60
 const rise=localNoon-hourAngleDeg/15,set=localNoon+hourAngleDeg/15
 const t=+time.slice(11,13)+(+time.slice(14,16))/60
 return t>=rise&&t<set
}
function adapt(current,hourly,daily,lat,lon){
 const days=(daily.days||[]).map(d=>({date:local(d.forecastStartTime).slice(0,10),max:d.temperatureMax?.value,min:d.temperatureMin?.value,rise:local(d.astro?.sunrise),set:local(d.astro?.sunset),
  code:d.daytime?.condition?.code,label:d.daytime?.condition?.text,...dailyRain(d),uv:d.uvIndexMax}))
 const convert=(row,time)=>{
  const key=+row.condition?.code
  const day=days.find(d=>d.date===time.slice(0,10))
  const light=day?.rise&&day.set?(time>=day.rise&&time<day.set):approxLight(time,lat,lon)
  return {time,temperature_2m:row.temperature?.value,weather_code:codeMap[key]??999,originalLabel:row.condition?.text,
    is_day:light?1:0,wind_speed_10m:windKmh(row.wind?.speed),
    wind_direction_10m:row.wind?.direction?.degree,relative_humidity_2m:humidityPct(row.humidity),
    apparent_temperature:row.feelsLike?.value,precipitation:row.precipitation?.amount?.value,precipitation_probability:probability(row)}
 }
 const now=convert(current,local(current.validTime))
 if(!now.time||!Number.isFinite(now.temperature_2m))throw Error('Malformed current weather')
 const hours=(hourly.hours||[]).map(h=>convert(h,local(h.forecastTime))).filter(v=>v.time>now.time).sort((a,b)=>a.time.localeCompare(b.time)).slice(0,12)
 const columns=Object.fromEntries(Object.keys(now).map(k=>[k,hours.map(p=>p[k])]))
 return {provider:'QWeather',providerId:'qweather',attributions:[...new Set([current,hourly,daily].flatMap(r=>r.metadata?.attributions||[]))],utc_offset_seconds:28800,
   current:now,hourly:columns,
   daily:{time:days.map(d=>d.date),sunrise:days.map(d=>d.rise),sunset:days.map(d=>d.set),temperature_2m_min:days.map(d=>d.min),temperature_2m_max:days.map(d=>d.max),
     weather_code:days.map(d=>d.code==null?null:(codeMap[+d.code]??999)),
     precipitation_probability_max:days.map(d=>d.rain),uv_index_max:days.map(d=>d.uv),
     rows:days.map(d=>({date:d.date,max:d.max,min:d.min,sunrise:d.rise,sunset:d.set,code:d.code==null?null:(codeMap[+d.code]??999),label:d.label,rain:d.rain,rainPeriod:d.rainPeriod,uv:d.uv}))}}
}
function configOf(env){
 const host=env.QWEATHER_HOST,key=env.QWEATHER_KEY
 if(!host||!key||!/^[a-z0-9.-]+\.qweatherapi\.com$/i.test(host))throw Error('Missing QWeather configuration')
 return {host,key}
}
async function get(url,fetcher,opts={}){
 const r=await fetcher(url,{headers:opts.headers||{},redirect:'error',signal:AbortSignal.timeout(opts.timeout||7500)})
 if(!r.ok)throw Error('Unavailable: '+r.status)
 return r.json()
}
async function getWeather(host,key,part,lat,lon,query,fetcher){
 const url=new URL('https://'+host+'/weather/v1/'+part+'/'+lat.toFixed(2)+'/'+lon.toFixed(2))
 url.search=new URLSearchParams({lang:'zh',localTime:'false',...query})
 return get(url,fetcher,{headers:{'X-QW-Api-Key':key}})
}
async function load(lat,lon,fetcher=fetch,env=process.env){
 const {host,key}=configOf(env)
 const [current,hourly,daily]=await Promise.all([
  getWeather(host,key,'current',lat,lon,{},fetcher),
  getWeather(host,key,'hourly',lat,lon,{hours:14},fetcher).catch(()=>({})),
  getWeather(host,key,'daily',lat,lon,{days:4},fetcher).catch(()=>({}))])
 return adapt(current,hourly,daily,lat,lon)
}
// 预警：QWeather v1 天气预警（天气预警/气象灾害预警）。返回统一结构 {providerId:'qweather', alerts, attributions}。
async function loadAlerts(lat,lon,fetcher=fetch,env=process.env){
 const {host,key}=configOf(env)
 const url=new URL('https://'+host+'/weatheralert/v1/current/'+lat.toFixed(2)+'/'+lon.toFixed(2))
 url.search=new URLSearchParams({lang:'zh'})
 const data=await get(url,fetcher,{headers:{'X-QW-Api-Key':key}})
 if(!Array.isArray(data.alerts))throw Error('Malformed alerts')
 return {providerId:'qweather',alerts:data.alerts,attributions:(data.metadata&&data.metadata.attributions)||[]}
}
// 空气质量：只使用与 Open-Meteo us_aqi 同口径的 us-epa。
async function loadAir(lat,lon,fetcher=fetch,env=process.env){
 const {host,key}=configOf(env)
 const url=new URL('https://'+host+'/airquality/v1/current/'+lat.toFixed(2)+'/'+lon.toFixed(2))
 url.search=new URLSearchParams({lang:'zh'})
 const data=await get(url,fetcher,{headers:{'X-QW-Api-Key':key}})
 const indexes=Array.isArray(data.indexes)?data.indexes:[]
 // qaqi 为 0–10 刻度，不能与 0–500 的 aqi 混用；只接受能明确对应 0–500 刻度的指数。
 const idx=indexes.find(x=>x&&x.code==='us-epa'&&Number.isFinite(x.aqi))
 const pm=(Array.isArray(data.pollutants)?data.pollutants:[]).find(x=>x&&x.code==='pm2p5')
 const pm25=pm&&pm.concentration&&Number.isFinite(pm.concentration.value)?pm.concentration.value:null
 const raw=idx?idx.aqi:null
 const info=weather.aqiInfo(raw)
 return {providerId:'qweather',aqi:info?info.aqi:null,pm25:pm25==null?null:Math.round(pm25),
   primary:idx&&idx.primaryPollutant&&idx.primaryPollutant.name?idx.primaryPollutant.name:'',
   attributions:(data.metadata&&data.metadata.attributions)||[],supported:!!info,fetchedAt:Date.now()}
}
module.exports={load,loadAlerts,loadAir,adapt,configOf}
