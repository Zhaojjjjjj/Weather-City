const {stage,unit}=require('./scene')
const {theme,seed,mix}=require('./tone')
const {model,round}=require('./geometry')
const TAU=2*Math.PI
function circle(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,Math.max(.01,r),0,TAU);c.fill()
}
// 云层渐变按画布上下文缓存（每帧 4–8 次创建 → 每上下文每主题 1 次）；坐标系由绘制时 CTM 决定。
const cloudGradients=new WeakMap()
function cloudGradient(c,t){
  let cache=cloudGradients.get(c)
  if(!cache)cloudGradients.set(c,cache={})
  const k=t.dark?'dark':t.wet?'wet':'dry'
  let g=cache[k]
  if(!g){
    g=c.createLinearGradient(0,-14,0,9)
    g.addColorStop(0,t.dark?'#96adc8':t.wet?'#d3e2ee':'#fffef4')
    g.addColorStop(1,t.dark?'#506782':t.wet?'#92afc2':'#d9e9f1')
    cache[k]=g
  }
  return g
}
function cloud(c,x,y,s,t,opacity) {
  c.save();c.translate(x,y);c.scale(s,s)
  const gradient=cloudGradient(c,t)
  c.globalAlpha=opacity
  c.beginPath();c.moveTo(-34,6)
  c.bezierCurveTo(-37,-1,-26,-8,-19,-5)
  c.bezierCurveTo(-14,-19,2,-18,8,-10)
  c.bezierCurveTo(17,-15,26,-7,26,-2)
  c.bezierCurveTo(34,-3,39,2,36,6)
  c.bezierCurveTo(20,10,-20,10,-34,6)
  c.fillStyle=gradient;c.fill();c.restore()
}
const particles=(()=>{const r=seed('atmosphere');return Array.from({length:168},()=>[r(),r(),r(),r()])})()
function sky(c,w,h,t,f,time,opacity=1) {
  const sunlight=['clear','partly','cloud'].includes(f.sky)
  const night=!f.day
  c.save()
  c.globalAlpha=opacity
  if(night){
    const count=f.sky==='clear'?70:25
    for(let i=0;i<count;i++){
      const p=particles[i]
      c.globalAlpha=opacity*(.42+.35*Math.sin(time*1.1+p[1]*30))
      circle(c,p[0]*w,p[1]*h*.6,.35+p[3]*.8,'#fffbe3')
    }
    c.globalAlpha=opacity
  }
  if(sunlight){
    const x=w*.786,y=h*.165,r=w*(night ? 0.043:.058)
    const halo=c.createRadialGradient(x,y,0,x,y,r*3.3)
    halo.addColorStop(0,night?'rgba(245,255,255,.5)':'rgba(255,237,159,.78)')
    halo.addColorStop(1,'rgba(255,248,194,0)')
    circle(c,x,y,r*3.3,halo)
    const orb=c.createLinearGradient(0,y-r,0,y+r)
    orb.addColorStop(0,night?'#ffffff':t.kind==='sunset'?'#fff4ad':'#fff9c7')
    orb.addColorStop(1,night?'#fff0bf':t.kind==='sunset'?'#ff8958':'#ffc352')
    circle(c,x,y,r,orb)
    if(night){
      ;[[-.3,-.45,.21],[.5,.25,.24],[-.2,.5,.15]].forEach(([u,v,k])=>circle(c,x+r*u,y+r*v,r*k,'rgba(185,173,153,.25)'))
    }
  }
  const dense=['overcast','rain','storm','snow','fog'].includes(f.sky)
  const n=dense?8:f.sky==='cloud'?6:f.sky==='partly'?4:2
  const ratio=w/390,speed=.45+Math.min(2,f.speed/20)
  for(let i=0;i<n;i++){
    const a=[[.14,.235,.96],[.89,.305,.75],[.77,.22,1.25],[.22,.105,.64],[.61,.125,1.08],[.02,.344,.72],[.39,.226,1.42],[.94,.085,.83]][i]
    const dx=Math.sin(time*.088*speed+i*1.6)*9
    cloud(c,w*a[0]+dx,h*a[1],ratio*a[2]*(dense?1.43:1),t,opacity*(night ? 0.48:.81))
  }
  c.restore()
}
function atmosphere(c,w,h,t,f,u,quality=1,opacity=1){
  const snow=f.sky==='snow',rain=t.wet,fog=f.sky==='fog'
  c.save()
  if(snow||rain){
    const strong=[65,67,75,82,86,95,96,99].includes(f.code)
    const n=Math.round(quality*(strong?145:(f.precipitation||0)<1?53:97))
    const wind=-Math.sin((f.direction||0)*Math.PI/180)*Math.min(28,f.speed||0)
    const frac=a=>a-Math.floor(a)
    for(let i=0;i<n;i++){
      const p=particles[i],speed=snow ? 0.08+p[2]*.085:.83+p[2]*.79
      let y=frac(p[0]+u*speed),alpha=Math.min(1,y*8,(1-y)*10)
      const x=frac(p[1]+(snow?Math.sin(u*.9+7*p[0])*.024:0)+u*wind*.00073)
      c.globalAlpha=opacity*alpha*(.38+p[3]*.60)
      if(snow)circle(c,x*w,y*h,.55+p[2]*1.46,'#fff')
      else{
        c.beginPath();c.moveTo(x*w,y*h);c.lineTo(x*w+wind*.21,y*h+4+p[2]*10)
        c.lineWidth=.48+p[2]*.65;c.strokeStyle=t.dark?'rgba(213,240,255,.84)':'rgba(236,251,255,.95)';c.stroke()
      }
    }
    if(f.sky==='storm'){
      const pulse=Math.sin(u*.89)
      if(pulse>.91){
        c.globalAlpha=opacity*(pulse-.91)*5
        c.beginPath();c.moveTo(w*.84,h*.16);c.lineTo(w*.78,h*.27);c.lineTo(w*.832,h*.267);c.lineTo(w*.74,h*.405)
        c.strokeStyle='#ecf5ff';c.lineWidth=1.6;c.stroke()
      }
    }
  }
  if(fog){
    c.globalAlpha=opacity
    for(let i=0;i<7;i++){
      const y=h*(.23+i*.084),x=w*(.5+Math.sin(u*.17+i*5)*.36)
      const g=c.createLinearGradient(0,y-26,0,y+26)
      g.addColorStop(0,'rgba(246,250,248,0)');g.addColorStop(.47,'rgba(246,250,248,.34)');g.addColorStop(1,'rgba(246,250,248,0)')
      c.fillStyle=g;c.fillRect(x-w*.66,y-26,w*1.32,52)
    }
  }
  c.restore()
}
// One clock per canvas. Inputs only update targets; paint at most once per frame.
// A single extra offscreen snapshot is allocated lazily and reused across transitions.
function create(canvas,width,height,dpr,offscreen) {
  const ratio=Math.min(dpr||1,2,Math.sqrt(920000/(width*height)))
  const W=Math.max(1,Math.round(width*ratio)),H=Math.max(1,Math.round(height*ratio))
  canvas.width=W;canvas.height=H
  const c=canvas.getContext('2d')
  if(!c)throw Error('Canvas unavailable')
  c.scale(ratio,ratio)
  const now=()=>typeof performance!=='undefined'&&performance.now?performance.now():Date.now()
  let cache=null,cc=null,snapshot=null,sc=null,fade=0,duration=520,painted=false
  let active=false,token=null,dirty=true,scene=null,f=null,t=null,paused=false,dead=false
  let angle=.56,zoom=1,targetA=angle,targetZ=zoom,velocity=0,lastDrag=null,drag=false,motion=false
  let panX=0,panY=0
  let elapsed=0,lastTime=null,lastDraw=null,quality=1,debt=0,good=0,wasFast=false,cap=0
  let previousCity=null,previousTiles=null,key='',frames=0,modelFrames=0,lowFrames=0
  // 静止降帧：无交互 5 秒后默认 30fps（仅省电，不改变画面；任何交互立即恢复）。
  let idleAt=0,idle=false,IDLE_AFTER=5000,activity=false
  function markActive(){activity=true;if(idle)schedule()}
  try{
    cache=offscreen(W,H);cc=cache.getContext('2d');cc.scale(ratio,ratio)
  }catch(e){cache=null;cc=null;quality=.55}
  function snapshotFrame(ms){
    if(!painted||paused||!cc||!active)return
    try{
      if(!snapshot){snapshot=offscreen(W,H);sc=snapshot.getContext('2d')}
      sc.clearRect(0,0,W,H);sc.drawImage(canvas,0,0,W,H)
      fade=duration=ms
    }catch(e){snapshot=null;sc=null;fade=0}
  }
  function render(ms){
    if(!scene||!f)return
    const tm=ms*.001
    c.clearRect(0,0,width,height)
    const amount=fade/duration,opacity=1-amount*amount*(3-2*amount)
    sky(c,width,height,t,f,tm,opacity)
    const fast=motion||!cc
    if(cc&&(dirty||wasFast!==fast)){
      cc.clearRect(0,0,width,height)
      stage(cc,width,height,scene,f,angle,zoom,fast,panX,panY);modelFrames++
    }
    if(cache){
      c.globalAlpha=opacity
      try{c.drawImage(cache,0,0,width,height)}
      catch(e){cache=null;cc=null;quality=.55}
    }
    c.globalAlpha=1
    if(!cache){stage(c,width,height,scene,f,angle,zoom,true,panX,panY);modelFrames++}
    dirty=false;wasFast=fast
    atmosphere(c,width,height,t,f,tm,quality*(fast ? .62 : 1),opacity)
    if(snapshot&&fade>0){
      // old frame includes atmosphere; the new frame is already in place underneath.
      const q=fade/duration
      c.save();c.globalAlpha=q*q*(3-2*q)
      try{c.drawImage(snapshot,0,0,width,height)}catch(e){fade=0}
      c.restore()
    }
    painted=true;frames++;if(fast)lowFrames++
  }
  function halt(){
    if(token!=null){
      if(canvas.cancelAnimationFrame)canvas.cancelAnimationFrame(token)
      else clearTimeout(token)
    }
    token=null;lastTime=null;lastDraw=null
  }
  function tune(cost,dt){
    // Hysteresis prevents the rendering tier from oscillating on single slow frames.
    if(cost>15||(!cap&&dt>27)){
      good=0;if(++debt>=6){quality=Math.max(.46,quality-.18);debt=0;if(quality<=.65)cap=30}
    }else if(cost<10&&dt<44){
      debt=Math.max(0,debt-1)
      if(++good>=65){quality=Math.min(1,quality+.18);good=0;if(quality>.7)cap=0}
    }else good=0
  }
  function tick(stamp){
    token=null
    if(!active||!scene||dead)return
    const v=Number.isFinite(stamp)?stamp:now()
    const dt=lastTime==null?0:round(v-lastTime,0,50)
    lastTime=v
    if(!paused)elapsed+=dt
    if(!drag&&Math.abs(velocity)>.00004){
      targetA+=velocity*dt;velocity*=Math.exp(-dt/118)
    }else if(!drag)velocity=0
    const diff=targetA-angle,zoomDiff=targetZ-zoom
    const moving=drag&&motion||Math.abs(diff)>.00055||Math.abs(zoomDiff)>.0004||Math.abs(velocity)>.00004&&!drag
    if(moving||motion!==moving){
      const k=paused?1:1-Math.exp(-Math.max(dt,8)/(drag?20:46))
      angle=moving?angle+diff*k:targetA;zoom=moving?zoom+zoomDiff*k:targetZ
      dirty=true
    }
    motion=moving
    if(fade>0)fade=Math.max(0,fade-dt)
    if(activity){
      activity=false;idleAt=v
      if(idle){idle=false;lastDraw=null}
    }
    const idleNow=!paused&&!moving&&v-idleAt>IDLE_AFTER
    if(idleNow!==idle)idle=idleNow
    const since=lastDraw===null?Infinity:v-lastDraw
    const span=(cap||!cc||idle)?31:15
    if((dirty||!paused||fade>0)&&(since>=span||lastDraw===null||paused||dirty&&moving&&!cap)){
      const start=now()
      render(elapsed)
      if(lastDraw!==null&&!paused&&!idle)tune(now()-start,since)
      lastDraw=v
    }
    if(!paused||motion||dirty||fade>0)schedule()
  }
  function schedule(){
    if(dead||!active||token!=null||!scene)return
    token=canvas.requestAnimationFrame?canvas.requestAnimationFrame(tick):setTimeout(()=>tick(now()),16)
  }
  function refresh(){dirty=true;schedule()}
  function cut(){drag=false;velocity=0;lastDrag=null}
  // Limit the focal point in model space, so even a diagonal drag keeps the city in view.
  function position(x,y){
    const limit=Math.max(0,targetZ-1)*unit(width,height)*53
    const k=limit?Math.max(1,Math.hypot(x,y/.6)/limit):1
    panX=limit?x/k:0;panY=limit?y/k:0
  }
  return {
    update(city,weather,tiles){
      if(dead)return
      markActive()
      const cityChanged=!previousCity||previousCity.id!==city.id||city.lat!==previousCity.lat||city.lon!==previousCity.lon
      const geo=cityChanged||tiles!==previousTiles
      const next=theme(weather),newKey=next.kind+'/'+weather.sky
      if(geo||key!==newKey)snapshotFrame(cityChanged?360:520)
      if(geo){
        scene=model(city,tiles);previousCity=city;previousTiles=tiles
        if(cityChanged){cut();targetA=angle=.56;targetZ=zoom=1;panX=panY=0;motion=false}
      }
      f=weather;t=next
      if(geo||newKey!==key)refresh()
      else schedule()
      key=newKey
    },
    beginGesture(){markActive();cut();drag=true;fade=0},
    endGesture(){
      markActive();drag=false
      if(lastDrag===null||now()-lastDrag>90||paused)velocity=0
      lastDrag=null;schedule()
    },
    rotate(delta){
      if(!Number.isFinite(delta))return
      markActive()
      const ts=now();fade=0
      if(drag&&!paused){
        const dt=lastDrag===null?16:round(ts-lastDrag,7,60)
        velocity=round(velocity*.48+delta/dt*.52,-.0045,.0045);lastDrag=ts
      }
      targetA+=delta;refresh()
    },
    magnify(factor){
      if(!Number.isFinite(factor)||factor<=0)return targetZ
      const before=targetZ
      targetZ=round(targetZ*factor,.7,4)
      position(panX*targetZ/before,panY*targetZ/before)
      markActive();velocity=0;fade=0;refresh()
      return targetZ
    },
    pan(dx,dy){
      if(!Number.isFinite(dx)||!Number.isFinite(dy)||targetZ<=1)return
      position(panX+dx,panY+dy);markActive();velocity=0;fade=0;refresh()
    },
    camera(){
      const size=unit(width,height)
      return {angle:targetA,zoom:targetZ,x:panX/size,y:panY/size}
    },
    restore(view){
      angle=targetA=view.angle;zoom=targetZ=view.zoom
      const size=unit(width,height)
      position(view.x*size,view.y*size);refresh()
    },
    reset(){markActive();cut();fade=0;targetA=angle+Math.atan2(Math.sin(.56-angle),Math.cos(.56-angle));targetZ=1;panX=panY=0;refresh()},
    pause(value){
      markActive();paused=!!value
      if(paused){cut();fade=0;angle=targetA;zoom=targetZ;motion=false}
      lastTime=null;refresh()
    },
    start(){if(!active){active=true;markActive();lastTime=null;lastDraw=null;schedule()}},
    stop(){active=false;cut();halt()},
    destroy(){
      dead=true;active=false;halt()
      for(const layer of [cache,snapshot])if(layer){layer.width=1;layer.height=1}
      cache=cc=snapshot=sc=scene=previousCity=previousTiles=null
    },
    stats(){return {frames,modelFrames,lowFrames,quality,cap,angle,zoom,panX,panY,elapsed,fade,active,paused,idle,scheduled:token!==null}},
    render
  }
}
module.exports={create,sky,atmosphere}
