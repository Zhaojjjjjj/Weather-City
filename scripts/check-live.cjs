// Opt-in contract check against an operator-selected, authorized gateway. No keys required here.
const assert=require('node:assert/strict')
const weather=require('../miniprogram/lib/weather')
const tiles=require('../miniprogram/lib/tiles')
const place=require('../miniprogram/lib/places').curated[0]

async function main(){
  const [baseUrl,...flags]=process.argv.slice(2)
  if(!baseUrl||baseUrl==='--help'||flags.includes('--help')){
    console.log('Usage: node scripts/check-live.cjs https://your-gateway.example [--cn] [--map]')
    return
  }
  if(flags.some(x=>x!=='--cn'&&x!=='--map'))throw Error('Unknown option')
  const base=new URL(baseUrl),cn=flags.includes('--cn')
  const loopback=['localhost','127.0.0.1','[::1]'].includes(base.hostname)
  if(!(base.protocol==='https:'||loopback&&base.protocol==='http:')||base.username||base.password||base.search||base.hash)throw Error('Use HTTPS (HTTP only for loopback) without credentials in the URL')
  const coords={latitude:place.lat,longitude:place.lon}
  async function get(route,params,binary=false){
    const url=new URL(base.pathname.replace(/\/$/,'')+route,base)
    if(params)url.search=new URLSearchParams(params)
    const resp=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000)})
    assert.ok(resp.ok,route+' returned HTTP '+resp.status)
    return binary?resp.arrayBuffer():resp.json()
  }
  assert.equal((await get('/health')).ok,true)
  const raw=await get(cn?'/v1/cn-forecast':'/v1/forecast',coords)
  const res=weather.decode(raw),pts=res.points,dataAt=res.dataAt,now=Date.now()
  assert.equal(res.providerId,cn?weather.PROVIDERS.qweather:weather.PROVIDERS.openMeteo)
  assert.ok(dataAt!==null&&now-dataAt<2*3600000+require('../miniprogram/lib/config').hourBucket&&dataAt-now<=2700000,'current weather data is not recent')
  assert.ok(pts.slice(1).some(p=>p.rain),'missing hourly precipitation probabilities')
  assert.ok(res.daily.length,'missing daily forecasts')
  console.log('PASS weather: current, hourly precipitation, daily forecast')
  if(!cn){
    const air=weather.parseAir(await get('/v1/air',coords))
    assert.equal(air?.providerId,weather.PROVIDERS.openMeteo,'invalid air data')
    console.log('PASS air: Open-Meteo US EPA AQI')
  }else{
    const air=await get('/v1/cn-air',coords),alerts=await get('/v1/cn-alerts',coords)
    assert.equal(air.providerId,'qweather');assert.ok(air.supported===false||weather.parseAir(air),'invalid air data')
    assert.equal(alerts.providerId,'qweather');assert.ok(Array.isArray(alerts.alerts),'invalid alerts payload')
    console.log(air.supported===false?'PASS air: explicit unsupported response':'PASS air: US EPA AQI')
    console.log('PASS alerts: valid response including empty list')
  }
  if(flags.includes('--map')){
    const parts=await Promise.all(tiles.plan(place).map(async t=>{
      const route=new URL(t.url).pathname
      return tiles.decode(await get(route,null,true),t)
    }))
    const map=tiles.combine(parts)
    console.log('PASS map: '+parts.length+' tiles, '+map.buildings.length+' building outlines')
  }
}

main().catch(e=>{console.error('Live contract check failed:',e.message);process.exitCode=1})
