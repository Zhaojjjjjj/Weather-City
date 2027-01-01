// Original low-poly interpretations, not surveyed geometry or copied landmark meshes.
const {mix}=require('./tone')
const {rect}=require('./geometry')

// Dispatch table replacing the previous if/else chain. Every function below is a
// straight extraction of the old branch body; `g` carries exactly the values the
// old closures captured (x, y, k, the palette, the drawing primitives), so this
// is a pure refactor -- no change to rendered output.

function drawSkyline(g){
  const {o,x,y,sky,steel,silver,white,shade,shaft,prism,box,rod}=g
  const z=o.z
  if(z>35){
    shaft(x,y,3.6,2.7,0,z,sky,steel,silver)
    for(let f=1;f<14;f++)shaft(x,y,3.55-f*.064,3.51-f*.064,z*f/14,z*f/14+.23,white,sky,sky)
    rod([x-1,y-1,0],[x+1,y+1,z],white,.31)
  } else if(z>27){
    prism(rect(x,y,6.5,5.8),rect(x,y,3.4,3),0,z,sky,shade,white,true,true)
    box(x,y,3.5,3,z,z+.75,silver,steel,sky)
  }else{
    for(let f=0;f<5;f++)box(x,y,5.5-f*.69,5.5-f*.69,f*z*.19,(f+1)*z*.19,steel,shade,white,true,true)
    rod([x,y,z*.94],[x,y,z+1.7],steel,.34)
  }
}

function drawWheel(g){
  const {t,s,P,line,ball,rod,red,shade,white,silver}=g
  const A=Math.PI*2,N=30
  for(const f of [-1,1]){
    rod([-6,f*3,0],[0,0,15],white,.85);rod([6,f*3,0],[0,0,15],silver,.85)
    const r=[]
    for(let i=0;i<=N;i++){
      const a=A*i/N,v=[12*Math.cos(a),f*.71,15+12*Math.sin(a)]
      r.push(P(...v))
      if(i%2===0)rod([0,0,15],v,white,.14)
      if(f===1&&i<N)ball(...v,.77,t.dark?t.lamp:red,shade,false)
    }
    line(r,t.dark?t.lamp:white,.55*s)
  }
  ball(0,0,15,1.27,red,shade)
}

function drawDome(g){
  const {t,paint,box,shaft,rod,roof,light}=g
  const brick=paint('#b45738'),slate=t.snow?t.roof:paint('#256b68')
  function onion(x,y,z,r){
    shaft(x,y,r*.73,r*.8,z,z+r*1.2,brick,paint('#763527'),roof)
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      rod([x+Math.cos(a)*r*.8,y+Math.sin(a)*r*.8,z+r*.25],[x+Math.cos(a)*r*.8,y+Math.sin(a)*r*.8,z+r*.96],t.dark?t.lamp:light,.29)
    }
    const profile=[.85,1.03,1.04,.94,.72,.44,.19,.07]
    for(let i=1;i<profile.length;i++)shaft(x,y,r*profile[i-1],r*profile[i],z+r*(1.2+(i-1)*.25),z+r*(1.2+i*.25),slate,paint('#205254'),slate)
    rod([x,y,z+2.9*r],[x,y,z+3.6*r],light,.3);rod([x-r*.18,y,z+3.38*r],[x+r*.18,y,z+3.38*r],light,.26)
  }
  box(0,0,14,11,0,7,brick,paint('#823523'),slate,false,true)
  box(0,0,9,16,0,7,brick,paint('#823523'),slate,false,true)
  onion(0,0,7,4.9)
  for(const a of [-1,1])for(const b of [-1,1])onion(a*5.4,b*4.8,6,1.7)
}

function drawSail(g){
  const {t,prism,box,sky,shade,white,silver,steel,rod}=g
  box(0,0,23,13,0,2,silver,steel,white,false,true)
  for(let j=0;j<2;j++)for(let i=3;i>=0;i--){
    const X=(i-1.5)*5.4,Y=j*6-3,H=(j?17:27)+[0,8,6,1][i]
    const top=X*.88
    prism(rect(X,Y,4.3,4.2),rect(top,Y-2,3.6,3.5),2,H,sky,shade,white,true,true)
    for(const sign of [-1,1])rod([X+sign*2.13,Y+2.1,2],[top+sign*1.8,Y-.25,H],silver,.2)
  }
  box(0,-5,23,4.6,24,26,silver,steel,t.dark?t.lamp:white,true,true)
  for(let x=-11;x<=11;x+=1.1)rod([x,-2.7,24],[x,-2.7,26],t.dark?t.lamp:white,.12)
}

