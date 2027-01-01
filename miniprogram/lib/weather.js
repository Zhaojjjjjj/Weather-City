// 天气与空气、预警字段归一化：对外只暴露 providerId，显示名留在 UI 层。
// Open-Meteo 的 current 由格点模型计算，不冒充站点实测。时间统一用响应城市当地 ISO 字符串。
const labels={0:'晴',1:'晴间多云',2:'多云',3:'阴',45:'雾',48:'冻雾',51:'毛毛雨',53:'小雨',55:'绵雨',56:'冻毛雨',57:'冻毛雨',61:'小雨',63:'中雨',65:'大雨',66:'冻雨',67:'强冻雨',71:'小雪',73:'中雪',75:'大雪',77:'雪粒',80:'阵雨',81:'强阵雨',82:'暴雨',85:'阵雪',86:'强阵雪',95:'雷雨',96:'雷雨伴冰雹',99:'强雷雨伴冰雹'}
function type(code){
  if(!Object.prototype.hasOwnProperty.call(labels,code))return 'unknown'
  if(code>=95)return 'storm'
  if((code>=71&&code<=77)||code===85||code===86)return 'snow'
  if(code>=51)return 'rain'
  if(code===45||code===48)return 'fog'
  return ['clear','partly','cloud','overcast'][code]
}
function round(n,suffix){return Number.isFinite(n)?Math.round(n)+(suffix||''):'—'}
function probability(n){return Number.isFinite(n)&&n>=0&&n<=100?Math.round(n)+'%':''}
const PROVIDERS={openMeteo:'open-meteo',qweather:'qweather'}
function providerName(id){return id===PROVIDERS.qweather?'和风天气':'Open-Meteo'}
function providerIdOf(data){
  if(!data)return PROVIDERS.openMeteo
  if(data.provider==='QWeather'||data.providerId===PROVIDERS.qweather)return PROVIDERS.qweather
  return PROVIDERS.openMeteo
}
function windDirection(d){return Number.isFinite(d)?['北','东北','东','东南','南','西南','西','西北'][Math.round(((d%360)+360)%360/45)%8]+'风':'风速'}
function parsePoint(r) {
  if(!r || typeof r.time!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(r.time)||!Number.isFinite(r.temperature_2m)||!Number.isInteger(r.weather_code)||![0,1].includes(r.is_day)) return null
  const code=r.weather_code, sky=type(code), day=r.is_day===1
  const hr=Number(r.time.slice(11,13))
  return {
    time:r.time,clock:r.time.slice(11,16),date:r.time.slice(5,10).replace('-','/'),
    code,sky,day,temp:round(r.temperature_2m),feels:round(r.apparent_temperature,'°'),
    label:labels[code]||'天气未知',
    icon:day?sky:(sky==='clear'?'moon':sky==='partly'?'mooncloud':sky),
    wind:round(r.wind_speed_10m),windLabel:windDirection(r.wind_direction_10m),
    direction:r.wind_direction_10m||0,humidity:round(r.relative_humidity_2m,'%'),
    precipitation:Number.isFinite(r.precipitation)?Number(r.precipitation.toFixed(1)):null,
    rain:probability(r.precipitation_probability),
    speed:r.wind_speed_10m||0,twilight:day&&(hr===6||hr===17||hr===18),
    sunrise:'',sunset:'',uv:''
  }
}
function hourText(s){return /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d/.test(s||'')?s.slice(11,16):''}
function dayText(s){return /^\d{4}-\d\d-\d\d/.test(s||'')?s.slice(5,10).replace('-','/'):''}
function mins(s){return Number(s.slice(11,13))*60+Number(s.slice(14,16))}
function isDayport(p,rise,set){
  if(!rise||!set)return true
  return !(p.time<rise||p.time>=set)
}
const WEEK=['周日','周一','周二','周三','周四','周五','周六']
function dayLabel(time,base){
  const d=new Date(time+'T00:00:00Z'),diff=(d-Date.parse(base+'T00:00:00Z'))/86400000
  return diff===0?'今天':diff===1?'明天':WEEK[d.getUTCDay()]||''
}
// 多日预报：Open-Meteo 为 parallel arrays；QWeather 适配层为 daily.rows。
function buildDays(daily,base){
  const times=Array.isArray(daily.time)?daily.time:[]
  const rows=Array.isArray(daily.rows)?daily.rows:null
  const out=[]
  for(let n=0;n<Math.min(times.length,7);n++){
    const time=String(times[n]||'')
    if(!/^\d{4}-\d\d-\d\d$/.test(time)||!Number.isFinite(Date.parse(time)))continue
    const src=rows&&rows[n]?rows[n]:null
    const max=src?src.max:(daily.temperature_2m_max||[])[n]
    const min=src?src.min:(daily.temperature_2m_min||[])[n]
    if(!Number.isFinite(max)||!Number.isFinite(min))continue
    const code=src?src.code:(daily.weather_code||[])[n]
    const sky=type(code)
    const rise=src?src.sunrise:(daily.sunrise||[])[n]
    const set=src?src.sunset:(daily.sunset||[])[n]
    const label=(src&&src.label)||(code==null?'天气未知':labels[code]||'天气未知')
    const rain=src?src.rain:(daily.precipitation_probability_max||[])[n]
    const uv=src?src.uv:(daily.uv_index_max||[])[n]
    out.push({date:dayText(time),day:dayLabel(time,base||times[0]),max:round(max),min:round(min),sky,
      code:Number.isInteger(code)?code:-1,label,icon:sky,
      rain:probability(rain),rainPeriod:probability(rain)?((src&&src.rainPeriod)||'降水概率'):'',uv:Number.isFinite(uv)?Math.round(uv):'',
      sunrise:hourText(rise),sunset:hourText(set)})
  }
  return out
}
function decode(data) {
  const now=parsePoint(data&&data.current)
  if(!now)throw new Error('天气数据格式不完整')
  const providerId=providerIdOf(data)
  now.title='现在';now.providerId=providerId
  if(providerId===PROVIDERS.qweather){
    now.attributions=(data.attributions||[]).join('\n')
    if(data.current.originalLabel)now.label=data.current.originalLabel
  }
  const points=[now],hourly=data.hourly||{}
  if(Array.isArray(hourly.time))hourly.time.forEach((t,i)=>{
    if(points.length>=13 || !t || t<=now.time)return
    const obj={}
    hourlyFields.split(',').forEach(k=>{obj[k]=hourly[k]&&hourly[k][i]})
    obj.time=t;obj.originalLabel=hourly.originalLabel&&hourly.originalLabel[i]
    const p=parsePoint(obj)
    if(p){
      if(providerId===PROVIDERS.qweather&&obj.originalLabel)p.label=obj.originalLabel
      p.title=p.clock.slice(0,2)+'时';p.providerId=providerId;points.push(p)
    }
  })
  const days=data.daily||{}
  const rows=Array.isArray(days.rows)?days.rows:null
  const dayIndex=t=>rows?rows.findIndex(r=>String(r&&r.date||'').slice(0,10)===t.slice(0,10)):(days.time||[]).indexOf(t.slice(0,10))
  points.forEach(p=>{
    const n=dayIndex(p.time)
    const row=n>=0&&rows?rows[n]:null
    const max=row?row.max:(days.temperature_2m_max||[])[n]
    const min=row?row.min:(days.temperature_2m_min||[])[n]
    p.range=(Number.isFinite(max)||Number.isFinite(min))?round(max,'°')+' / '+round(min,'°'):''
    const rise=row?row.sunrise:(days.sunrise||[])[n],set=row?row.sunset:(days.sunset||[])[n]
    p.sunrise=hourText(rise);p.sunset=hourText(set)
    if(rise&&set){
      p.twilight=p.day&&isDayport(p,rise,set)&&Math.min(Math.abs(mins(p.time)-mins(rise)),Math.abs(mins(p.time)-mins(set)))<48
    }
  })
  const daily=buildDays(days,now.time.slice(0,10))
  const attributions=now.attributions||(Array.isArray(data.attributions)?data.attributions.join('\n'):'')
  return {points,daily,providerId,attributions,dataAt:localStamp(now.time,data.utc_offset_seconds),demo:false}
}
const fields='temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m'
const hourlyFields=fields+',precipitation_probability'
function query(p){return {latitude:p.lat,longitude:p.lon,timezone:'auto',forecast_days:5,current:fields,hourly:hourlyFields,daily:'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max,uv_index_max',wind_speed_unit:'kmh',temperature_unit:'celsius',precipitation_unit:'mm'}}
function airQuery(p){return {latitude:p.lat,longitude:p.lon,current:'us_aqi,pm2_5',timezone:'auto'}}
function localStamp(value,offset){
  const t=typeof value==='string'&&Number.isFinite(offset)?Date.parse(value+'Z')-offset*1000:NaN
  return Number.isFinite(t)?t:null
}
function instant(value){
  const t=typeof value==='string'&&/(?:Z|[+-]\d\d:\d\d)$/i.test(value)?Date.parse(value):NaN
  return Number.isFinite(t)?t:null
}
// 空气质量：Open-Meteo 返回 current.us_aqi / pm2_5；QWeather 由 qweather.cjs 归一成 {aqi,label,tone,pm25,primary}。
// us_aqi 分级（US EPA）。仅作显示，不作为健康建议。
const AQI_LEVELS=[
  {max:50,label:'优',tone:'good'},{max:100,label:'良',tone:'fair'},{max:150,label:'轻度污染',tone:'mild'},
  {max:200,label:'中度污染',tone:'poor'},{max:300,label:'重度污染',tone:'bad'},{max:Infinity,label:'严重污染',tone:'hazard'}
]
function aqiInfo(aqi){
  if(!Number.isFinite(aqi)||aqi<0)return null
  const v=Math.round(aqi)
  const band=AQI_LEVELS.find(b=>v<=b.max)||AQI_LEVELS[AQI_LEVELS.length-1]
  return {aqi:v,label:band.label,tone:band.tone}
}
function parseAir(data){
  if(!data||typeof data!=='object')return null
  let raw=null,pm=null,primary='',dataAt=null,time=''
  if(data.current&&typeof data.current==='object'){
    raw=Number.isFinite(data.current.us_aqi)?data.current.us_aqi:null
    pm=Number.isFinite(data.current.pm2_5)?Math.round(data.current.pm2_5):null
    dataAt=localStamp(data.current.time,data.utc_offset_seconds);time=data.current.time||''
  }else if(data.aqi!=null){
    raw=Number(data.aqi);pm=Number.isFinite(data.pm25)?Math.round(data.pm25):null;primary=String(data.primary||'')
    if(Number.isFinite(data.fetchedAt)){dataAt=data.fetchedAt;time=new Date(data.fetchedAt+28800000).toISOString().slice(0,16)}
  }
  const info=aqiInfo(raw)
  if(!info)return null
  return {aqi:info.aqi,label:info.label,tone:info.tone,pm25:pm,primary,providerId:providerIdOf(data),
    dataAt,time,
    credits:Array.isArray(data.attributions)?data.attributions.join('\n'):''}
}
// 预警：QWeather v1 alerts 结构（Open-Meteo 无预警数据）。统一成有限字段；未知颜色归为蓝。
const ALERT_COLORS=['red','orange','yellow','blue']
function parseAlerts(data,now=Date.now()){
  if(!data||!Array.isArray(data.alerts))return []
  const action=a=>String(a.messageType&&a.messageType.code||a.messageType||'').toLowerCase()
  const superseded=new Set()
  for(const a of data.alerts){
    if(a&&['update','cancel'].includes(action(a))&&Array.isArray(a.messageType.supersedes)){
      a.messageType.supersedes.forEach(id=>superseded.add(String(id)))
    }
  }
  const out=[]
  for(const a of data.alerts){
    if(!a||typeof a!=='object')continue
    const expiresAt=instant(a.expireTime)
    if(action(a)==='cancel'||superseded.has(String(a.id))||expiresAt!==null&&expiresAt<=now)continue
    const event=a.eventType&&a.eventType.name?String(a.eventType.name).slice(0,40):'气象预警'
    const raw=String(a.color&&a.color.code||'').toLowerCase()
    const color=ALERT_COLORS.includes(raw)?raw:(a.severity==='extreme'||a.severity==='severe'?'red':a.severity==='moderate'?'yellow':'blue')
    const headline=String(a.headline||'').slice(0,120)
    out.push({id:String(a.id||event+':'+out.length),event,color,headline:headline||event,
      description:String(a.description||a.headline||'').slice(0,240),
      instruction:String(a.instruction||'').slice(0,240),
      issuedAt:instant(a.issuedTime),expiresAt})
  }
  const rank={red:4,orange:3,yellow:2,blue:1}
  return out.sort((x,y)=>rank[y.color]-rank[x.color]||(y.issuedAt||0)-(x.issuedAt||0)).slice(0,4)
}
const modes=[
  {title:'晴天',code:0,temp:24,day:1}, {title:'多云',code:2,temp:19,day:1},
  {title:'下雨',code:63,temp:16,day:1}, {title:'下雪',code:73,temp:-2,day:1},
  {title:'起雾',code:45,temp:11,day:1}, {title:'雷雨',code:95,temp:18,day:0},
  {title:'落日',code:1,temp:20,day:1}, {title:'夜晚',code:0,temp:15,day:0}
]
function demo(index) {
  const m=modes[index]||modes[0]
  const hour=index===6?18:m.day?10:21
  const sample=(i,now)=>{
    const h=(hour+i)%24,day=h>=6&&h<19
    const code=i<3?m.code:([63,73,45,95].includes(m.code)?3:i>7?0:2)
    const t=m.temp+Math.round(2*Math.sin(i/2.4))-(day?0:1)+(m.day?0:1)
    return {time:'2026-01-0'+(1+Math.floor((hour+i)/24))+'T'+('0'+h).slice(-2)+(now?':15':':00'),
      weather_code:code,is_day:day?1:0,temperature_2m:t,apparent_temperature:t-2,wind_speed_10m:index===5?28:12,
      wind_direction_10m:120,relative_humidity_2m:code>=45?87:54,precipitation:code>=51?2.4:0,
      precipitation_probability:now?null:(code>=51?80:code===3?25:0)}
  }
  const rows=Array.from({length:13},(_,i)=>sample(i,i===0)),hours=rows.slice(1)
  const col=k=>hours.map(r=>r[k])
  const sunset=index===6?'2026-01-01T18:40':'2026-01-01T17:20'
  const data={current:rows[0],utc_offset_seconds:28800,attributions:[],
    hourly:{time:col('time'),temperature_2m:col('temperature_2m'),apparent_temperature:col('apparent_temperature'),
      relative_humidity_2m:col('relative_humidity_2m'),is_day:col('is_day'),precipitation:col('precipitation'),
      weather_code:col('weather_code'),wind_speed_10m:col('wind_speed_10m'),wind_direction_10m:col('wind_direction_10m'),
      precipitation_probability:col('precipitation_probability')},
    daily:{time:['2026-01-01','2026-01-02','2026-01-03','2026-01-04'],
      weather_code:[m.code,2,[63,73,45,95].includes(m.code)?3:0,1],
      temperature_2m_max:Array(4).fill(m.temp+3),temperature_2m_min:Array(4).fill(m.temp-5),
      precipitation_probability_max:[null,null,40,null],uv_index_max:[3,2,2,4],
      sunrise:['2026-01-01T07:05','2026-01-02T07:06','2026-01-03T07:06','2026-01-04T07:07'],
      sunset:[sunset,'2026-01-02T17:21','2026-01-03T17:22','2026-01-04T17:23']}}
  return {...decode(data),demo:true}
}
module.exports={type,parsePoint,decode,query,airQuery,modes,demo,windDirection,providerName,providerIdOf,PROVIDERS,aqiInfo,parseAir,parseAlerts,buildDays,localStamp}
