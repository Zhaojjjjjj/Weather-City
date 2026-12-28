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
    speed:r.wind_speed_10m||0,twilight:day&&(hr===6||hr===17||hr===18)
  }
}
function decode(data) {
  const now=parsePoint(data&&data.current)
  if(!now)throw new Error('天气数据格式不完整')
  now.title='现在'
  if(data.provider==='QWeather'){
    now.provider='和风天气';now.attributions=(data.attributions||[]).join('\n')
    if(data.current.originalLabel)now.label=data.current.originalLabel
  }
  const points=[now],hourly=data.hourly||{}
  if(Array.isArray(hourly.time))hourly.time.forEach((t,i)=>{
    if(points.length>=13 || !t || t<=now.time)return
    const obj={}
    fields.split(',').forEach(k=>{obj[k]=hourly[k]&&hourly[k][i]})
    obj.time=t;obj.originalLabel=hourly.originalLabel&&hourly.originalLabel[i]
    const p=parsePoint(obj)
    if(p){if(data.provider==='QWeather'&&obj.originalLabel)p.label=obj.originalLabel;p.title=p.clock.slice(0,2)+'时';points.push(p)}
  })
  const days=data.daily||{}
  points.forEach(p=>{
    const n=(days.time||[]).indexOf(p.time.slice(0,10))
    p.range=n<0?'':round((days.temperature_2m_max||[])[n],'°')+' / '+round((days.temperature_2m_min||[])[n],'°')
    const rise=(days.sunrise||[])[n],set=(days.sunset||[])[n]
    if(rise&&set){
      const mins=s=>Number(s.slice(11,13))*60+Number(s.slice(14,16))
      p.twilight=p.day && Math.min(Math.abs(mins(p.time)-mins(rise)),Math.abs(mins(set)-mins(p.time)))<48
    }
  })
  return points
}
const fields='temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m'
function query(p){return {latitude:p.lat,longitude:p.lon,timezone:'auto',forecast_days:2,current:fields,hourly:fields,daily:'temperature_2m_max,temperature_2m_min,sunrise,sunset',wind_speed_unit:'kmh',temperature_unit:'celsius',precipitation_unit:'mm'}}
const modes=[
  {title:'晴天',code:0,temp:24,day:1}, {title:'多云',code:2,temp:19,day:1},
  {title:'下雨',code:63,temp:16,day:1}, {title:'下雪',code:73,temp:-2,day:1},
  {title:'起雾',code:45,temp:11,day:1}, {title:'雷雨',code:95,temp:18,day:0},
  {title:'落日',code:1,temp:20,day:1}, {title:'夜晚',code:0,temp:15,day:0}
]
function demo(index) {
  const m=modes[index]||modes[0]
  const hour=index===6?18:m.day?10:21
  return Array.from({length:13},(_,i)=>{
    const h=(hour+i)%24,day=h>=6&&h<19
    const code=i<3?m.code:([63,73,45,95].includes(m.code)?3:i>7?0:2)
    const t=m.temp+Math.round(2*Math.sin(i/2.4))-(day?0:1)+(m.day?0:1)
    const p=parsePoint({time:'2026-01-'+(hour+i>23?'02':'01')+'T'+('0'+h).slice(-2)+(i?':00':':15'),
      weather_code:code,is_day:day?1:0,temperature_2m:t,apparent_temperature:t-2,wind_speed_10m:index===5?28:12,
      wind_direction_10m:120,relative_humidity_2m:code>=45?87:54,precipitation:code>=51?2.4:0})
    p.title=i?p.clock.slice(0,2)+'时':'示例';p.range=(m.temp+3)+'° / '+(m.temp-5)+'°'
    return p
  })
}
module.exports={type,parsePoint,decode,query,modes,demo,windDirection}
