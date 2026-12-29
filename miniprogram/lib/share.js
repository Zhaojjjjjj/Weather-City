const {curated,valid}=require('./places')
const {modes}=require('./weather')

function read(query={}){
  const get=k=>{
    const value=typeof query?.[k]==='string'?query[k]:''
    try{return decodeURIComponent(value)}catch{return value}
  }
  const id=get('city')
  let place=curated.find(p=>p.id===id)
  if(!place&&/^geo\d{1,16}$/.test(id)){
    const name=get('name').trim().slice(0,65),country=get('country').slice(0,50),cc=get('cc')
    const lat=get('lat'),lon=get('lon')
    if(lat.trim()&&lon.trim()){
      const candidate={id,name,country,countryCode:cc,lat:Number(lat),lon:Number(lon),style:'local',
        domestic:['CN','HK','MO','TW'].includes(cc)}
      if(valid(candidate))place=candidate
    }
  }
  const time=get('time'),mode=get('mode')
  return {place,time:place&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(time)?time:'',
    mode:place&&/^\d$/.test(mode)&&Number(mode)<modes.length?Number(mode):null}
}

function write(place,point,active,demo,mode,cached){
  if(!place)return {title:'晴屿 · 微缩城市天气',query:''}
  const kind=demo?'演示':active?(cached?'缓存预报':'逐时预报'):cached?'缓存天气':point?'当前天气':'城市天气'
  const title=place.name+' · '+kind+(point?' '+point.clock+' '+point.temp+'° '+point.label:'')+' | 晴屿'
  const args={city:place.id}
  if(/^geo\d{1,16}$/.test(place.id))Object.assign(args,{name:place.name,lat:place.lat,lon:place.lon,country:place.country||'',cc:place.countryCode||''})
  if((active||demo)&&point)args.time=point.time
  if(demo)args.mode=mode
  return {title,query:Object.entries(args).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&')}
}

module.exports={read,write}
