const conf=require('../../lib/config')
const places=require('../../lib/places')
const net=require('../../lib/network')
const weather=require('../../lib/weather')
const store=require('../../lib/store')
const search=require('../../lib/search')
const renderer=require('../../lib/renderer')
const {theme}=require('../../lib/tone')
const RETRY_DELAYS=[30000,60000,120000]
const wxStore={get:k=>wx.getStorageSync(k),set:(k,v)=>wx.setStorageSync(k,v)}
function pageGradient(t){return 'linear-gradient(175deg,'+t.sky+' 0%,'+t.glow+' 46%,'+t.base+' 84%)'}
function distance(t){return Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY)}
function errorText(e){
  const msg=(e&&e.message)||''
  if(/domain|合法域名/i.test(msg))return '请求域名未配置'
  if(/HTTP 429/.test(msg))return '天气服务繁忙'
  if(/stale/.test(msg))return '天气数据已过期'
  return '天气服务暂不可用'
}
const initial=theme(weather.demo(0)[0])
Page({
  data:{
    oldGradient:"",fadeKey:"",pad:44,header:40,cap:105,city:places.curated[0],point:null,points:[],daily:[],active:0,source:'正在更新',notice:'',demo:false,
    mapLabel:'城市示意',mapDetail:'',mapLive:false,style:pageGradient(initial),ink:initial.ink,dark:false,paused:false,
    provider:'Open-Meteo',credits:'',query:'',searching:false,searchStatus:'',results:[],recent:[],favorites:[],hot:places.hot,provinces:places.provinces,cnCount:places.domestic.length,province:'',
    air:null,alerts:[],showAlert:-1,isFavorite:false,
    modes:weather.modes,mode:0,showModes:false,info:false,canvasError:false
  },
  onLoad(){
    this._net=net.create();this._epoch=0;this._search=0;this._active=true;this._lastAttempt=0;this._failCount=0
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
    this._mode=0
    this.select(recent[0]||places.curated[0],!!conf.startInDemo)
    this._searchCtl=search.create(places,{
      isDemo:()=>this.data.demo,
      search:q=>this._net.search(q),
      onCancel:()=>this._net.cancel('search'),
      onResults:r=>{if(!this._dead)this.setData({results:r.results,searchStatus:r.status})}
    })
    this.unwatchNetwork=wx.onNetworkStatusChange?wx.onNetworkStatusChange(r=>{
      if(r&&r.isConnected&&this._active&&!this.data.demo){this._failCount=0;this.refresh()}
    }):null
  },
  onReady(){this.prepareCanvas()},
  prepareCanvas(){
    const serial=this._canvasSerial=(this._canvasSerial||0)+1
    wx.createSelectorQuery().in(this).select('#scene').fields({node:true,size:true}).exec(r=>{
      if(serial!==this._canvasSerial||this._dead)return
      try{
        const a=r&&r[0]
        if(!a||!a.node||!a.width||!a.height)throw Error('missing canvas')
        if(this._engine)this._engine.destroy()
        this._engine=renderer.create(a.node,a.width,a.height,this._ratio,(width,height)=>wx.createOffscreenCanvas({type:'2d',width,height}))
        this._engine.pause(this.data.paused);this.setData({canvasError:false});this.draw();this.visibility()
      }catch(e){this.setData({canvasError:true})}
    })
  },
  onResize(){clearTimeout(this._resize);this._resize=setTimeout(()=>this.prepareCanvas(),100)},
  onShow(){
    this._active=true;this.visibility()
    const age=Date.now()-this._lastAttempt
    if(this._place&&!this.data.demo&&age>this.retryDelay())this.refresh()
    this.watch()
  },
  onHide(){this._active=false;clearInterval(this._tick);this.visibility()},
  onUnload(){
    this._dead=true;this._epoch++;this._search++
    clearInterval(this._tick);clearTimeout(this._skyTimer);clearTimeout(this._seek);clearTimeout(this._resize);clearTimeout(this._retryTimer)
    if(this._searchCtl)this._searchCtl.cancel()
    if(this.unwatchNetwork)this.unwatchNetwork()
    this._net.cancel();if(this._engine)this._engine.destroy()
  },
  onShareAppMessage(){
    const p=this._place,pt=this.data.point
    return {title:pt?p.name+' · '+pt.temp+'° '+pt.label+' | 晴屿':'晴屿 · 微缩城市天气',path:'/pages/home/home'}
  },
  onShareTimeline(){
    const p=this._place,pt=this.data.point
    return {title:pt?p.name+' · '+pt.temp+'° '+pt.label+' | 晴屿':'晴屿 · 微缩城市天气'}
  },
  retryDelay(){return this._failCount>0?RETRY_DELAYS[Math.min(this._failCount-1,RETRY_DELAYS.length-1)]:conf.fresh},
  retryDelayAfterFail(){return RETRY_DELAYS[Math.min(this._failCount-1,RETRY_DELAYS.length-1)]||conf.fresh},
  watch(){
    clearInterval(this._tick)
    this._tick=setInterval(()=>{
      if(!this._active||this.data.demo||this.data.searching)return
      if(Date.now()-this._lastAttempt>=this.retryDelay())this.refresh()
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
    this._net.cancel('weather');this._net.cancel('tiles');this._net.cancel('air');this._net.cancel('alerts')
    const same=this._place&&this._place.id===p.id
    if(!same){
      const cached=this._tileCache.get(p.id)
      if(cached){this._tiles=cached.tiles;this._tileCache.delete(p.id);this._tileCache.set(p.id,{tiles:cached.tiles})}
      else this._tiles=null
    }
    this._place=p;this._lastAttempt=Date.now()
    const haveMap=!!this._tiles
    const isFav=store.isFavorite(wxStore,p)
    this.setData({city:p,demo,showModes:false,showAlert:-1,isFavorite:isFav,mapLabel:haveMap?'地图轮廓':'城市示意',mapLive:haveMap,
      mapDetail:haveMap?'已加载地图建筑轮廓':demo?'离线地标与街区示意':'正在获取街区轮廓',mode:this._mode})
    this.visibility()
    if(demo){
      const pts=weather.demo(this._mode)
      this.present(pts,{daily:pts.daily,air:null,alerts:[]},'天气演示','')
      return
    }
    this._failCount=0
    if(conf.liveMap&&!haveMap){
      this._net.city(p).then(parts=>{
        if(serial!==this._epoch)return
        this._tiles=parts;this._tileCache.set(p.id,{tiles:parts});if(this._tileCache.size>2)this._tileCache.delete(this._tileCache.keys().next().value)
        this.setData({mapLabel:'地图轮廓',mapLive:true,mapDetail:'OpenFreeMap 建筑轮廓，部分高度估算'});this.draw()
      }).catch(()=>{
        if(serial!==this._epoch)return
        this._net.cancel('tiles')
        this.setData({mapLabel:'城市示意',mapLive:false,mapDetail:'地图未加载或建筑不足，当前街区为示意'})
      })
    }else if(!conf.liveMap&&!haveMap)this.setData({mapDetail:'地图加载已关闭，当前街区为示意'})
    const providerId=this.providerFor(p)
    const hit=store.cacheRecord(wxStore,p,weather)
    const cached=store.cacheHit(hit.rec,p,providerId,weather)
    if(cached&&!force&&Date.now()-cached.time<conf.fresh){
      this._lastAttempt=cached.time
      store.touchHit(wxStore,p,cached,weather)
      this.present(cached.points,{daily:cached.daily,air:cached.air,alerts:cached.alerts},'最近更新','')
      return
    }
    this.present(cached?cached.points:[],cached?{daily:cached.daily,air:cached.air,alerts:cached.alerts}:{daily:[],air:null,alerts:[]},cached?'缓存 · 更新中':'正在更新','')
    this._net.forecast(p).then(points=>{
      if(serial!==this._epoch)return
      this._lastAttempt=Date.now();this._failCount=0
      const payload={points,daily:points.daily||[],air:cached?cached.air:null,alerts:cached?cached.alerts:[]}
      store.storeCache(wxStore,p,payload,providerId,Date.now(),weather)
      this.present(points,payload,'当前天气','')
      this.fetchExtras(p,serial,providerId)
    }).catch(e=>{
      if(serial!==this._epoch)return
      this._failCount++
      const fallback=store.cacheHit(hit.rec,p,providerId,weather)
      if(fallback){
        store.touchHit(wxStore,p,fallback,weather)
        this.present(fallback.points,{daily:fallback.daily,air:fallback.air,alerts:fallback.alerts},'上次缓存',errorText(e))
      }else this.present([],{daily:[],air:null,alerts:[]},'暂无实况',errorText(e))
      this.scheduleRetry(serial)
    })
  },
  providerFor(p){return (p.domestic&&conf.domesticForecast)?weather.PROVIDERS.qweather:weather.PROVIDERS.openMeteo},
  // 空气与预警：独立请求、独立降级；晚到结果不覆盖新城市，且不重置天气时间戳。
  fetchExtras(p,serial,providerId){
    this._net.air(p).then(air=>{
      if(serial!==this._epoch)return
      if(!air){this.setData({air:null});return}
      this.setData({air})
      store.mergeExtras(wxStore,p,{air},weather)
    }).catch(()=>{if(serial===this._epoch)this.setData({air:null})})
    if(providerId!==weather.PROVIDERS.qweather){if(this.data.alerts.length)this.setData({alerts:[],showAlert:-1});return}
    this._net.alerts(p).then(alerts=>{
      if(serial!==this._epoch)return
      this.setData({alerts:Array.isArray(alerts)?alerts:[],showAlert:-1})
      store.mergeExtras(wxStore,p,{alerts:Array.isArray(alerts)?alerts:[]},weather)
    }).catch(()=>{if(serial===this._epoch)this.setData({alerts:[],showAlert:-1})})
  },
  scheduleRetry(serial){
    clearTimeout(this._retryTimer)
    if(this._dead||this.data.demo)return
    const delay=this.retryDelayAfterFail()
    this._retryTimer=setTimeout(()=>{
      if(this._dead||serial!==this._epoch||!this._active)return
      if(!this.data.demo)this.refresh()
    },delay)
  },
  present(points,extras,source,notice){
    points=Array.isArray(points)?points:[]
    this._data=points
    const current=points[0]||{}
    const pid=current.providerId||this.providerFor(this._place)
    const provider=weather.providerName(pid)
    this.setData({points,daily:(extras&&extras.daily)||[],air:(extras&&extras.air)||null,
      alerts:(extras&&extras.alerts)||[],showAlert:-1,source,notice,active:0,provider,credits:current.attributions||''})
    this.pick(0)
  },
  pick(i){
    const point=this._data[i]||null
    const t=theme(point||{sky:'unknown',day:true})
    const next=pageGradient(t), changed=next!==this.data.style
    const patch=changed&&!this.data.paused?{oldGradient:this.data.style,fadeKey:this.data.fadeKey==='a'?'b':'a'}:{}
    if(changed){
      clearTimeout(this._skyTimer)
      this._skyTimer=setTimeout(()=>{if(!this._dead)this.setData({oldGradient:''})},570)
    }
    this.setData({point,active:i,style:next,ink:t.ink,dark:t.dark,...patch})
    if(wx.setNavigationBarColor&&wx.canIUse&&wx.canIUse('setNavigationBarColor'))wx.setNavigationBarColor({frontColor:t.dark?'#ffffff':'#000000',backgroundColor:t.sky,animation:{duration:180,timingFunc:'easeIn'}})
    this.draw()
  },
  chooseHour(e){
    const i=Number(e.currentTarget.dataset.index)
    if(this._data[i])this.pick(i)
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
  resetView(){if(this._engine)this._engine.reset()},
  touchStart(e){if(this._engine)this._engine.beginGesture();const a=e.touches;this._gesture=a.length>=2?{span:distance(a)}:{x:a[0].clientX}},
  touchMove(e){
    const a=e.touches,p=this._gesture
    if(!p||!this._engine||!a.length)return
    if(a.length>=2){const d=distance(a);if(p.span>5&&d>5)this._engine.magnify(d/p.span);this._gesture={span:d}}
    else {const x=a[0].clientX;if(Number.isFinite(p.x))this._engine.rotate((x-p.x)*.009);this._gesture={x}}
  },
  touchEnd(e){
    if(e&&e.touches&&e.touches.length){this.touchStart(e);return}
    this._gesture=null;if(this._engine)this._engine.endGesture()
  },
  openModes(){this.setData({showModes:true});this.visibility()},
  closeModes(){this.setData({showModes:false});this.visibility()},
  modeTap(e){this._mode=Number(e.currentTarget.dataset.index);this.select(this._place,true)},
  showInfo(){this.setData({info:true});this.visibility()},
  hideInfo(){this.setData({info:false});this.visibility()},
  toggleFavorite(){
    const p=this._place
    if(!store.validPlace(p))return
    const r=store.toggleFavorite(wxStore,p,places.restore)
    this.setData({favorites:r.list,isFavorite:r.added})
  },
  openSearch(){
    this.setData({query:'',province:'',searching:true,results:[],searchStatus:''});this.visibility()
  },
  closeSearch(){
    this._search++;clearTimeout(this._seek)
    if(this._searchCtl)this._searchCtl.cancel();else this._net.cancel('search')
    this.setData({searching:false});this.visibility()
  },
  chooseProvince(e){
    const item=places.provinces[Number(e.currentTarget.dataset.index)]
    if(!item)return
    this._search++;clearTimeout(this._seek)
    if(this._searchCtl)this._searchCtl.cancel();else this._net.cancel('search')
    this.setData({query:item.name,province:item.name,results:places.domestic.filter(p=>p.province===item.name),searchStatus:'本地取景点 · 清除搜索可返回省份列表'})
  },
  clearSearch(){this.searchValue('')},
  onInput(e){this.searchValue(e.detail.value)},
  onConfirm(){this.searchValue(this.data.query,0)},
  searchValue(v,delay=380){
    const q=String(v||'').slice(0,65).trim()
    ++this._search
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
