// 全页与模型采用同一光照色板；阴雨和雪不仅是粒子，路面、水面与屋顶也会变化。
const families={
  clear:['#7bb9df','#daf1ee','#f0f6ed','#13354a','#ced9c7','#e7e9d8','#77bccc','#459396','#478a74','#8faf64','#ebebd9','#afc3c5','#79969e','#345666','#254552','#fcde8a'],
  cloud:['#93b9d4','#d9e5e7','#eef2ec','#253f56','#c1cfc0','#e2e6df','#86b6bc','#578997','#528773','#92a866','#e7e9dc','#adc0c8','#78929f','#375761','#244352','#f9d689'],
  fog:['#a7bfc9','#dbe3df','#edf0e9','#25485a','#c5d0c7','#dee3dc','#8cb4bd','#799cab','#759684','#a7b899','#eeeee8','#bdcdd0','#91a5b3','#527381','#425c6c','#f9dfae'],
  rain:['#6788a5','#b9d0d6','#dce6e3','#112e45','#88a69d','#a9c2c4','#639aac','#477790','#397769','#6e9b77','#c0d3d7','#91afbe','#58788f','#2d4e63','#203d54','#ffd19d'],
  snow:['#829bb8','#d7e2ef','#edf2f9','#253952','#d9e8ef','#eff5f8','#93bfd7','#6292ad','#769897','#b1c7bd','#f9fcff','#c6d9e5','#91a9bf','#405676','#273d5a','#ffce85'],
  night:['#11243f','#294866','#486581','#f4f6f4','#253e4a','#3a5164','#285777','#163e5c','#29595a','#487166','#7691aa','#374f68','#263c58','#172b48','#10233e','#ffdc96'],
  storm:['#172439','#3b5169','#718797','#f3f8fb','#394e58','#587082','#416884','#284f6a','#376065','#577269','#8da1b2','#4d6883','#30465e','#192f49','#102439','#ffe7b6'],
  sunset:['#ddabac','#ffe0b7','#f8ebdc','#4e3548','#c7b699','#f8d8af','#7facc0','#697ca1','#557967','#96a267','#fff0c7','#d4a189','#987a89','#655061','#463d55','#ffd79a']
}
const keys=['sky','glow','base','ink','ground','road','water','deep','pine','leaf','roof','light','shade','slab','slab2','lamp']
function theme(w) {
  const key=w.sky==='storm'?'storm':!w.day?'night':w.sky==='clear'||w.sky==='partly'?(w.twilight?'sunset':'clear'):w.sky==='overcast'||w.sky==='unknown'?'cloud':w.sky
  const result={kind:key,dark:key==='night'||key==='storm',snow:w.sky==='snow',wet:w.sky==='storm'||w.sky==='rain'}
  keys.forEach((k,i)=>{result[k]=families[key][i]})
  if(result.snow&&result.dark){result.roof='#c6d7e7';result.ground='#8aa5bd';result.road='#758999'}
  return result
}
function mix(a,b,t) {
  const A=parseInt(a.slice(1),16),B=parseInt(b.slice(1),16)
  return '#'+[16,8,0].map(i=>('0'+Math.round(((A>>i)&255)*(1-t)+((B>>i)&255)*t).toString(16)).slice(-2)).join('')
}
function seed(v){let s=3767;const t=String(v);for(let i=0;i<t.length;i++)s=(Math.imul(s,31)+t.charCodeAt(i))>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
module.exports={theme,mix,seed}
