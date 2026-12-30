// 每个本地条目是一个可辨识的城市取景点，并非行政区几何中心。
// 热门城市用中文、拼音、当地名称离线检索；其它城市通过 Geocoding 查询。
const curated = [
 ['上海','Shanghai','中国',31.2397,121.4971,'pearl','陆家嘴','shanghai 上海市'],
 ['北京','Beijing','中国',39.9163,116.3972,'palace','故宫','beijing 北京市'],
 ['杭州','Hangzhou','中国',30.2305,120.1486,'pagoda','西湖 · 雷峰塔','hangzhou 杭州市'],
 ['深圳','Shenzhen','中国',22.536,114.0502,'fin','福田','shenzhen 深圳市'],
 ['广州','Guangzhou','中国',23.1065,113.3246,'canton','广州塔','guangzhou 广州市'],
 ['成都','Chengdu','中国',30.6439,104.0884,'river','九眼桥','chengdu 成都市'],
 ['重庆','Chongqing','中国',29.5639,106.5772,'river','渝中','chongqing 重庆市'],
 ['西安','Xi’an','中国',34.2184,108.964,'pagoda','大雁塔','xian 西安市'],
 ['武汉','Wuhan','中国',30.5443,114.3026,'pagoda','黄鹤楼','wuhan 武汉市'],
 ['南京','Nanjing','中国',32.0216,118.7884,'palace','秦淮河','nanjing 南京市'],
 ['石家庄','Shijiazhuang','中国',38.0428,114.5149,'grid','市中心','shijiazhuang 石家庄市'],
 ['哈尔滨','Harbin','中国',45.7685,126.6213,'grid','索菲亚广场','haerbin harbin 哈尔滨市'],
 ['香港','Hong Kong','中国',22.282,114.1582,'fin','中环','hongkong 香港特别行政区'],
 ['东京','Tokyo','日本',35.6586,139.7454,'tokyo','东京塔','tokyo 东京 東京都 東京'],
 ['巴黎','Paris','法国',48.8583,2.2945,'eiffel','埃菲尔铁塔','paris 巴黎市'],
 ['伦敦','London','英国',51.5007,-0.1246,'clock','威斯敏斯特','london'],
 ['纽约','New York','美国',40.7484,-73.9857,'empire','曼哈顿','new york nyc 纽约市'],
 ['新加坡','Singapore','新加坡',1.2836,103.8607,'bay','滨海湾','singapore'],
 ['首尔','Seoul','韩国',37.5512,126.9882,'tower','南山','seoul 서울'],
 ['大阪','Osaka','日本',34.6873,135.5262,'palace','大阪城','osaka 大阪市'],
 ['悉尼','Sydney','澳大利亚',-33.857,151.2153,'harbor','环形码头','sydney'],
 ['多伦多','Toronto','加拿大',43.6426,-79.3871,'tower','加拿大国家电视塔','toronto'],
 ['台北','Taipei','中国台湾',25.0339,121.5645,'spire','信义区','taipei 臺北'],
 ['札幌','Sapporo','日本',43.0619,141.3545,'tokyo','大通公园','sapporo 札幌市']
].map((a,i)=>({id:'p'+i,name:a[0],en:a[1],country:a[2],lat:a[3],lon:a[4],style:a[5],spot:a[6],aliases:a[7],featured:true}))

require('./china')(curated)
const byId=new Map(curated.map(x=>[x.id,x]))
const domestic=curated.filter(p=>p.domestic)
const hot=['上海','北京','重庆','成都','天津','苏州','杭州','哈尔滨','广州','深圳','青岛','石家庄'].map(n=>domestic.find(p=>p.name===n))
const provinces=Array.from(new Set(domestic.map(p=>p.province))).map(name=>({id:name,name}))
const normalize=s=>String(s||'').trim().toLowerCase().replace(/[\s’'·-]+/g,'').replace(/ü/g,'v').replace(/臺/g,'台')
const indexed=curated.map(p=>({p,keys:[p.name,p.en,...p.aliases.split(' ')].filter(Boolean).map(normalize),spot:normalize(p.spot)}))
function local(q) {
 const raw=normalize(q)
 if(!raw)return hot.slice(0,8)
 const provinceOnly=/省$|自治区$|特别行政区$/.test(raw)
 const query=raw.replace(/(壮族|回族|维吾尔)?自治区|特别行政区|省/g,'').replace(/市$/,'')
 if(!query)return []
 const list=[]
 for(let i=0;i<indexed.length;i++){
  const {p,keys,spot}=indexed[i]
  let score=99
  if(p.province===query && provinceOnly)score=0
  else if(!provinceOnly && (keys.includes(query)||p.province&&p.province+p.name===query))score=1
  else if(!provinceOnly && p.initials===query)score=2
  else if(!provinceOnly && (p.name.startsWith(query)||keys.some(k=>k.startsWith(query))))score=3
  else if(p.province===query)score=4
  else if(!provinceOnly && (spot.includes(query)||p.name.includes(query)))score=5
  else if(!provinceOnly && query.length>1 && keys.some(k=>k.includes(query)))score=6
  if(score<99)list.push({p,score:score+(p.domestic?0:10),i})
 }
 return list.sort((a,b)=>a.score-b.score||a.i-b.i).map(e=>e.p)
}
function valid(p) {
 return !!p && typeof p.name==='string' && p.name.length>0 && typeof p.id==='string' &&
 Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat)<=90 && Math.abs(p.lon)<=180
}
function merge(query,results) {
 const list=local(query).slice(0,40)
 for(const r of (Array.isArray(results)?results:[])){
  if(!r||r.id==null||!r.name||r.feature_code&&!/^PPL|^PCL/.test(r.feature_code))continue
  const region=r.admin1&&r.admin1!==r.name?r.admin1:''
  const p={id:'geo'+r.id,name:r.name,country:r.country||r.country_code||'',countryCode:r.country_code||'',lat:r.latitude,lon:r.longitude,
    spot:region,en:'',style:'local',domestic:['CN','HK','MO','TW'].includes(r.country_code)||r.country==='中国'}
  if(!valid(p))continue
  if(list.some(a=>a.id===p.id||Math.abs(a.lat-p.lat)<.16&&Math.abs(a.lon-p.lon)<.16&&[a.name,a.en].some(t=>normalize(t)===normalize(p.name).replace(/市$/,''))))continue
  list.push(p)
 }
 return list.filter(p=>p.domestic).concat(list.filter(p=>!p.domestic)).slice(0,48)
}
module.exports={curated,local,merge,valid,normalize,domestic,hot,provinces,restore:p=>byId.get(p.id)||p}
