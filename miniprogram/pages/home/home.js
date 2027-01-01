const conf=require('../../lib/config')
const places=require('../../lib/places')
const net=require('../../lib/network')
const weather=require('../../lib/weather')
const store=require('../../lib/store')
const search=require('../../lib/search')
const renderer=require('../../lib/renderer')
const availability=require('../../lib/availability')
const share=require('../../lib/share')
const {hasLandmark}=require('../../lib/geometry')
const {theme}=require('../../lib/tone')
const RETRY_DELAYS=[30000,60000,120000]
const ALERT_REFRESH=60000, ALERT_MAX_AGE=120000
const wxStore={get:k=>wx.getStorageSync(k),set:(k,v)=>wx.setStorageSync(k,v)}
function pageGradient(t){return 'linear-gradient(175deg,'+t.sky+' 0%,'+t.glow+' 46%,'+t.base+' 84%)'}
function gesture(touches){
  if(!touches?.length)return null
  const a=touches[0],b=touches[1]||a
  const x=a.x??a.clientX,y=a.y??a.clientY,u=b.x??b.clientX,v=b.y??b.clientY
  return {x:(x+u)/2,y:(y+v)/2,span:Math.hypot(x-u,y-v),pinch:touches.length>1}
}
function dayDetail(day,points){
  if(!day)return null
  const hours=[]
  points.forEach(({date,time,clock,temp},index)=>{
    if(date===day.date)hours.push({index,time,clock,temp})
  })
  return {...day,hours}
}
function errorText(e){
  const msg=(e&&e.message)||''
  if(/domain|合法域名/i.test(msg))return '请求域名未配置'
  if(/HTTP 429/.test(msg))return '天气服务繁忙'
  if(/stale/.test(msg))return '天气数据已过期'
  return '天气服务暂不可用'
}
const initial=theme(weather.demo(0).points[0])
Page({
  data:{
    oldGradient:"",fadeKey:"",pad:44,header:40,cap:105,city:places.curated[0],point:null,points:[],daily:[],active:0,source:'正在更新',sourceLabel:'正在更新',notice:'',demo:false,
    mapLabel:'城市示意',mapDetail:'',mapLive:false,mapStatus:'local',style:pageGradient(initial),ink:initial.ink,dark:false,paused:false,
    provider:'Open-Meteo',credits:'',query:'',searching:false,searchStatus:'',results:[],recent:[],favorites:[],hot:places.hot,provinces:places.provinces,cnCount:places.domestic.length,province:'',
    air:null,alerts:[],showAlert:-1,isFavorite:false,manageFavorites:false,storageError:'',detailDay:null,
    availability:{...availability.forecast('loading'),air:availability.entry('loading'),alerts:availability.entry('unsupported')},
    modes:weather.modes,mode:0,showModes:false,info:false,canvasError:false,zoom:1,canPan:false,panning:false,expanded:false
  },
  onLoad(options){
    this._net=net.create();this._epoch=0;this._active=true;this._lastAttempt=0;this._failCount=0
    this._tileCache=new Map()
    const sys=wx.getWindowInfo?wx.getWindowInfo():wx.getSystemInfoSync()
    let c
    try{c=wx.getMenuButtonBoundingClientRect()}catch(e){}
    const header=c&&c.height>0?c.height:34,pad=c&&c.top>0?c.top:(sys.statusBarHeight||20)+6
    const cap=c&&c.left>0?sys.windowWidth-c.left+6:105
    this._ratio=sys.pixelRatio||2
    const recent=store.loadRecent(wxStore,places.restore)
    const favorites=store.loadFavorites(wxStore,places.restore)
    this.setData({pad,header,cap,recent,favorites})
    const incoming=share.read(options)
    this._mode=incoming.mode??0
    this._hourTime=incoming.time||''
    this.select(incoming.place||recent[0]||places.curated[0],incoming.place?incoming.demo:!!conf.startInDemo)
    this._searchCtl=search.create(places,{
      isDemo:()=>this.data.demo,
      search:q=>this._net.search(q),
      onCancel:()=>this._net.cancel('search'),
      onResults:r=>{if(!this._dead)this.setData({results:r.results,searchStatus:r.status})}
    })
    this._networkListener=r=>{
      if(r&&r.isConnected&&this._active&&!this.data.demo&&!this._pending)this.refresh()
    }
    if(wx.onNetworkStatusChange)this.unwatchNetwork=wx.onNetworkStatusChange(this._networkListener)
  },
  onReady(){this.prepareCanvas()},
  prepareCanvas(){
    const serial=this._canvasSerial=(this._canvasSerial||0)+1
    wx.createSelectorQuery().in(this).select('#scene').fields({node:true,size:true}).exec(r=>{
      if(serial!==this._canvasSerial||this._dead)return
      try{
        const a=r&&r[0]
        if(!a||!a.node||!a.width||!a.height)throw Error('missing canvas')
        const view=this._engine?.camera()
        if(this._engine)this._engine.destroy()
        this._engine=renderer.create(a.node,a.width,a.height,this._ratio,(width,height)=>wx.createOffscreenCanvas({type:'2d',width,height}))
        this._engine.pause(this.data.paused);this.setData({canvasError:false});this.draw()
        if(view)this._engine.restore(view)
        this.visibility()
      }catch(e){this.setData({canvasError:true})}
    })
  },
  onResize(){clearTimeout(this._resize);this._resize=setTimeout(()=>this.prepareCanvas(),100)},
  onShow(){
    this._active=true;this.visibility()
    const age=Date.now()-this._lastAttempt
    this.checkFreshness()
    if(this._place&&!this.data.demo&&!this._pending&&age>=this.retryDelay())this.refresh()
    this.watch()
  },
  onHide(){this._active=false;clearInterval(this._tick);clearTimeout(this._retryTimer);this.visibility()},
  onUnload(){
    this._dead=true;this._epoch++
    clearInterval(this._tick);clearTimeout(this._skyTimer);clearTimeout(this._resize);clearTimeout(this._retryTimer)
    if(this._searchCtl)this._searchCtl.cancel()
    if(typeof this.unwatchNetwork==='function')this.unwatchNetwork()
    else if(wx.offNetworkStatusChange)wx.offNetworkStatusChange(this._networkListener)
    this._net.cancel();if(this._engine)this._engine.destroy()
  },
  onShareAppMessage(){
    const {title,query}=this.onShareTimeline()
    return {title,path:'/pages/home/home'+(query?'?'+query:'')}
  },
  onShareTimeline(){
    return share.write(this._place,this.data.point,this.data.active>0,this.data.demo,this._mode,this.data.availability.current.status==='cache')
  },
  retryDelay(){return this._failCount>0?RETRY_DELAYS[Math.min(this._failCount-1,RETRY_DELAYS.length-1)]:conf.fresh},
  watch(){
    clearInterval(this._tick)
    this._tick=setInterval(()=>{
      if(!this._active||this.data.demo)return
      this.checkFreshness()
      if(!this.data.searching&&!this._pending&&Date.now()-this._lastAttempt>=this.retryDelay())this.refresh()
      else if(this.hasAlerts(this._place)&&!this._alertsPending&&Date.now()-this._alertsAttempt>=ALERT_REFRESH)this.fetchAlerts(this._place,this._epoch,true)
    },15000)
  },
  visibility(){
    if(!this._engine)return
    if(this._active&&!this.data.searching&&!this.data.showModes&&!this.data.info)this._engine.start()
    else this._engine.stop()
  },
  draw(){
    const w=this.data.point||{sky:'unknown',day:true,speed:0,direction:0}
    if(this._engine&&this._place)this._engine.update(this._place,w,this._tiles)
  },
  select(p,demo,force=false){
    if(!store.validPlace(p))return
    const serial=++this._epoch
    this._net.cancel('weather');this._net.cancel('air');this._net.cancel('alerts')
    this._pending=this._alertsPending=false
    const same=this._place&&this._place.id===p.id&&this._place.lat===p.lat&&this._place.lon===p.lon
    const sameMode=same&&this.data.demo===demo&&(!demo||this.data.mode===this._mode)
    if(!sameMode){this._failCount=0;if(this._place)this._hourTime=''}
    clearTimeout(this._retryTimer)
    if(!same){
      this._gesture=null;this._pinchZoom=null;this.syncZoom(1)
      const cached=this._tileCache.get(p.id)
      if(cached&&cached.lat===p.lat&&cached.lon===p.lon){this._tiles=cached.tiles;this._tileCache.delete(p.id);this._tileCache.set(p.id,cached)}
      else this._tiles=null
    }
    this._place=p;this._lastAttempt=Date.now();this._weatherRecord=null
    this.setData({city:p,demo,showModes:false,showAlert:sameMode?this.data.showAlert:-1,isFavorite:store.isFavorite(wxStore,p),mode:this._mode,
      detailDay:sameMode?this.data.detailDay:null,storageError:''})
    this.updateMap(p,demo,sameMode)
    this.visibility()
    if(demo){
      this.setData({air:null,alerts:[]})
      this.setAvailability('air',availability.entry('demo'))
      this.setAvailability('alerts',availability.entry('demo'))
      this.present(weather.demo(this._mode),'demo','天气演示')
      return
    }
    const providerId=this.providerFor(p)
    const hit=store.cacheRecord(wxStore,p)
    const cached=store.cacheHit(hit.rec,p,providerId,weather)
    const sameProvider=hit.rec&&hit.rec.providerId===providerId
    this.fetchAir(p,serial,providerId,sameProvider?hit.rec.air:null,force)
    if(this.hasAlerts(p))this.fetchAlerts(p,serial,sameMode)
    else{this.setData({alerts:[]});this.setAvailability('alerts',availability.entry('unsupported'))}
    if(cached&&!force&&Date.now()-cached.time<conf.fresh){
      this._lastAttempt=cached.time
      store.touchHit(wxStore,p,cached)
      this.present(cached,'cache','最近更新')
      return
    }
    this._pending=true
    this.present(cached,cached?'cache':'loading',cached?'缓存 · 更新中':'正在更新')
    this._net.forecast(p).then(result=>{
      if(serial!==this._epoch)return
      this._pending=false;this._lastAttempt=Date.now();this._failCount=0
      const rec=store.storeCache(wxStore,p,{points:result.points,daily:result.daily,dataAt:result.dataAt,air:this.data.air},providerId,this._lastAttempt)
      this.present(rec,'live','当前天气')
    }).catch(e=>{
      if(serial!==this._epoch)return
      this._pending=false;this._lastAttempt=Date.now();this._failCount++
      const fallback=store.cacheHit(hit.rec,p,providerId,weather)
      if(fallback){
        store.touchHit(wxStore,p,store.cacheRecord(wxStore,p).rec||fallback)
        this.present(fallback,'cache','上次缓存',errorText(e))
      }else this.present(null,'unavailable','暂无实况',errorText(e))
      this.scheduleRetry(serial)
    })
  },
  updateMap(p,demo,sameMode){
    const fallback=hasLandmark(p)?'特色地标':'城市示意'
    const show=(mapDetail,mapStatus='local')=>this.setData({mapLabel:mapStatus==='live'?'地图轮廓':fallback,mapLive:mapStatus==='live',mapDetail,mapStatus})
    if(!sameMode){this._mapEpoch=(this._mapEpoch||0)+1;this._net.cancel('tiles');this._mapPending=false;this._mapAttempt=null}
    if(this._tiles)return show('OpenFreeMap 建筑轮廓，部分高度估算','live')
    if(demo||!conf.liveMap)return show(demo?'离线街区示意':'地图加载已关闭，当前街区为示意')
    if(this._mapPending||this._mapAttempt!==null&&Date.now()-this._mapAttempt<60000)return
    const serial=this._mapEpoch
    this._mapPending=true;this._mapAttempt=Date.now();show('正在获取街区轮廓','loading')
    this._net.city(p).then(parts=>{
      if(this._dead||serial!==this._mapEpoch)return
      this._mapPending=false;this._tiles=parts
      this._tileCache.set(p.id,{tiles:parts,lat:p.lat,lon:p.lon})
      if(this._tileCache.size>2)this._tileCache.delete(this._tileCache.keys().next().value)
      show('OpenFreeMap 建筑轮廓，部分高度估算','live');this.draw()
    }).catch(()=>{
      if(this._dead||serial!==this._mapEpoch)return
      this._mapPending=false;this._net.cancel('tiles')
      show('地图未加载或建筑不足，当前街区为示意','unavailable')
    })
  },
  retryMap(){
    if(this.data.mapStatus==='unavailable'&&!this._mapPending)this.updateMap(this._place,this.data.demo,false)
  },
  providerFor(p){return (p.domestic&&conf.domesticForecast)?weather.PROVIDERS.qweather:weather.PROVIDERS.openMeteo},
  hasAlerts(p){return !!(p&&p.domestic&&this._net.endpoints().cnAlerts)},
  setAvailability(key,value){this.setData({availability:{...this.data.availability,[key]:value}})},
  fetchAir(p,serial,providerId,cached,force){
    const airProvider=p.domestic&&this._net.endpoints().cnAir?weather.PROVIDERS.qweather:weather.PROVIDERS.openMeteo
    const usable=cached&&cached.providerId===airProvider&&availability.airFresh(cached)?cached:null
    const show=(air,status)=>{
      this.setData({air})
      this.setAvailability('air',availability.entry(status,airProvider,air?.receivedAt,air?.dataAt,air?.time,air?.credits))
    }
    show(usable,usable?'cache':'loading')
    if(usable&&!force&&Date.now()-usable.receivedAt<conf.fresh)return
    this._net.air(p).then(air=>{
      if(serial!==this._epoch)return
      const current=air&&{...air,receivedAt:Date.now()}
      if(!availability.airFresh(current)){const fallback=availability.airFresh(usable)?usable:null;return show(fallback,fallback?'cache':'unavailable')}
      show(current,'live')
      store.mergeExtras(wxStore,p,{air:current},providerId)
    }).catch(()=>{if(serial===this._epoch){const fallback=availability.airFresh(usable)?usable:null;show(fallback,fallback?'cache':'unavailable')}})
  },
  fetchAlerts(p,serial,keep=false){
    const provider=weather.PROVIDERS.qweather
    this._alertsAttempt=Date.now();this._alertsPending=true
    if(!keep||!['live','empty','cache'].includes(this.data.availability.alerts.status)){
      this.setData({alerts:[],showAlert:-1});this.setAvailability('alerts',availability.entry('loading',provider))
    }
    this._net.alerts(p).then(({items,credits})=>{
      if(serial!==this._epoch)return
      this._alertsPending=false
      const opened=this.data.alerts[this.data.showAlert]?.id
      this.setData({alerts:items,showAlert:items.findIndex(a=>a.id===opened)})
      this.setAvailability('alerts',availability.entry(items.length?'live':'empty',provider,Date.now(),items[0]?.issuedAt,'',credits))
    }).catch(()=>{
      if(serial!==this._epoch)return
      this._alertsPending=false
      const prev=this.data.availability.alerts,now=Date.now()
      const fresh=keep&&prev.receivedAt!==null&&now-prev.receivedAt<ALERT_MAX_AGE
      const visible=fresh?this.data.alerts.filter(a=>a.expiresAt===null||a.expiresAt>now):[]
      if(visible.length){
        const opened=this.data.alerts[this.data.showAlert]?.id
        this.setData({alerts:visible,showAlert:visible.findIndex(a=>a.id===opened)})
        this.setAvailability('alerts',availability.entry('cache',provider,prev.receivedAt,prev.dataAt,'',prev.credits))
        return
      }
      this.setData({alerts:[],showAlert:-1})
      this.setAvailability('alerts',availability.entry('unavailable',provider))
    })
  },
  checkFreshness(){
    if(this.data.demo)return
    const now=Date.now(),rec=this._weatherRecord
    if(rec&&!store.cacheHit(rec,this._place,rec.providerId,weather,now))this.present(null,'unavailable','暂无实况','天气数据已过期')
    if(this.data.air&&!availability.airFresh(this.data.air,now)){
      this.setAvailability('air',{...this.data.availability.air,status:'unavailable',label:'暂不可用'})
      this.setData({air:null})
    }
    const alerts=this.data.availability.alerts
    const items=this.data.alerts.filter(a=>a.expiresAt===null||a.expiresAt>now)
    const expired=alerts.receivedAt!==null&&now-alerts.receivedAt>=ALERT_MAX_AGE
    if(expired){
      this.setData({alerts:[],showAlert:-1})
      this.setAvailability('alerts',availability.entry('unavailable',weather.PROVIDERS.qweather))
      return
    }
    if(items.length!==this.data.alerts.length){
      this.setData({alerts:items,showAlert:-1})
      if(!items.length)this.setAvailability('alerts',availability.entry('unavailable',weather.PROVIDERS.qweather))
    }
  },
  scheduleRetry(serial){
    clearTimeout(this._retryTimer)
    if(this._dead||!this._active||this.data.demo)return
    const delay=this.retryDelay()
    this._retryTimer=setTimeout(()=>{
      if(this._dead||serial!==this._epoch||!this._active)return
      if(!this.data.demo&&!this.data.searching&&!this._pending)this.refresh()
    },delay)
  },
  present(record,status,source,notice=''){
    this._weatherRecord=status==='demo'?null:record
    const points=record?.points||[],daily=record?.daily||[]
    this._data=points
    const current=points[0]||{}
    const pid=this.providerFor(this._place)
    const forecast=availability.forecast(status,pid,record)
    const index=this._hourTime?points.findIndex(p=>p.time===this._hourTime):-1
    if(index<0&&(status==='live'||status==='demo'))this._hourTime=''
    const detailDay=dayDetail(daily.find(d=>d.date===this.data.detailDay?.date),points)
    this.setData({points,daily,detailDay,source,notice,provider:weather.providerName(pid),credits:current.attributions||record?.attributions||'',availability:{...this.data.availability,...forecast}})
    this.pick(Math.max(index,0))
  },
  pick(i){
    const point=this._data[i]||null
    const t=theme(point||{sky:'unknown',day:true})
    const next=pageGradient(t), changed=next!==this.data.style
    const fade=changed&&!this.data.paused&&t.dark===this.data.dark
    const patch=fade?{oldGradient:this.data.style,fadeKey:this.data.fadeKey==='a'?'b':'a'}:{oldGradient:''}
    if(changed){
      clearTimeout(this._skyTimer)
      this._skyTimer=setTimeout(()=>{if(!this._dead)this.setData({oldGradient:''})},570)
    }
    const sourceLabel=availability.sourceLabel({demo:this.data.demo,active:i,hourlyStatus:this.data.availability.hourly.status,source:this.data.source})
    this.setData({point,active:i,sourceLabel,style:next,ink:t.ink,dark:t.dark,...patch})
    if(wx.setNavigationBarColor&&wx.canIUse&&wx.canIUse('setNavigationBarColor'))wx.setNavigationBarColor({frontColor:t.dark?'#ffffff':'#000000',backgroundColor:t.sky,animation:{duration:180,timingFunc:'easeIn'}})
    this.draw()
  },
  chooseHour(e){
    const i=Number(e.currentTarget.dataset.index)
    if(this._data[i]){this._hourTime=i?this._data[i].time:'';this.setData({detailDay:null});this.pick(i)}
  },
  chooseDay(e){
    const day=this.data.daily[e.currentTarget.dataset.index]
    if(day)this.setData({detailDay:day.date===this.data.detailDay?.date?null:dayDetail(day,this._data)})
  },
  toggleAlert(e){
    const i=Number(e.currentTarget.dataset.index)||0
    this.setData({showAlert:this.data.showAlert===i?-1:i})
  },
  refresh(){if(!this._dead)this.select(this._place,false,true)},
  toggleMotion(){
    const paused=!this.data.paused
    this.setData({paused})
    if(this._engine)this._engine.pause(paused)
  },
  syncZoom(value){
    const zoom=Math.round(value*100)/100
    if(zoom!==this.data.zoom)this.setData({zoom,canPan:zoom>1,panning:zoom>1&&(this.data.zoom<=1||this.data.panning)})
  },
  zoomBy(factor){if(this._engine)this.syncZoom(this._engine.magnify(factor))},
  zoomIn(){this.zoomBy(Math.SQRT2)},
  zoomOut(){this.zoomBy(1/Math.SQRT2)},
  togglePan(){this.setData({panning:!this.data.panning})},
  toggleExpand(){
    this._gesture=null;this._pinchZoom=null
    this.setData({expanded:!this.data.expanded},()=>this.prepareCanvas())
  },
  resetView(){if(this._engine)this._engine.reset();this.syncZoom(1)},
  touchStart(e){
    this._engine?.beginGesture()
    this._gesture=gesture(e.touches)
  },
  touchMove(e){
    const p=this._gesture,q=gesture(e.touches)
    this._gesture=q
    if(!this._engine||!p||!q||q.pinch!==p.pinch)return
    if(q.pinch&&p.span>5&&q.span>5)this._pinchZoom=this._engine.magnify(q.span/p.span)
    if(q.pinch||this.data.panning)this._engine.pan(q.x-p.x,q.y-p.y)
    else this._engine.rotate((q.x-p.x)*.009)
  },
  touchEnd(e){
    if(this._pinchZoom){this.syncZoom(this._pinchZoom);this._pinchZoom=null}
    if(e&&e.touches&&e.touches.length){this.touchStart(e);return}
    this._gesture=null;if(this._engine)this._engine.endGesture()
  },
  openModes(){this.setData({showModes:true});this.visibility()},
  closeModes(){this.setData({showModes:false});this.visibility()},
  modeTap(e){this._mode=Number(e.currentTarget.dataset.index);this.select(this._place,true)},
  showInfo(){this.setData({info:true});this.visibility()},
  hideInfo(){this.setData({info:false});this.visibility()},
  toggleFavorite(){this.changeFavorite(this._place)},
  toggleManage(){this.setData({manageFavorites:!this.data.manageFavorites,storageError:''})},
  removeFavorite(e){
    const p=this.data.favorites[e.currentTarget.dataset.index]
    if(p&&store.isFavorite(wxStore,p))this.changeFavorite(p)
  },
  changeFavorite(p){
    if(!store.validPlace(p))return
    const r=store.toggleFavorite(wxStore,p,places.restore)
    this.setData({favorites:r.list,isFavorite:r.list.some(item=>item.id===this._place.id),
      manageFavorites:this.data.manageFavorites&&r.list.length>0,storageError:r.error||''})
  },
  clearRecent(){
    if(store.write(wxStore,store.KEYS.RECENT,[]))this.setData({recent:[],storageError:''})
    else this.setData({storageError:'最近浏览清空失败，请检查本地存储'})
  },
  openSearch(){
    this.setData({query:'',province:'',searching:true,results:[],searchStatus:'',manageFavorites:false,storageError:''});this.visibility()
  },
  closeSearch(){
    if(this._searchCtl)this._searchCtl.cancel();else this._net.cancel('search')
    this.setData({searching:false,storageError:''});this.visibility()
  },
  chooseProvince(e){
    const item=places.provinces[Number(e.currentTarget.dataset.index)]
    if(!item)return
    if(this._searchCtl)this._searchCtl.cancel();else this._net.cancel('search')
    this.setData({query:item.name,province:item.name,results:places.domestic.filter(p=>p.province===item.name),searchStatus:'本地取景点 · 清除搜索可返回省份列表'})
  },
  clearSearch(){this.searchValue('')},
  onInput(e){this.searchValue(e.detail.value)},
  onConfirm(){this.searchValue(this.data.query,0)},
  searchValue(v,delay=380){
    const q=String(v||'').slice(0,65).trim()
    if(!this._searchCtl){
      // onLoad 完成前或测试直接调用：仍保证本地检索可用。
      const local=q?places.local(q).slice(0,40):[]
      this.setData({query:v,province:'',results:local,searchStatus:!q?'':local.length?'本地匹配 · '+local.length+' 个取景点':'搜索中…'})
      return
    }
    const r=this._searchCtl.run(q,delay)
    this.setData({query:v,province:'',results:r.results,searchStatus:r.status})
  },
  chooseCity(e){
    const {group,index}=e.currentTarget.dataset,p=this.data[group]&&this.data[group][Number(index)]
    if(!store.validPlace(p))return
    const recent=store.pushRecent(wxStore,p,places.restore)
    this.setData({recent})
    this.closeSearch()
    this.select(p,this.data.demo)
  },
  nop(){}
})
