// 存储纯逻辑：最近地点、收藏、天气/空气/预警缓存。显式注入 get/set，便于离线测试。
// 缓存规则：命中后刷新时间戳并按 LRU 重排；2 小时内失败可回退标记为“上次缓存”，过期即丢弃。
const RECENT='city-weather/recent/v1', FAVORITES='city-weather/favorites/v1', CACHE='city-weather/weather/v1'
const RECENT_MAX=6, CACHE_MAX=8, FAVORITES_MAX=12
const STALE=2*60*60*1000
function read(store,key){try{const v=store.get(key);return v==null?null:v}catch(e){return null}}
function write(store,key,v){try{store.set(key,v);return true}catch(e){return false}}
function validPlace(p){
  return !!p && typeof p.name==='string' && p.name.length>0 && typeof p.id==='string' &&
    Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat)<=90 && Math.abs(p.lon)<=180
}
function restore(list,lookup){return (Array.isArray(list)?list:[]).filter(validPlace).map(p=>lookup?lookup(p):p)}
function touch(list,p,max){
  const next=[p,...list.filter(r=>r.id!==p.id)].slice(0,max)
  return next
}
// ---- 最近访问 ----
function loadRecent(store,lookup){
  return restore(read(store,RECENT),lookup).slice(0,RECENT_MAX)
}
function pushRecent(store,p,lookup){
  const list=restore(read(store,RECENT),lookup)
  const next=touch(list,p,RECENT_MAX)
  write(store,RECENT,next)
  return next
}
// ---- 收藏（用户主动 pin，独立于自动 recent）----
function loadFavorites(store,lookup){
  return restore(read(store,FAVORITES),lookup).slice(0,FAVORITES_MAX)
}
function toggleFavorite(store,p,lookup){
  const list=restore(read(store,FAVORITES),lookup)
  const exists=list.some(r=>r.id===p.id)
  const next=exists?list.filter(r=>r.id!==p.id):[p,...list].slice(0,FAVORITES_MAX)
  write(store,FAVORITES,next)
  return {list:next,added:!exists}
}
function isFavorite(store,p){return loadFavorites(store).some(r=>r.id===p.id)}
// ---- 天气缓存 ----
// 记录结构：{id,lat,lon,providerId,time,points,daily,air,alerts}
function pointsValid(points,weather){
  return Array.isArray(points)&&points.length>0&&points.every(q=>q&&typeof q.label==='string'&&typeof q.day==='boolean'&&q.sky===weather.type(q.code))
}
function cacheRecord(store,p,weather=require('./weather')){
  const list=read(store,CACHE)
  const arr=Array.isArray(list)?list:[]
  const rec=arr.find(r=>r&&r.id===p.id&&r.lat===p.lat&&r.lon===p.lon)
  return {list:arr,rec}
}
// 只读判断：命中且未过期（stale）才返回记录。providerId 必须一致，避免换供应商复用旧缓存。
function cacheHit(rec,p,providerId,weather,now=Date.now()){
  if(!rec)return null
  if((rec.providerId||'open-meteo')!==providerId)return null
  if(!pointsValid(rec.points,weather))return null
  if(!Array.isArray(rec.daily)||!rec.daily.length)return null
  const age=now-rec.time
  if(!Number.isFinite(age)||age<0||age>=STALE)return null
  return rec
}
// 命中后：更新记录时间戳并按 LRU 提至最前（缓存刷新时用新数据；只读命中用 touchHit）。
function touchHit(store,p,rec,weather,now=Date.now()){
  const list=(Array.isArray(read(store,CACHE))?read(store,CACHE):[]).filter(r=>r&&r.id!==p.id)
  const next=[Object.assign({},rec,{id:p.id,lat:p.lat,lon:p.lon,time:now}),...list].slice(0,CACHE_MAX)
  write(store,CACHE,next)
  return next
}
function storeCache(store,p,payload,providerId,now=Date.now(),weather=require('./weather')){
  const list=(Array.isArray(read(store,CACHE))?read(store,CACHE):[]).filter(r=>r&&r.id!==p.id)
  const rec={id:p.id,lat:p.lat,lon:p.lon,providerId,time:now,
    points:payload.points,daily:payload.daily||[],air:payload.air||null,alerts:payload.alerts||[]}
  const next=[rec,...list].slice(0,CACHE_MAX)
  write(store,CACHE,next)
  return rec
}
// 空气/预警晚到：只合并字段，不改变 time，避免影响天气新鲜度判断。
function mergeExtras(store,p,patch){
  const list=Array.isArray(read(store,CACHE))?read(store,CACHE):[]
  let changed=false
  const next=list.map(r=>{
    if(!r||r.id!==p.id||r.lat!==p.lat||r.lon!==p.lon)return r
    changed=true;return Object.assign({},r,patch)
  })
  if(changed)write(store,CACHE,next)
  return changed
}
module.exports={read,write,validPlace,restore,touch,loadRecent,pushRecent,loadFavorites,toggleFavorite,isFavorite,
  cacheRecord,cacheHit,pointsValid,touchHit,storeCache,mergeExtras,STALE,RECENT_MAX,CACHE_MAX,FAVORITES_MAX,KEYS:{RECENT,FAVORITES,CACHE}}
