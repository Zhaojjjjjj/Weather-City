/*
 * Small read-only decoder for Mapbox Vector Tile 2.x (Protocol Buffers).
 * Only the OpenMapTiles layers and fields needed for the diorama are interpreted.
 * Geometry units are 1/100 of the visible square, X east, Y south.
 */
const {tiles} = require('./config')
const WORLD = 40075016.686
const LIMIT = 3*1024*1024
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
function plan(p) {
  if(!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||Math.abs(p.lat)>85||Math.abs(p.lon)>180) return []
  const z=14,N=1<<z,lat=p.lat*Math.PI/180
  const x=(p.lon+180)*N/360,y=(1-Math.log(Math.tan(lat)+1/Math.cos(lat))/Math.PI)*N/2
  const meters=WORLD*Math.cos(lat)/N
  const size=Math.min(p.style==='eiffel'?850:1150,meters*.92)
  const width=size/meters,result=[]
  for(let i=Math.floor(x-width/2); i<=Math.floor(x+width/2); i++){
    for(let j=Math.floor(y-width/2);j<=Math.floor(y+width/2);j++){
      if(j<0||j>=N)continue
      const scale=100/width,u=(i-x)*scale,v=(j-y)*scale
      result.push({x:u,y:v,scale,meters:size,z,box:[Math.max(-50,u),Math.max(-50,v),Math.min(50,u+scale),Math.min(50,v+scale)],
        url:tiles+'/'+z+'/'+((i+N)%N)+'/'+j+'.pbf'})
    }
  }
  return result
}
class Reader {
  constructor(buf,start,end){
    this.b=buf;this.i=start||0;this.n=end==null?buf.length:end
    if(this.n>buf.length||this.n<this.i)throw Error('bad vector tile length')
  }
  read(){
    let value=0, mul=1
    for(let j=0;j<10&&this.i<this.n;j++){
      const a=this.b[this.i++];value+=(a&127)*mul
      if(!(a&128))return value
      mul*=128
    }
    throw Error('bad varint')
  }
  part(){
    const size=this.read(),start=this.i
    this.i+=size
    if(this.i>this.n)throw Error('tile truncated')
    return new Reader(this.b,start,this.i)
  }
  str(){
    const a=this.part()
    if(a.n-a.i>200)return ''
    // The stylesheet uses ASCII keys and classes only. Do not collect street/address text.
    let s=''
    while(a.i<a.n)s+=String.fromCharCode(a.b[a.i++])
    return s
  }
  skip(wire){
    if(wire===0)this.read()
    else if(wire===1)this.i+=8
    else if(wire===2){const n=this.read();this.i+=n}
    else if(wire===5)this.i+=4
    else throw Error('unsupported wire')
    if(this.i>this.n)throw Error('tile overflow')
  }
}
function zig(v){return v%2===0?v/2:-(v+1)/2}
function value(a) {
  if(a.i===a.n)return ''
  const t=a.read()
  if(t===10)return a.str()
  if(t===21||t===25){
    if(a.i+(t===21?4:8)>a.n)throw Error('truncated height')
    const d=new DataView(a.b.buffer,a.b.byteOffset+a.i,a.n-a.i)
    return t===21?d.getFloat32(0,true):d.getFloat64(0,true)
  }
  if(t===48)return zig(a.read())
  if(t===32||t===40||t===56)return a.read()
  return ''
}
function area(ring){
  let a=0
  for(let i=0,j=ring.length-1;i<ring.length;j=i++)
    a+=ring[j][0]*ring[i][1]-ring[i][0]*ring[j][1]
  return a/2
}
function clip(ring,box) {
  let out=ring
  for(let s=0;s<4&&out.length;s++){
    const k=s%2, edge=box[s], sign=s<2?1:-1
    const src=out;out=[]
    let a=src[src.length-1]
    for(let j=0;j<src.length;j++){
      const b=src[j],ai=(a[k]-edge)*sign>=0,bi=(b[k]-edge)*sign>=0
      if(ai!==bi){
        const t=(edge-a[k])/(b[k]-a[k])
        out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])
      }
      if(bi)out.push(b)
      a=b
    }
  }
  return out
}
function geometry(g,meta,e) {
  let x=0,y=0,p=[],rings=[],n=0
  const s=meta.scale/e
  while(g.i<g.n){
    const v=g.read(),kind=v%8,count=Math.floor(v/8)
    if(!count||count>60000)throw Error('bad tile path')
    if(kind===7)continue
    if(kind!==1&&kind!==2)throw Error('bad tile command')
    for(let j=0;j<count;j++){
      if(kind===1){if(p.length>1)rings.push(p);p=[]}
      x+=zig(g.read());y+=zig(g.read())
      if(++n>60000||Math.abs(x)>e*20||Math.abs(y)>e*20)throw Error('oversize tile path')
      p.push([meta.x+x*s,meta.y+y*s])
    }
  }
  if(p.length>1)rings.push(p)
  return rings
}
function feature(a,layer,meta,out){
  let g,kind=0,attrs={}
  while(a.i<a.n){
    const tag=a.read()
    if(tag===18){
      const t=a.part()
      while(t.i<t.n){
        const key=layer.keys[t.read()],v=layer.values[t.read()]
        if(key==='height'||key==='render_height'||key==='class'||key==='brunnel')attrs[key]=v
      }
    }else if(tag===24)kind=a.read()
    else if(tag===34)g=a.part()
    else a.skip(tag%8)
  }
  if(!g || (kind!==2&&kind!==3))return
  const road=layer.name==='transportation',bldg=layer.name==='building',water=layer.name==='water'
  const c=attrs.class
  if(road&&(kind!==2||attrs.brunnel==='tunnel'||/^(ferry|rail|aerialway|transit|path|track|pier|minor_construction)$/.test(c)))return
  if(!road&&!bldg&&!water && layer.name!=='park'&&!/^(park|wood|grass|grassland|forest|garden|cemetery|recreation_ground|meadow|pitch)$/.test(c))return
  if(bldg&&out.buildings.length>=1350 || road&&out.roads.length>=560)return
  const rings=geometry(g,meta,layer.extent)
  rings.forEach(r=>{
    if(road){
      const visible=r.some(([x,y])=>Math.abs(x)<=56&&Math.abs(y)<=56)
      if(!visible&&r.length>2)return
      out.roads.push({ring:r,width:/^(motorway|trunk|primary)$/.test(c)?1.45:/^(tertiary|secondary)$/.test(c) ? 0.92:.56,bridge:attrs.brunnel==='bridge'})
      return
    }
    if(kind!==3||area(r)<=0)return // 外轮廓；小比例尺示意省略院落内环。
    const shape=clip(r,meta.box), A=area(shape)
    if(!Number.isFinite(A)|| A<.16 || shape.length<3)return
    if(bldg){
      const h=Number(attrs.render_height || attrs.height)
      const guess=8+Math.abs(Math.floor(shape[0][0]*19+shape[0][1]*3))%20
      const z=clamp((Number.isFinite(h)&&h>0?h:guess)*100/meta.meters,.4,63)
      out.buildings.push({ring:shape,z,area:A})
    }else if(out.fills.length<230){
      out.fills.push({ring:shape,water})
    }
  })
}
function layer(r,meta,out){
  const a={name:'',extent:4096,keys:[],values:[]},start=r.i
  while(r.i<r.n){
    const t=r.read()
    if(t===10){a.name=r.str();break}
    else r.skip(t%8)
  }
  if(!/^(building|transportation|water|park|landcover|landuse)$/.test(a.name))return
  r.i=start
  const bodies=[]
  while(r.i<r.n){
    const t=r.read()
    if(t===26)a.keys.push(r.str())
    else if(t===34)a.values.push(value(r.part()))
    else if(t===18){const f=r.part();if(bodies.length<14000)bodies.push(f)}
    else if(t===40)a.extent=r.read()
    else r.skip(t%8)
  }
  if(a.extent>0&&a.extent<1e6)bodies.forEach(f=>feature(f,a,meta,out))
}
function decode(buffer,meta) {
  const b=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer)
  if(b.length>LIMIT||!b.length)throw Error('empty or oversized tile')
  if(b[0]===31&&b[1]===139)throw Error('compressed tile: enable HTTP gzip decoding')
  const r=new Reader(b),out={buildings:[],roads:[],fills:[]}
  while(r.i<r.n){
    const t=r.read()
    if(t===26)layer(r.part(),meta,out)
    else r.skip(t%8)
  }
  return out
}
function combine(parts){
  const a={buildings:[],roads:[],fills:[]}
  parts.forEach(p=>{a.buildings=a.buildings.concat(p.buildings);a.roads=a.roads.concat(p.roads);a.fills=a.fills.concat(p.fills)})
  if(a.buildings.length<4)throw Error('missing building coverage')
  a.buildings.sort((x,y)=>y.area-x.area)
  a.buildings=a.buildings.slice(0,430)
  a.roads=a.roads.slice(0,640);a.fills=a.fills.slice(0,330)
  return a
}
module.exports={decode,combine,plan,clip,area}
