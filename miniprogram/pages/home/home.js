const conf=require('../../lib/config')
const places=require('../../lib/places')
const net=require('../../lib/network')
const weather=require('../../lib/weather')
const renderer=require('../../lib/renderer')
const {theme}=require('../../lib/tone')
const DEMO_KEY='city-weather/recent/v1',CACHE='city-weather/weather/v1'
const read=k=>{try{return wx.getStorageSync(k)}catch(e){return null}}
const save=(k,v)=>{try{wx.setStorageSync(k,v)}catch(e){/* storage disabled: the session still works */}}
const pageGradient=t=>'linear-gradient(175deg,'+t.sky+' 0%,'+t.glow+' 46%,'+t.base+' 84%)'
function distance(t){return Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY)}
function cacheValid(items,p){
  const record=Array.isArray(items)&&items.find(r=>r&&r.id===p.id&&r.lat===p.lat&&r.lon===p.lon)
  if(!record||!Array.isArray(record.points)||!record.points.length||!record.points.every(q=>q&&typeof q.label==='string'&&typeof q.day==='boolean'&&q.sky===weather.type(q.code)))return null
  if(!!(p.domestic&&conf.domesticForecast)!==(record.points[0].provider==='和风天气'))return null
  const age=Date.now()-record.time
  return Number.isFinite(age)&&age>=0&&age<conf.stale?record:null
}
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
    oldGradient:"",fadeKey:"",pad:44,header:40,cap:105,city:places.curated[0],point:null,points:[],active:0,source:'正在更新',notice:'',demo:false,
    mapLabel:'城市示意',mapDetail:'',mapLive:false,style:pageGradient(initial),ink:initial.ink,dark:false,paused:false,
    provider:'Open-Meteo',credits:'',query:'',searching:false,searchStatus:'',results:[],recent:[],hot:places.hot,provinces:places.provinces,cnCount:places.domestic.length,province:'',
    modes:weather.modes,mode:0,showModes:false,info:false,canvasError:false
  },
  onLoad(){
    this._net=net.create();this._epoch=0;this._search=0;this._active=true;this._lastFetch=0
    this._geoCache=new Map()
    const sys=wx.getWindowInfo?wx.getWindowInfo():wx.getSystemInfoSync()
    let c
    try{c=wx.getMenuButtonBoundingClientRect()}catch(e){}
    const header=c&&c.height>0?c.height:34,pad=c&&c.top>0?c.top:(sys.statusBarHeight||20)+6
    const cap=c&&c.left>0?sys.windowWidth-c.left+6:105
    this._ratio=sys.pixelRatio||2
    const old=read(DEMO_KEY)
    const recent=Array.isArray(old)?old.filter(places.valid).slice(0,6).map(places.restore):[]
    this.setData({pad,header,cap,recent})
    this._mode=0
    this.select(recent[0]||places.curated[0],!!conf.startInDemo)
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
    if(this._place&&!this.data.demo&&Date.now()-this._lastFetch>conf.fresh)this.refresh()
    this.watch()
  },
  onHide(){this._active=false;clearInterval(this._tick);this.visibility()},
  onUnload(){
    this._dead=true;this._epoch++;this._search++
    clearInterval(this._tick);clearTimeout(this._skyTimer);clearTimeout(this._seek);clearTimeout(this._resize)
    this._net.cancel();if(this._engine)this._engine.destroy()
  },
  watch(){
    clearInterval(this._tick)
    this._tick=setInterval(()=>{
      if(this._active&&!this.data.demo&&!this.data.searching&&Date.now()-this._lastFetch>=conf.fresh)this.refresh()
    },60000)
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
    if(!places.valid(p))return
    const serial=++this._epoch
    this._net.cancel('weather');this._net.cancel('tiles')
    const same=this._place&&this._place.id===p.id
    if(!same)this._tiles=null
    this._place=p;this._lastFetch=Date.now()
    const haveMap=!!this._tiles
    this.setData({city:p,demo,showModes:false,mapLabel:haveMap?'地图轮廓':'城市示意',mapLive:haveMap,
      mapDetail:haveMap?'已加载地图建筑轮廓':demo?'离线地标与街区示意':'正在获取街区轮廓',mode:this._mode})
    this.visibility()
    if(demo){this.present(weather.demo(this._mode),'天气演示','');return}
    if(conf.liveMap&&!haveMap){
      this._net.city(p).then(parts=>{
        if(serial!==this._epoch)return
        this._tiles=parts;this.setData({mapLabel:'地图轮廓',mapLive:true,mapDetail:'OpenFreeMap 建筑轮廓，部分高度估算'});this.draw()
      }).catch(()=>{
        if(serial!==this._epoch)return
        this._net.cancel('tiles')
        this.setData({mapLabel:'城市示意',mapLive:false,mapDetail:'地图未加载或建筑不足，当前街区为示意'})
      })
    }else if(!conf.liveMap&&!haveMap)this.setData({mapDetail:'地图加载已关闭，当前街区为示意'})
    const stored=read(CACHE),cached=cacheValid(stored,p)
    if(cached&&!force&&Date.now()-cached.time<conf.fresh){
      this._lastFetch=cached.time
      this.present(cached.points,'最近更新','');return
    }
    this.present(cached?cached.points:[],cached?'缓存 · 更新中':'正在更新','')
    this._net.forecast(p).then(points=>{
      if(serial!==this._epoch)return
      const other=Array.isArray(stored)?stored.filter(q=>q&&q.id!==p.id):[]
      const time=Date.now();this._lastFetch=time
      save(CACHE,[{id:p.id,lat:p.lat,lon:p.lon,points,time},...other].slice(0,8))
      this.present(points,'当前天气','')
    }).catch(e=>{
      if(serial!==this._epoch)return
      const fallback=cacheValid(stored,p)
      if(fallback)this.present(fallback.points,'上次缓存',errorText(e))
      else this.present([],'暂无实况',errorText(e))
    })
  },
  present(points,source,notice){
    this._data=points
    const current=points[0]||{}
    const provider=current.provider||(this._place.domestic&&conf.domesticForecast?'和风天气':'Open-Meteo')
    this.setData({points,source,notice,active:0,provider,credits:current.attributions||''})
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
    if(wx.setNavigationBarColor)wx.setNavigationBarColor({frontColor:t.dark?'#ffffff':'#000000',backgroundColor:t.sky,animation:{duration:180,timingFunc:'easeIn'}})
    this.draw()
  },
  chooseHour(e){
    const i=Number(e.currentTarget.dataset.index)
    if(this._data[i])this.pick(i)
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
  openSearch(){
    this.setData({query:'',province:'',searching:true,results:[],searchStatus:''});this.visibility()
  },
  closeSearch(){
    this._search++;clearTimeout(this._seek);this._net.cancel('search')
    this.setData({searching:false});this.visibility()
  },
  chooseProvince(e){
    const item=places.provinces[Number(e.currentTarget.dataset.index)]
    if(!item)return
    this._search++;clearTimeout(this._seek);this._net.cancel('search')
    this.setData({query:item.name,province:item.name,results:places.domestic.filter(p=>p.province===item.name),searchStatus:'本地取景点 · 清除搜索可返回省份列表'})
  },
  clearSearch(){this.searchValue('')},
  onInput(e){this.searchValue(e.detail.value)},
  onConfirm(){this.searchValue(this.data.query,0)},
  searchValue(v,delay=380){
    const q=String(v||'').slice(0,65).trim(),token=++this._search
    this._net.cancel('search');clearTimeout(this._seek)
    const local=q?places.local(q).slice(0,40):[]
    if(local.length&&(this.data.demo||local[0].domestic&&local[0].name===q.replace(/市$/,''))){
      this.setData({query:v,province:'',results:local,searchStatus:'本地匹配 · '+local.length+' 个取景点'})
      return
    }
    this.setData({query:v,province:'',results:local,searchStatus:!q?'':this.data.demo?'演示仅搜索内置取景点，返回当前天气后可联网搜索':q.length<2?'输入至少两个字搜索更多城市':'搜索中…'})
    if(q.length<2||this.data.demo)return
    const finish=results=>{
      if(token!==this._search)return
      const list=places.merge(q,results)
      this.setData({results:list,searchStatus:list.length?'':'没有匹配地点，试试拼音或英文名'})
    }
    if(this._geoCache.has(q)){finish(this._geoCache.get(q));return}
    this._seek=setTimeout(()=>{
      this._net.search(q).then(rows=>{
        if(token!==this._search)return
        this._geoCache.set(q,rows);if(this._geoCache.size>25)this._geoCache.delete(this._geoCache.keys().next().value)
        finish(rows)
      }).catch(()=>{
        if(token===this._search)this.setData({searchStatus:'在线搜索暂不可用，可选择内置城市'})
      })
    },delay)
  },
  chooseCity(e){
    const {group,index}=e.currentTarget.dataset,p=this.data[group]&&this.data[group][Number(index)]
    if(!places.valid(p))return
    const recent=[p,...this.data.recent.filter(r=>r.id!==p.id)].slice(0,6)
    save(DEMO_KEY,recent);this.setData({recent})
    this.closeSearch()
    this.select(p,this.data.demo)
  },
  nop(){}
})
