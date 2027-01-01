const {theme,mix,seed}=require('./tone')
const {rect}=require('./geometry')
const drawLandmark=require('./landmark')
const TAU=2*Math.PI
function unit(w,h){return Math.min(w*.00655,h*.0089)}
function stage(ctx,w,h,m,weather,angle,zoom,fast=false,panX=0,panY=0) {
  const t=theme(weather),rand=seed('world'+m.city.id)
  const ca=Math.cos(angle),sa=Math.sin(angle)
  const tilt=.51,up=Math.sqrt(1-tilt*tilt)
  const s=unit(w,h)*zoom
  const lift=m.focusHeight*up*unit(w,h)*Math.max(0,zoom-1)
  const origin=[w/2+panX,h/2+unit(w,h)*10+lift+panY]
  function P(x,y,z=0){return [origin[0]+s*(x*ca-y*sa),origin[1]+s*((x*sa+y*ca)*tilt-z*up)]}
  const depth=(x,y)=>x*sa+y*ca
  function path(a,close){
    if(!a.length)return
    ctx.beginPath();ctx.moveTo(a[0][0],a[0][1])
    for(let i=1;i<a.length;i++)ctx.lineTo(a[i][0],a[i][1])
    if(close)ctx.closePath()
  }
  function face(a,fill,stroke,width){
    path(a,true);ctx.fillStyle=fill;ctx.fill()
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width||.4;ctx.stroke()}
  }
  function line(a,stroke,width){
    path(a,false);ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()
  }
  function dot(x,y,r,color){
    ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=color;ctx.fill()
  }
  let lightID=1
  const lit=(i,j,r,c)=>((Math.imul(lightID+1,1973)^Math.imul(i+1,7919)^Math.imul(j+7,19937)^Math.imul(r+2,1777)^Math.imul(c+31,421))>>>0)%100
  const ring=(a,z=0)=>a.map(p=>P(p[0],p[1],z))
  function prism(bottom,top,z0,z1,light,shade,roof,glass,windows){
    const B=ring(bottom,z0),T=ring(top,z1),l=bottom.length
    for(let i=0;i<l;i++){
      const j=(i+1)%l
      if(B[j][0]-B[i][0]>=0)continue
      const dx=B[i][0]-B[j][0],dy=(B[i][1]-B[j][1])/tilt
      const fill=dy>=0?light:shade
      face([B[i],B[j],T[j],T[i]],fill,fill,.42)
      if(fast||!windows||z1-z0<1.8||dx<2.6||l>20||B[i][0]<0||B[j][0]>w)continue
      const rows=Math.min(17,Math.round((z1-z0)/(glass?1.45:1.25)))
      if(rows<=0)continue
      const A=B[i],D=B[j],U=T[i],V=T[j]
      const interp=(a,b,f)=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]
      const windowColor=t.dark?'rgba(15,33,62,.78)':(glass?'rgba(236,247,255,.51)':'rgba(41,68,85,.37)')
      if(glass&&s>3.3&&dx>10){
        const panes=Math.min(10,Math.ceil(dx/(s*1.3)))
        for(let n=1;n<panes;n++)line([interp(A,D,n/panes),interp(U,V,n/panes)],'rgba(219,244,255,.38)',s*.09)
        line([U,V],t.dark?t.lamp:'#f7ffff',s*.13)
      }
      for(let row=1;row<=rows;row++){
        const u=(row-.1)/(rows+.4),r=interp(A,U,u),q=interp(D,V,u)
        if(glass){
          line([interp(r,q,.04),interp(r,q,.96)],t.dark&&lit(i,j,row,0)>67?t.lamp:windowColor,Math.max(.3,s*.19))
        }else{
          const cols=Math.min(6,Math.max(1,Math.round(dx/(s*1.1))))
          for(let c=0;c<cols;c++){
            const a=(c+.27)/cols,b=(c+.68)/cols
            line([interp(r,q,a),interp(r,q,b)],((t.dark||t.wet)&&lit(i,j,row,c)>59)?t.lamp:windowColor,Math.max(.32,s*.32))
          }
        }
      }
    }
    face(T,roof,roof,.28)
    if(!fast&&windows&&s>3.4)line([...T,T[0]],t.dark?'rgba(171,205,222,.3)':'rgba(255,255,255,.68)',.11*s)
  }
  function box(x,y,w,d,z0,z1,a,b,c,glass=false,windows=false){
    const R=rect(x,y,w,d);prism(R,R,z0,z1,a,b,c,glass,windows)
  }
  function shaft(x,y,r1,r2,z1,z2,a,b,roof){
    const c1=[],c2=[]
    for(let i=0;i<12;i++){
      const x1=Math.cos(TAU*i/12),y1=Math.sin(TAU*i/12)
      c1.push([x+x1*r1,y+y1*r1]);c2.push([x+x1*r2,y+y1*r2])
    }
    prism(c1,c2,z1,z2,a,b,roof)
  }
  function ball(x,y,z,r,c1,c2,glint=true){
    const p=P(x,y,z),R=r*s
    const g=ctx.createRadialGradient(p[0]-.4*R,p[1]-.43*R,R*.03,p[0],p[1],R)
    g.addColorStop(0,c1);g.addColorStop(.45,mix(c1,c2,.46));g.addColorStop(1,c2)
    dot(p[0],p[1],R,g)
    if(glint)dot(p[0]-.38*R,p[1]-.42*R,R*.075,'rgba(255,255,255,.87)')
  }
  function castShadow(a,z) {
    const offset=t.kind==='sunset'?1.3:t.dark ? 0.42:.64
    const far=a.map(([x,y])=>[x+z*offset,y+z*.30])
    const hull=ring(a).concat(ring(far)).sort((a,b)=>a[0]-b[0]||a[1]-b[1])
    function half(h){
      const p=[]
      for(const o of h){
        while(p.length>1){
          const a=p[p.length-2],b=p[p.length-1]
          if((b[0]-a[0])*(o[1]-a[1])-(b[1]-a[1])*(o[0]-a[0])>0)break
          p.pop()
        }
        p.push(o)
      }
      return p
    }
    const a1=half(hull),b1=half(hull.reverse())
    face(a1.concat(b1),'rgba(18,40,55,'+(t.dark ? 0.33:t.kind==='clear'||t.kind==='sunset' ? 0.17:.11)+')')
  }
  ctx.save()
  ctx.lineJoin='round';ctx.lineCap='round'
  // The contact shadow follows the plate geometry, not a rectangular image.
  const slab=rect(0,0,100,100),deep=ring(slab,-7.3)
  ctx.save()
  ctx.translate(s*1.7,s*3.6)
  for(let k=fast?3:10;k>0;k--){
    const mid=origin[1]+7.3*s*up
    const f=1+k*.016
    face(deep.map(([x,y])=>[origin[0]+(x-origin[0])*f,mid+(y-mid)*f]),'rgba(16,42,63,'+(.012+(10-k)*.0038)+')')
  }
  ctx.restore()
  prism(slab,slab,-7.3,0,t.slab,t.slab2,t.ground)
  const a=ring(slab,-.55),b=ring(slab,-6.9)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    const left=a[j],right=a[i],dx=right[0]-left[0]
    if(dx<45)continue
    const dy=right[1]-left[1]
    ctx.save()
    ctx.transform(dx/(100*s),dy/(100*s),0,1,left[0],left[1])
    ctx.fillStyle=t.dark?'#f5d5a2':'#e6f1e9'
    const text=(m.city.en||m.city.name).toUpperCase()
    ctx.textBaseline='middle';ctx.textAlign='left'
    ctx.font='bold '+(s*3.1)+'px sans-serif'
    ctx.fillText(text.length>18?text.slice(0,16)+'…':text,3.7*s,2.92*s)
    if(dx>135&&text.length<14){
      const coord=(Math.abs(m.city.lat).toFixed(2)+(m.city.lat>=0?'N':'S')+'  '+Math.abs(m.city.lon).toFixed(2)+(m.city.lon>=0?'E':'W'))
      ctx.textAlign='right';ctx.font=(s*2.05)+'px sans-serif';ctx.fillStyle=t.dark?'#ffdc98':'#d1eaf1'
      ctx.fillText(coord,96*s,2.94*s)
    }
    ctx.restore()
    line([a[j],a[i]],'rgba(235,245,250,0.33)',.56)
    line([b[j],b[i]],'rgba(11,23,29,.56)',.53)
  }
  ctx.save()
  path(ring(slab),true);ctx.clip()
  m.fills.forEach(f=>{
    const color=f.water?t.water:f.garden||m.real?(t.snow?t.ground:mix(t.pine,t.leaf,.69)):mix(t.ground,t.road,.14+f.variation*.40)
    face(ring(f.ring),color)
    if(f.water&&!fast)line(ring(f.ring),t.deep,.32*s)
  })
  function road(r) {
    const p=ring(r.ring)
    if(r.waterLine){line(p,'rgba(242,252,255,.5)',r.width*s);return}
    if(r.bridge)line(p,t.slab2,(r.width+.45)*s)
    const glowing=t.dark||t.snow||t.wet
    if(r.width>1.2)line(p,glowing?mix(t.lamp,t.ground,.34):t.light,(r.width+.65)*s)
    line(p,t.dark?mix(t.road,t.lamp,r.width>1.3 ? 0.39:.16):t.road,r.width*s)
    if(r.width>1){
      line(p,t.dark?'rgba(255,220,147,.93)':'rgba(255,253,237,.9)',.15*s)
      if(!fast&&r.ring.length===2&&!r.bridge&&s>3&&!m.real){
        const [[x,y],[u,v]]=r.ring
        for(let i=1;i<10;i++){
          const point=P(x+(u-x)*i/10,y+(v-y)*i/10,.18)
          dot(...point,s*.12,t.dark?t.lamp:'#fff')
        }
      }
      if(!m.real&&!fast){
        for(let k=0;k<(r.bridge?3:7);k++){
          const u=rand()*.94,A=p[0],B=p[p.length-1],v=[B[0]-A[0],B[1]-A[1]],len=Math.hypot(...v)||1
          const x=A[0]+u*v[0],y=A[1]+u*v[1]
          line([[x,y],[x+v[0]/len*s*.95,y+v[1]/len*s*.95]],t.dark?t.lamp:['#fdf6eb','#bc735f','#70899a','#f6c971'][k%4],s*.49)
        }
      }
    }
  }
  m.roads.filter(r=>!r.bridge&&!r.waterLine).forEach(road)
  if(m.river.length){
    face(ring(m.river),t.water,t.deep,s*.65)
    const g=ctx.createLinearGradient(0,h*.37,0,h*.9)
    g.addColorStop(0,'rgba(245,253,255,.3)');g.addColorStop(1,'rgba(18,83,126,.22)')
    face(ring(m.river),g)
    if(!fast){
      const bank=m.river.slice(0,m.river.length/2)
      line(ring(bank),t.dark?'#d4a061':'#f7ead4',s*.48)
      for(let i=2;i<bank.length-1;i+=3){
        const [x,y]=bank[i]
        line([P(x,y),P(x,y,1.45)],t.slab,s*.13)
        dot(...P(x,y,1.45),s*.27,t.dark?t.lamp:'#fffef1')
        if(t.dark)line([P(x,y+.45),P(x,y+2.3)],'rgba(255,215,137,.48)',s*.32)
      }
    }
  }
  m.roads.filter(r=>r.waterLine||r.bridge).forEach(road)
  if(m.boats)m.boats.forEach(([x,y])=>{
    line([P(x-3.1,y-.6),P(x,y),P(x-3.1,y+.6)],'rgba(238,250,251,.77)',.17*s)
    box(x,y,2.1,.72,0,.45,'#f4efe4',t.light,'#fffefa')
    box(x,y,1,.55,.45,.78,t.light,t.shade,'#f4e8d1')
    if(m.profile.coast&&!fast){
      line([P(x,y,.65),P(x,y,4)],t.slab,s*.13)
      face([P(x,y,4),P(x-1.65,y,1),P(x,y,1)],'#fff9e9')
      face([P(x+.15,y,3.5),P(x+1.4,y,1),P(x+.15,y,1)],'#d76847')
    }
  })
  if(!m.real&&!['wheel','pier','arch'].includes(m.city.style)&&m.objects.some(o=>o.mark)){
    const R=m.city.style==='palace'?11:m.city.style==='eiffel'?9:7
    const circle=Array.from({length:36},(_,i)=>P(Math.cos(i/36*TAU)*R,Math.sin(i/36*TAU)*R))
    face(circle,t.snow?t.ground:mix(t.ground,t.road,.58),t.road,s*.8)
    line(circle,t.dark?t.lamp:t.light,.18*s)
  }
  if(!fast)for(const o of m.objects){
    if(o.ring)castShadow(o.ring,o.z)
    else if(!o.tree)castShadow(rect(o.x,o.y,5,5),o.z*.8)
  }
  ctx.restore()
  const ctx3d={P,s,t,ctx,line,dot,face,prism,box,ball,shaft,rand,ring}
  for(const item of m.objects)item.depth=depth(item.x,item.y)
  const sorted=m.objects.slice().sort((a,b)=>a.depth-b.depth)
  sorted.forEach(o=>{
    const {x,y,z,material:k}=o
    lightID=o.order||0
    if(o.tree){
      if(fast&&o.order%2)return
      const r=z*(.29+k*.15)
      const tree1=t.snow?'#eaf5fc':mix(t.leaf,t.pine,.23+k*.38)
      line([P(x,y),P(x,y,z*.8)],t.slab,s*.25)
      const p=P(x,y,z*.66)
      if(m.profile.north&&k>.25){
        face([P(x,y,z*1.45),[p[0]-r*s,p[1]+r*s*.5],[p[0]+r*s,p[1]+r*s*.5]],t.pine)
        face([P(x,y,z*1.45),[p[0]-r*s,p[1]+r*s*.5],p],tree1)
      }else{
        dot(p[0],p[1],s*r,mix(t.pine,t.slab,.28))
        dot(p[0]-.12*r*s,p[1]-.24*r*s,s*r*.92,tree1)
        if(!fast&&s>3.4)dot(p[0]-.36*r*s,p[1]-.56*r*s,s*r*.48,mix(tree1,t.roof,.28))
      }
      return
    }
    if(o.mark||o.skyline){drawLandmark(ctx3d,o);return}
    if(!o.paint||o.paint.key!==t.kind+weather.sky){
      const palette=t.dark?[t.light,'#41566f','#384a66','#51596a']:t.snow?[t.light,'#bbc9d8','#dab69f','#96b0c4']:m.profile.palette
      let a=o.isGlass?mix(t.deep,t.light,.32+k*.32):palette[Math.floor(k*palette.length)]
      if(t.wet)a=mix(a,t.light,.75)
      const b=mix(a,t.slab,t.dark ? .50 : .4)
      const c=t.snow?t.roof:mix(t.roof,a,.12+k*.34)
      o.paint={a,b,c,key:t.kind+weather.sky}
    }
    const {a,b,c}=o.paint
    prism(o.ring,o.ring,0,z,a,b,c,o.isGlass,true)
    if(o.pitched){
      const width=o.ring[1][0]-o.ring[0][0],depth=o.ring[2][1]-o.ring[1][1]
      const tile=t.snow?t.roof:t.dark?'#536677':m.profile.historic?'#657785':k>.5?'#c87559':'#8195a3'
      prism(rect(x,y,width+.32,depth+.32),rect(x,y,width*.72,.15),z,z+Math.min(1.65,depth*.28),tile,mix(tile,t.slab,.38),tile)
    }else if(!fast&&o.roofDetail&&z>2.2)roofcap(o,a,b)
  })
  function roofcap(o,a,b){
      const {x,y,z,material:k}=o,p=o.ring
      const w=p[1][0]-p[0][0],d=p[2][1]-p[1][1]
      box(x+w*.11,y-d*.12,w*.42,d*.42,z,z+.42,a,b,t.roof)
      if(k>.66)box(x-w*.22,y+d*.22,w*.17,d*.24,z,z+.22,b,b,t.light)
  }
  if(weather.sky==='fog'||weather.sky==='overcast'){
    const g=ctx.createLinearGradient(0,0,0,h)
    g.addColorStop(0,'rgba(225,236,236,0)');g.addColorStop(.35,weather.sky==='fog'?'rgba(218,231,234,.42)':'rgba(184,202,211,.1)')
    g.addColorStop(.90,'rgba(178,201,212,0)')
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
  }
  ctx.restore()
}
module.exports={stage,unit}
