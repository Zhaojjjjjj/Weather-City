const conf=require('./config')
const tiles=require('./tiles')
const {decode,query,parseAir,parseAlerts,localStamp,PROVIDERS}=require('./weather')
// 国内网关路径推导：domesticAir / domesticAlerts 未单独配置时，按 domesticForecast 同前缀推导。
function sibling(url,suffix){
  if(!url)return ''
  return url.replace(/\/cn-forecast\/?$/,'')+'/'+suffix
}
function endpoints(){
  const domestic=conf.domesticForecast
  return {
    forecast:conf.forecast,
    air:conf.air,
    cnForecast:domestic,
    cnAir:conf.domesticAir||sibling(domestic,'cn-air'),
    cnAlerts:conf.domesticAlerts||sibling(domestic,'cn-alerts')
  }
}
function create(){
  let tasks=[]
  function request(url,data,group,binary=false){
    return new Promise((resolve,reject)=>{
      const entry={group,task:null,done:false}
      tasks.push(entry)
      function finish(fn,v){
        if(entry.done)return
        entry.done=true;tasks=tasks.filter(t=>t!==entry)
        fn(v)
      }
      entry.cancel=()=>{finish(reject,new Error('aborted'));if(entry.task&&entry.task.abort)entry.task.abort()}
      try{
        entry.task=wx.request({url,method:'GET',data,timeout:10000,responseType:binary?'arraybuffer':'text',
          dataType:binary?'other':'json',
          success(r){
            if(r.statusCode<200||r.statusCode>=300)return finish(reject,new Error('HTTP '+r.statusCode))
            finish(resolve,r.data)
          },fail(e){finish(reject,new Error((e&&e.errMsg)||'network unavailable'))}
        })
      }catch(e){finish(reject,e)}
    })
  }
  function cancel(group){tasks.slice().forEach(t=>{if(!group||t.group===group)t.cancel()})}
  async function search(q){
    const result=await request(conf.geocoding,{name:q,language:'zh',count:16,format:'json'},'search')
    if(!result||result.error||typeof result!=='object')throw Error('bad geocode')
    return result.results||[]
  }
  // 国内网关先把和风响应适配为统一结构。
  async function forecast(p){
    const ep=endpoints(),cn=!!(p.domestic&&ep.cnForecast)
    const data=await request(cn?ep.cnForecast:ep.forecast,cn?{latitude:p.lat,longitude:p.lon}:query(p),'weather')
    if(cn&&data&&data.providerId!==PROVIDERS.qweather&&data.provider!=='QWeather')throw Error('Unexpected weather provider')
    if(cn&&data&&data.providerId===PROVIDERS.qweather&&!data.current)throw Error('天气数据格式不完整')
    const points=decode(data)
    const dataAt=localStamp(points[0].time,data.utc_offset_seconds)
    if(Number.isFinite(data.utc_offset_seconds)&&(dataAt===null||Date.now()-dataAt>=conf.stale||dataAt-Date.now()>45*60000))throw Error('stale weather')
    points.dataAt=dataAt
    return points
  }
  // 空气质量：独立降级，失败不影响主天气。
  async function air(p){
    const ep=endpoints(),cn=!!(p.domestic&&ep.cnAir)
    const data=await request(cn?ep.cnAir:ep.air,cn?{latitude:p.lat,longitude:p.lon}:{latitude:p.lat,longitude:p.lon,current:'us_aqi,pm2_5',timezone:'auto'},'air')
    const air=parseAir(data)
    if(air&&air.providerId!==(cn?PROVIDERS.qweather:PROVIDERS.openMeteo))throw Error('Unexpected air provider')
    return air
  }
  // 预警：仅国内网关提供（Open-Meteo 无预警数据）；未配置国内网关直接返回 []。
  async function alerts(p){
    const ep=endpoints()
    if(!(p.domestic&&ep.cnAlerts&&conf.domesticForecast))return null
    const data=await request(ep.cnAlerts,{latitude:p.lat,longitude:p.lon},'alerts')
    if(!data||!Array.isArray(data.alerts)||data.providerId&&data.providerId!==PROVIDERS.qweather)throw Error('Invalid alerts response')
    return {items:parseAlerts(data),credits:Array.isArray(data.attributions)?data.attributions.join('\n'):''}
  }
  async function city(p){
    const plan=tiles.plan(p)
    if(!plan.length)throw Error('no tiles')
    const parts=await Promise.all(plan.map(async tile=>{
      const b=await request(tile.url,{},'tiles',true)
      return tiles.decode(b,tile)
    }))
    return tiles.combine(parts)
  }
  return {search,forecast,air,alerts,city,cancel,endpoints}
}
module.exports={create,endpoints}