function drawGate(g){
  const {t,sky,steel,silver,white,shade,box,prism,rod,P}=g
  for(const f of [-1,1].sort((a,b)=>P(a,0)[1]-P(b,0)[1])){
    prism(rect(f*7,0,6,6),rect(f*6,0,4.8,4),0,26,sky,steel,silver,true,true)
    prism(rect(f*6,0,4.8,4),rect(f*3.8,0,6,4),26,33,silver,steel,white,true,true)
    for(const side of [-1,1]){
      rod([f*4,side*3,0],[f*3.6,side*2,26],t.dark?t.lamp:white,.24)
      rod([f*3.6,side*2,26],[0,side*2,33],t.dark?t.lamp:white,.24)
    }
  }
  box(0,0,13.6,4,33,35,white,shade,sky)
}

function drawArchOrPier(g){
  const {k,t,paint,box,prism,shaft,silver,steel,white,red,light,roof,shade,rod,P}=g
  if(k==='arch'){
    const tile=t.snow?t.roof:paint('#405763')
    for(const i of [-2,-1,0,1,2].sort((a,b)=>P(0,a)[1]-P(0,b)[1])){
      const z=i===0?4:3
      box(0,i*5,5,1.5,0,2,silver,steel,white)
      box(0,i*5,5.3,5,2,2.55,silver,steel,light)
      box(0,i*5,4,4.9,2.55,2+z,red,paint('#943923'),light,false,true)
      for(const sign of [-1,1])for(const offset of [-2,0,2]){
        const x=sign*2.1,y=i*5+offset
        rod([x,y,2.5],[x,y,z+2],t.dark?t.lamp:light,.2)
      }
      prism(rect(0,i*5,6,5.6),rect(0,i*5,1,3.4),2+z,4+z,tile,steel,white)
      if(i===0)prism(rect(0,0,4.4,4.6),rect(0,0,.6,3.2),7.4,9.6,tile,shade,light)
    }
  }else{
    box(0,-6,3.4,19,.16,.76,light,steel,white)
    shaft(0,2,5.6,5.6,0,1,silver,steel,white)
    for(let i=0;i<2;i++){
      shaft(0,2,3.3-i*.6,3.3-i*.6,1+4*i,4+4*i,red,paint('#823e25'),light)
      shaft(0,2,5-i,.97,4+4*i,6+4*i,roof,paint('#966130'),light)
    }
  }
}

function drawPearl(g){
  const {t,s,P,line,ball,rod,shaft,marker,paint,silver,steel,white,red}=g
  shaft(0,0,5.5,4.7,0,1.2,silver,steel,white)
  for(let i=0;i<3;i++){
    const ang=i*Math.PI*2/3+.36,u=Math.cos(ang),v=Math.sin(ang)
    rod([u*6,v*6,.8],[u*.95,v*.95,15],steel,1.5)
    rod([u*6-.18,v*6,.8],[u*.95-.18,v*.95,15],white,.76)
    rod([u*1.05,v*1.05,1],[u*1.05,v*1.05,37],silver,1.14)
    rod([u*1.05-.24,v*1.05,15],[u*1.05-.24,v*1.05,35],white,.33)
  }
  const magenta=t.dark?'#ff72b2':'#ff8fa7',deep=t.dark?'#8a285f':paint('#aa284e')
  function globe(z,r) {
    ball(0,0,z,r,magenta,deep)
    const p=P(0,0,z)
    for(const j of [-.27,0,.27]){
      const a=[]
      for(let f=0;f<=16;f++){
        const th=f*Math.PI/16
        a.push([p[0]+Math.cos(th)*r*s*.93,p[1]+(j+Math.sin(th)*.30)*r*s])
      }
      line(a,j===0?(t.dark?t.lamp:white):'rgba(255,226,232,.59)',s*(j===0 ? 0.44:.18))
    }
  }
  globe(12.7,5.15)
  ;[21,24,27].forEach(z=>{shaft(0,0,1.83,1.83,z,z+.77,deep,deep,magenta)})
  globe(33.7,4.08)
  shaft(0,0,1.12,.66,37.4,44,silver,steel,white)
  globe(44.3,1.76)
  shaft(0,0,.52,.12,45.8,53.5,silver,steel,white)
  for(let z=47;z<53;z+=2)shaft(0,0,.38,.27,z,z+.8,red,deep,red)
  marker(53.6)
}

