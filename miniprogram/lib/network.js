const conf=require('./config')
const tiles=require('./tiles')
const {decode,query}=require('./weather')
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
  async function forecast(p){
    const cn=!!(p.domestic&&conf.domesticForecast)
    const data=await request(cn?conf.domesticForecast:conf.forecast,cn?{latitude:p.lat,longitude:p.lon}:query(p),'weather')
    if(cn&&(!data||data.provider!=='QWeather'))throw Error('Unexpected weather provider')
    const points=decode(data)
    if(Number.isFinite(data.utc_offset_seconds)){
      const now=Date.parse(points[0].time+'Z')-data.utc_offset_seconds*1000
      if(!Number.isFinite(now)||Date.now()-now>2*3600*1000||now-Date.now()>45*60000)throw Error('stale weather')
    }
    return points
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
  return {search,forecast,city,cancel}
}
module.exports={create}
