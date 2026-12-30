function localFirst(places,q){
  const raw=String(q||'').trim()
  if(!raw)return []
  const list=places.local(raw).slice(0,40)
  return list
}
// 精确命中：本地结果首条就是精确匹配（中文名、拼音、英文、首字母或省+市）。
function exactHit(places,q){
  const raw=String(q||'').trim()
  if(!raw)return false
  const list=localFirst(places,raw)
  if(!list.length)return false
  // places.local 已按精确 > 首字母 > 前缀 > 包含 排序；首条即最高分。判断是否为精确级：
  // 当查询原文（去“市”/后缀）与首条任意 key 或 initials 完全相等，或省+市连写。
  const normalize=places.normalize
  if(typeof normalize!=='function')return true
  const n=normalize(raw).replace(/(壮族|回族|维吾尔)?自治区|特别行政区|省/g,'').replace(/市$/,'')
  const p=list[0]
  if(!n)return false
  if(p.name===raw.replace(/市$/,'')||normalize(p.name)===n)return true
  if(p.province&&(normalize(p.province)+normalize(p.name)===n||normalize(p.province)+normalize(p.name)===normalize(raw)))return true
  if(p.initials===n||normalize(p.en||'')===n)return true
  return (p.aliases||'').split(/\s+/).some(a=>a&&normalize(a)===n)
}
function ambiguousChinese(places,q,list){
  if(/[a-zA-Z]/.test(q)||/省|自治区|特别行政区/.test(q))return false
  const top=list[0]
  if(!top||!top.province||top.province===top.name)return false
  if(top.featured)return false
  const bare=places.normalize(q).replace(/市$/,''),topBare=places.normalize(top.name).replace(/市$/,'')
  return bare===topBare
}
function shouldOnline(places,q,demo){
  const raw=String(q||'').trim()
  if(demo||raw.length<2)return false
  const list=localFirst(places,raw)
  if(list.length&&exactHit(places,raw))return ambiguousChinese(places,raw,list)
  return true
}
function create(places,api){
  const geo=new Map()
  let token=0,timer=null
  function cancel(){
    token++;if(timer){clearTimeout(timer);timer=null}
    if(api.onCancel)api.onCancel()
  }
  function run(q,delay){
    cancel()
    const mine=token,raw=String(q||'').slice(0,65).trim()
    const local=localFirst(places,raw)
    const exact=exactHit(places,raw)
    if(!raw)return {results:[],status:'',online:false,done:true}
    const onlineAllowed=shouldOnline(places,raw,api.isDemo())
    if(local.length&&(api.isDemo()||exact&&!onlineAllowed)){
      return {results:local,status:'本地匹配 · '+local.length+' 个取景点',online:false,done:true}
    }
    const status=api.isDemo()
      ?'演示仅搜索内置取景点，返回当前天气后可联网搜索'
      :raw.length<2?'输入至少两个字搜索更多城市':(local.length?'本地匹配 · 补充在线结果…':'搜索中…')
    if(!onlineAllowed)return {results:local,status,online:false,done:false}
    const fire=rows=>{
      if(mine!==token)return
      const list=places.merge(raw,rows)
      api.onResults({results:list,status:list.length?'':'没有匹配地点，试试拼音或英文名',online:true,done:true})
    }
    if(geo.has(raw)){
      const rows=geo.get(raw),list=places.merge(raw,rows)
      return {results:list,status:list.length?'':'没有匹配地点，试试拼音或英文名',online:false,done:true}
    }
    timer=setTimeout(()=>{
      api.search(raw).then(rows=>{
        if(mine!==token)return
        geo.set(raw,rows);if(geo.size>25)geo.delete(geo.keys().next().value)
        fire(rows)
      }).catch(()=>{
        if(mine!==token)return
        api.onResults({results:local,status:'在线搜索暂不可用，可选择内置城市',online:false,done:true})
      })
    },delay==null?380:delay)
    return {results:local,status,online:true,done:false}
  }
  return {run,cancel}
}
module.exports={localFirst,exactHit,shouldOnline,create}