function drawEiffelOrTokyo(g){
  const {k,t,s,x,y,P,line,rod,box,marker,paint,white,light,red}=g
  const tokyo=k==='tokyo',L=tokyo?8:10,a=tokyo?red:paint('#9a624b'),b=tokyo?white:paint('#583e36')
  const pts=[[L,0],[L*.58,9],[L*.33,18],[L*.14,29],[.57,40]]
  const legs=[[-1,-1],[1,-1],[-1,1],[1,1]].sort((a,b)=>P(a[0],a[1])[1]-P(b[0],b[1])[1])
  legs.forEach(([u,v])=>{
    for(let j=0;j<pts.length-1;j++){
      const [r,z]=pts[j],[r2,z2]=pts[j+1]
      const A=[u*r*.72,v*r*.72,z],B=[u*r2*.72,v*r2*.72,z2]
      rod(A,B,b,1.34-.22*j);rod(A,B,tokyo&&j%2?white:a,.85-.15*j)
      for(const axis of [0,1]){
        if(j===0)continue
        const left=(f,r0)=>[u*r0*.72*(axis===0?f:1),v*r0*.72*(axis===1?f:1)]
        for(let q=0;q<4;q++){
          const f=q/4,g2=(q+1)/4,rA=r+(r2-r)*f,rB=r+(r2-r)*g2
          const F=[...left(q%2?1:-1,rA),z+(z2-z)*f],G=[...left(q%2?-1:1,rB),z+(z2-z)*g2]
          rod(F,G,t.dark?t.lamp:a,.136)
        }
      }
    }
  })
  if(!tokyo){
    for(let i=0;i<4;i++){
      const r=[]
      for(let j=0;j<=16;j++){
        const v=j/8-1,z=1.7+5.5*Math.sqrt(1-v*v)
        const a=(i%2?1:-1)*(L-z*.42)*.7
        r.push(P(i<2?v*a:a,i<2?a:v*a,z))
      }
      line(r,b,.53*s)
    }
  }
  for(const [z,w] of [[9,11],[18,6.2],[39,2.7]]){
    box(x,y,w,w,z,z+(tokyo?2.25:.76),a,b,t.snow?t.roof:light)
    box(x,y,w*1.04,w*1.04,z+.56,z+1.1,t.dark?t.lamp:white,t.dark?light:a,a)
  }
  rod([x,y,40],[x,y,47],a,.7);rod([x,y,45.3],[x,y,49],white,.4)
  marker(49.1)
}

function drawPagodaOrPalace(g){
  const {k,t,paint,box,prism,shaft,rod,red,white,silver,light,roof}=g
  const levels=k==='pagoda'?6:2
  const main=(x,y,w,z,n)=>{
    for(let i=0;i<n;i++){
      const a=w*(1-i*(n===2 ? 0.20:.082)),depth=a*.79,base=z+i*4.1
      box(x,y,a*.77,depth*.77,base,base+3,red,paint('#863c30'),light,false,true)
      box(x,y,a*.96,depth*.96,base+.1,base+.47,white,silver,light)
      const R=rect(x,y,a*1.14,depth*1.14),S=rect(x,y,a*.62,depth*.53)
      prism(R,S,base+2.9,base+4.5,roof,t.snow?t.light:paint('#885e41'),roof)
      R.forEach(([u,v])=>rod([u,v,base+2.85],[u+(u-x)*.09,v+(v-y)*.09,base+3.48],roof,.45))
    }
  }
  box(0,0,k==='palace'?22:10,k==='palace'?16:10,0,1.5,white,silver,t.roof)
  if(k==='palace'){main(-9,0,5.5,1.5,1);main(9,0,5.5,1.5,1)}
  main(0,0,k==='palace'?14:9.6,1.5,levels)
  if(k==='pagoda')shaft(0,0,.61,.11,26,30,light,roof,light)
}

function drawBay(g){
  const {box,prism,paint,silver,shade,white}=g
  for(const a of [-8,0,8])prism(rect(a,-1,5.7,4.5),rect(a,1,5,3.8),0,18,silver,shade,white,true,true)
  box(0,0,24,5,18,19.2,white,silver,paint('#668963'))
}

function drawHarbor(g){
  const {box,face,P,light,steel,white,silver}=g
  box(0,0,21,13,0,1.4,light,steel,white)
  for(let j=0;j<3;j++)for(let i=0;i<2;i++){
    const X=-7+j*6,Y=-3+i*6,H=10-j*1.85
    for(let u=0;u<9;u++){
      const A=Y-3+u*6/9,B=A+6/9
      face([P(X-3,A,1.4),P(X+3,A,1.4),P(X+5,Y,H),P(X-3,B,1.4)],mix(white,silver,u/10),silver,.4)
    }
  }
}

