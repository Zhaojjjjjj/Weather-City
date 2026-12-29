const {seed} = require('./tone')
function rect(x,y,w,d){return [[x-w/2,y-d/2],[x+w/2,y-d/2],[x+w/2,y+d/2],[x-w/2,y+d/2]]}
function center(r){
  const p=r.reduce((s,v)=>[s[0]+v[0],s[1]+v[1]],[0,0])
  return [p[0]/r.length,p[1]/r.length]
}
const round=(v,a,b)=>Math.max(a,Math.min(b,v))
const central=['sail','dome','wheel','arch','pier','gate','pearl','eiffel','tokyo','tower','canton','pagoda','palace','clock','empire','fin','bay','spire','harbor']
function hasLandmark(city){return central.includes(city.style)}
function model(city,tiles){
  const rand=seed(city.name+'|'+city.lat+','+city.lon)
  const m={fills:[],roads:[],objects:[],river:[],city,real:!!tiles}
  const kind=city.style
  const landmark=hasLandmark(city)
  const reserve=(x,y,a)=>landmark&&Math.hypot(x,y)<(['sail','arch','wheel'].includes(kind)?14:kind==='dome'||kind==='gate'?10:kind==='palace'?14:kind==='bay'?12:kind==='eiffel'?11:7)+a
  function building(ring,z,isGlass,extra={}){
    const [x,y]=center(ring)
    m.objects.push({x,y,ring,z,isGlass,material:rand(),...extra})
  }
  function tree(x,y,h){
    if(Math.abs(x)>49.7||Math.abs(y)>49.7||reserve(x,y,-2))return
    m.objects.push({x,y,z:h||1.3+rand()*1.7,tree:true,material:rand()})
  }
  if(tiles) {
    m.fills=tiles.fills.slice();m.roads=tiles.roads.slice()
    tiles.buildings.forEach(b=>{
      const [x,y]=center(b.ring)
      if(landmark&&Math.hypot(x,y)<(kind==='palace'?9:kind==='bay'?7:kind==='eiffel'?6:3.6))return
      building(b.ring,b.z,b.z>7&&rand()>.3)
    })
    tiles.fills.filter(f=>!f.water).slice(0,70).forEach(f=>{
      const p=center(f.ring)
      if(f.ring.length>3)tree(...p)
    })
  } else {
    // Fully local, seeded illustrations. These are NOT inferred geographic buildings.
    const riverStyle=['coast','wheel','pier','sail','gate','arch','pearl','eiffel','pagoda','clock','canton','river','bay','harbor','palace','fin'].includes(kind)
    const water=riverStyle || kind==='local'&&rand()>.43
    const curve=rand()*Math.PI
    const ry=x=>kind==='arch'||kind==='wheel'?Math.sin(.07*x)*1.2:kind==='pier'? -6+Math.sin(.06*x)*2:kind==='eiffel'?-24+x*.18:kind==='pearl'?21+Math.sin(x*.042+1.4)*8:
        (kind==='pagoda'||kind==='bay'||kind==='harbor')?21+Math.sin(.06*x)*6:23+Math.sin(.057*x+curve)*6
    const wide=['coast','gate','sail','pier'].includes(kind)?28:kind==='pagoda'||kind==='bay'||kind==='harbor'?28:kind==='pearl'?9:kind==='eiffel'?6:6.6
    const lake=wide>20
    const nearWater=(x,y,d=0)=>water&&(lake?y>=ry(x)-d:Math.abs(y-ry(x))<=wide+d)
    const mapPark=(x,y)=>kind==='eiffel'&&Math.abs(x)<10&&y>-22 || kind==='palace'&&Math.abs(x)<15 || kind==='pagoda'&&Math.hypot(x,y)<22
    const nx=kind==='empire'?10:8+Math.floor(rand()*2),ny=kind==='empire'?8:8+Math.floor(rand()*2),dx=100/nx,dy=100/ny
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
      const x=-50+dx*(i+.5),y=-50+dy*(j+.5)
      const garden=rand()<.16||mapPark(x,y)||reserve(x,y,0)
      const ring=rect(x,y,dx-1.7,dy-1.7)
      m.fills.push({ring,garden,variation:rand()})
      if(garden){
        for(let k=0;k<14;k++){
          const tx=x+(rand()-.5)*(dx-2.3),ty=y+(rand()-.5)*(dy-2.3)
          if(!nearWater(tx,ty,.6))tree(tx,ty)
        }
      }else{
        const a=rand()<.72?2:1,b=rand()<.8?2:1
        const tall=kind==='pearl'||kind==='empire'||kind==='fin'||kind==='bay'||kind==='spire'||kind==='tower'
        for(let u=0;u<a;u++)for(let v=0;v<b;v++){
          const wx=(dx-2.6)/a,wy=(dy-2.6)/b
          const bx=x+(u-(a-1)/2)*wx,by=y+(v-(b-1)/2)*wy
          if(nearWater(bx,by,wy*.55)||reserve(bx,by,wx*.32))continue
          const rw=wx*(.62+rand()*.26),rd=wy*(.63+rand()*.28)
          const skyline=tall&&y<8&&rand()<.33
          const z=(1.5+Math.pow(rand(),1.5)*(skyline?20:tall?8:5))*(y>20 ? 0.64:1)
          building(rect(bx,by,rw,rd),z,skyline,{roofDetail:rand()>.26})
        }
        const bx=x+dx/2-1.35,by=y+dy/2-1.4
        if(!nearWater(bx,by,.4))tree(bx,by)
      }
    }
    for(let i=1;i<nx;i++){
      const x=i*dx-50
      m.roads.push({ring:[[x,-50],[x,50]],width:i%4===0?2.1:1.1})
    }
    for(let j=1;j<ny;j++){
      const y=j*dy-50
      m.roads.push({ring:[[-50,y],[50,y]],width:j%4===0?2:1.1})
    }
    if(water){
      const top=[],bottom=[]
      for(let x=-50;x<=50;x+=2){
        top.push([x,ry(x)-(lake?0:wide)])
        bottom.push([x,lake?50:ry(x)+wide])
      }
      m.river=top.concat(bottom.reverse())
      for(let i=0;i<53;i++){
        const x=rand()*94-47,y=lake?ry(x)+2+rand()*(46-ry(x)):ry(x)+(rand()-.5)*wide*1.7
        m.roads.push({ring:[[x,y],[x+.5+rand()*2.6,y]],width:.14,waterLine:true})
      }
      if(kind==='wheel')m.roads.push({ring:[[0,-9],[0,9]],width:3,bridge:true})
      if(!lake) [-50+2*dx,-50+(nx-2)*dx].forEach(x=>m.roads.push({ring:[[x,ry(x)-wide-2],[x,ry(x)+wide+2]],width:1.9,bridge:true}))
      m.boats=[[-12,ry(-12)+(lake?7:0)],[9,ry(9)+(lake?12:1.2)],[33,ry(33)+(lake?4:-2)]]
    }
    if(kind==='pearl'){
      m.objects=m.objects.filter(o=>!((Math.abs(o.x-16)<6&&Math.abs(o.y+14)<6)||(Math.abs(o.x-26)<5&&Math.abs(o.y+7)<6)||(Math.abs(o.x-11)<4&&Math.abs(o.y+24)<4)))
      ;[[16,-14,38],[26,-7,29],[11,-24,25]].forEach(([x,y,z])=>m.objects.push({x,y,z,skyline:true}))
    }
  }
  // Cache fill order and fixed world indices; camera movement must not shuffle lit windows.
  m.fills.sort((a,b)=>Number(!!a.water)-Number(!!b.water))
  m.objects.forEach((o,i)=>{o.order=i})
  if(landmark)m.objects.push({x:0,y:0,z:50,mark:kind})
  return m
}
module.exports={model,rect,center,round,hasLandmark}
