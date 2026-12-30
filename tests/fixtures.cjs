// Deterministic weather fixtures for offline suites only. Never imported by app code.
const weather=require('../miniprogram/lib/weather')
const scenes=[
  {code:0,temp:24,day:1},{code:2,temp:19,day:1},{code:63,temp:16,day:1},{code:73,temp:-2,day:1},
  {code:45,temp:11,day:1},{code:95,temp:18,day:0},{code:1,temp:20,day:1,twilight:true},{code:0,temp:15,day:0}]
function points(index){
  const m=scenes[index]||scenes[0]
  const hour=m.twilight?18:m.day?10:21
  const out=Array.from({length:13},(_,i)=>{
    const h=(hour+i)%24,day=h>=6&&h<19
    const code=i<3?m.code:([63,73,45,95].includes(m.code)?3:i>7?0:2)
    const t=m.temp+Math.round(2*Math.sin(i/2.4))-(day?0:1)+(m.day?0:1)
    const p=weather.parsePoint({time:'2026-01-'+(hour+i>23?'02':'01')+'T'+('0'+h).slice(-2)+(i?':00':':15'),
      weather_code:code,is_day:day?1:0,temperature_2m:t,apparent_temperature:t-2,wind_speed_10m:index===5?28:12,
      wind_direction_10m:120,relative_humidity_2m:code>=45?87:54,precipitation:code>=51?2.4:0,
      precipitation_probability:i?(code>=51?80:code===3?25:0):null})
    p.title=i?p.clock.slice(0,2)+'时':'现在';p.range=(m.temp+3)+'° / '+(m.temp-5)+'°'
    if(m.twilight&&i===0)p.twilight=true
    p.providerId=weather.PROVIDERS.openMeteo
    return p
  })
  out.daily=weather.buildDays({time:['2026-01-01','2026-01-02','2026-01-03','2026-01-04'],
    weather_code:[m.code,2,[63,73,45,95].includes(m.code)?3:0,1],
    temperature_2m_max:[m.temp+3,m.temp+3,m.temp+3,m.temp+3],temperature_2m_min:[m.temp-5,m.temp-5,m.temp-5,m.temp-5],
    precipitation_probability_max:[null,null,40,null],sunrise:['2026-01-01T07:05'],sunset:['2026-01-01T17:20']})
  out[0].sunrise='07:05';out[0].sunset='17:20'
  out.providerId=weather.PROVIDERS.openMeteo
  return out
}
module.exports={scenes,points}