function drawCantonOrTower(g){
  const {k,shaft,rod,marker,sky,steel,white,light,red,shade,silver}=g
  if(k==='canton'){
    for(let j=0;j<12;j++){
      const a=j*Math.PI/6,b=a+2.35
      rod([5*Math.cos(a),5*Math.sin(a),0],[3*Math.cos(b),3*Math.sin(b),43],j%2?light:white,.35)
    }
    shaft(0,0,2.1,1.4,0,38,sky,steel,white)
    shaft(0,0,2.9,3.2,39,43,red,shade,light)
  }else{
    shaft(0,0,2.3,.78,0,32,white,steel,white)
    shaft(0,0,1.6,4.1,28,30,silver,shade,white)
    shaft(0,0,4.1,3.5,30,33,sky,steel,white)
    shaft(0,0,.86,.42,33,43,white,steel,white)
  }
  rod([0,0,43],[0,0,52],red,.54);marker(52)
}

function drawClock(g){
  const {x,y,s,P,dot,line,box,prism,shade,light,roof,red,white,steel}=g
  box(x,y,5,5,0,21,light,roof,white,false,true)
  box(x,y,5.8,5.8,17,21,roof,red,light)
  for(const [u,v] of [[2.91,0],[0,2.91],[-2.91,0],[0,-2.91]]){
    if(P(u,v)[1]<P(0,0)[1])continue
    const a=P(u,v,19)
    dot(...a,1.51*s,white);line([[a[0],a[1]-s],a,[a[0]+s*.86,a[1]]],shade,.23*s)
  }
  prism(rect(x,y,5.5,5.5),rect(x,y,.55,.55),21,27,steel,shade,light)
}

function drawFin(g){
  const {x,y,prism,sky,steel,white}=g
  prism(rect(x,y,10,10),rect(x,y,1.5,1.5),0,48,sky,steel,white,true,true)
}

function drawSpire(g){
  const {x,y,prism,rod,sky,shade,white,steel}=g
  for(let i=0;i<9;i++)prism(rect(x,y,5,5),rect(x,y,6.5,6.5),i*4.1,(i+1)*4.1,sky,shade,white,true,true)
  rod([0,0,36],[0,0,43],steel,.7)
}

function drawDefault(g){
  const {box,shaft,marker,light,steel,white,silver}=g
  let z=0
  for(const [a,b,h] of [[13,10,5],[10,8,7],[7,6,17],[5,4,5],[3,3,3]]){
    box(0,0,a,b,z,z+h,light,steel,white,false,true);z+=h
  }
  shaft(0,0,.85,.27,z,z+8,silver,steel,white);marker(z+8)
}

// Style key (the `o.mark` string set by geometry.js) -> drawing function.
// A style with no bespoke model (e.g. 'empire') falls through to drawDefault,
// matching the old trailing `else` branch exactly.
const LANDMARKS={
  wheel:drawWheel, dome:drawDome, sail:drawSail, gate:drawGate,
  arch:drawArchOrPier, pier:drawArchOrPier,
  pearl:drawPearl,
  eiffel:drawEiffelOrTokyo, tokyo:drawEiffelOrTokyo,
  pagoda:drawPagodaOrPalace, palace:drawPagodaOrPalace,
  bay:drawBay, harbor:drawHarbor,
  canton:drawCantonOrTower, tower:drawCantonOrTower,
  clock:drawClock, fin:drawFin, spire:drawSpire
}

module.exports=function landmark(d,o){
  const {ctx,s,t,P,line,dot,face,prism,shaft,ball,box}=d
  const k=o.mark,x=o.x,y=o.y
  const paint=c=>t.dark?mix(c,t.shade,.44):t.wet?mix(c,t.light,.29):c
  const white=paint('#fffbef'),silver=paint('#b7c6d1'),steel=paint('#617891'),sky=paint('#85b5ce')
  const shade=paint('#395471'),light=paint('#ead5aa'),red=paint('#d65343'),roof=t.snow?'#f5fbff':paint('#c8975a')
  const rod=(a,b,c,w)=>line([P(...a),P(...b)],c,w*s)
  const marker=(z)=>{const pt=P(x,y,z);dot(...pt,s*.47,t.dark?'#ffad65':'#d65042')}
  const scene={o,k,x,y,s,t,P,line,dot,face,prism,shaft,ball,box,
    paint,white,silver,steel,sky,shade,light,red,roof,rod,marker}
  if(o.skyline)return drawSkyline(scene)
  ;(LANDMARKS[k]||drawDefault)(scene)
}
