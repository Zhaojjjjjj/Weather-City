const weather=require('./weather')
const labels={loading:'更新中',live:'已更新',cache:'缓存',empty:'无预警',unavailable:'暂不可用',unsupported:'未接入',demo:'演示数据'}

function entry(status,providerId,receivedAt=null,dataAt=null,localTime='',credits=''){
  return {status,label:labels[status],provider:status==='demo'||!providerId?'':weather.providerName(providerId),
    receivedAt,dataAt,localTime:localTime?localTime.slice(11,16):'',credits}
}

function forecast(status,providerId,record){
  const point=record?.points?.[0]
  const meta=[providerId,record?.time,record?.dataAt,point?.time,point?.attributions]
  const missing=status==='loading'?'loading':'unavailable'
  return {
    current:entry(point?status:missing,...meta),
    hourly:entry(record?.points?.length>1?status:missing,...meta),
    daily:entry(record?.daily?.length?status:missing,...meta)
  }
}

function airFresh(air,now=Date.now()){
  const limit=60*60*1000
  return air&&Number.isFinite(air.receivedAt)&&now>=air.receivedAt&&now-air.receivedAt<limit&&
    (!Number.isFinite(air.dataAt)||now-air.dataAt<limit+require('./config').hourBucket&&air.dataAt-now<=15*60000)
}

function sourceLabel({demo,active,hourlyStatus,source}){
  if(demo)return '天气演示'
  if(active)return hourlyStatus==='cache'?'缓存预报':'逐时预报'
  return source
}

module.exports={entry,forecast,airFresh,sourceLabel}
