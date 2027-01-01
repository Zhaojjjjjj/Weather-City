// No network, no framework. Deterministic frame clock and mocked weather API.
const assert=require('node:assert/strict')
const places=require('../miniprogram/lib/places'), wxweather=require('../miniprogram/lib/weather')
const renderer=require('../miniprogram/lib/renderer')
const cn=require('../gateway/qweather.cjs')
const {model}=require('../miniprogram/lib/geometry'),{stage}=require('../miniprogram/lib/scene')
let tests=0
function pass(s){console.log('PASS',s);tests++}
function ctx(){
 const c={count:0,depth:0}
 const chain=()=>{c.count++}
 for(const k of 'beginPath moveTo lineTo stroke fill closePath fillText drawImage arc fillRect clearRect scale translate rotate transform clip bezierCurveTo'.split(' '))c[k]=chain
 c.save=()=>{c.depth++};c.restore=()=>{assert.ok(c.depth-->0)}
 c.createLinearGradient=c.createRadialGradient=()=>({addColorStop:chain})
 return c
}
assert.equal(places.domestic.length,376)
assert.equal(new Set(places.curated.map(p=>p.id)).size,places.curated.length)
assert.equal(places.provinces.length,34)
for(const p of places.domestic){
 assert.ok(places.valid(p)&&p.lat>15&&p.lat<55&&p.lon>70&&p.lon<140,p.name)
 assert.equal(places.local(p.name)[0].name,p.name)
 assert.ok(places.local(p.initials).some(a=>a.id===p.id))
 assert.ok(places.local(p.en).some(a=>a.id===p.id))
}
pass('376 个国内取景点均可按中文、拼音/英文与首字母查出，ID 唯一、坐标范围有效')
assert.equal(places.local('S J Z')[0].name,'石家庄')
assert.deepEqual(places.local('TAIZHOU').map(p=>p.name),['泰州','台州'])
assert.equal(places.local('湖北省武汉市')[0].name,'武汉')
assert.equal(places.local('lüliang')[0].name,'吕梁')
assert.equal(places.local('巴黎')[0].name,'巴黎')
assert.equal(places.merge('长沙',[{id:0,name:'长沙',country:'中国',latitude:28.18,longitude:112.98}]).length,1)
pass('同音区分、省市连查、国内去重与海外兼容')
let full=0,fast=0
for(const n of ['上海','广州','北京','重庆','苏州','天津','哈尔滨','青岛','成都','石家庄']){
 const city=places.local(n)[0],m=model(city,null)
 const a=ctx(),b=ctx(),w=require('./fixtures.cjs').points(7)[0]
 stage(a,390,300,m,w,.56,1,false);stage(b,390,300,m,w,.56,1,true)
 full+=a.count;fast+=b.count
 assert.ok(b.count<a.count);assert.equal(a.depth+b.depth,0)
}
pass('10 个取景点固定角度夜景：交互层绘制指令 '+fast+'，精细层 '+full+'；减少 '+((1-fast/full)*100).toFixed(1)+'%（不代表 FPS）')
const jobs=new Map(),c=ctx()
let serial=0,time=0
function advance(delta=16.667){
 const callbacks=Array.from(jobs.values())
 jobs.clear();time+=delta
 for(const fn of callbacks)fn(time)
 assert.ok(jobs.size<=1)
}
function make(){const layer=ctx();return {getContext:()=>layer}}
const engine=renderer.create({getContext:()=>c,requestAnimationFrame:f=>{const i=++serial;jobs.set(i,f);return i},cancelAnimationFrame:id=>jobs.delete(id)},390,300,3,make)
engine.update(places.hot[0],require('./fixtures.cjs').points(0)[0],null);engine.start()
for(let i=0;i<60;i++)advance()
assert.equal(engine.stats().modelFrames,1);assert.equal(engine.stats().frames,60)
pass('模拟 60 Hz 的 60 帧静止晴景：城市底图仅绘制 1 次，无并发帧循环')
engine.update(places.hot[0],require('./fixtures.cjs').points(3)[0],null)
assert.equal(engine.stats().fade,520);advance()
assert.ok(engine.stats().fade>0&&engine.stats().fade<520)
for(let i=0;i<33;i++)advance()
assert.equal(engine.stats().fade,0);assert.equal(engine.stats().modelFrames,2)
engine.update(places.hot[3],require('./fixtures.cjs').points(5)[0],null)
assert.equal(engine.stats().fade,360)
pass('天气和城市切换淡入淡出，逐帧计时，单次天气切换仅新增一次底图绘制')
engine.beginGesture()
for(let i=0;i<30;i++){for(let j=0;j<4;j++)engine.rotate(.013);advance()}
engine.endGesture()
for(let j=0;j<80;j++)advance()
assert.ok(engine.stats().angle>2);assert.ok(engine.stats().lowFrames>=30)
engine.magnify(1.2);advance()
engine.reset()
for(let j=0;j<90;j++)advance()
assert.ok(Math.abs(engine.stats().angle-.56)<.001);assert.equal(engine.stats().zoom,1)
pass('120 次拖动合并更新，缩放与惯性复位收敛')
engine.magnify(10)
for(let i=0;i<35;i++)advance()
assert.equal(engine.stats().zoom,4)
engine.pan(37,-28);advance()
assert.equal(engine.stats().panX,37)
assert.equal(engine.stats().panY,-28)
engine.magnify(.001)
for(let i=0;i<35;i++)advance()
assert.equal(engine.stats().zoom,.7);assert.equal(engine.stats().panX,0)
engine.pause(true);engine.magnify(4);advance();advance()
assert.equal(engine.stats().zoom,2.8)
engine.reset();advance();advance()
assert.equal(engine.stats().zoom,1);assert.equal(engine.stats().panY,0)
engine.pause(false);advance()
pass('缩放至 4 倍、平移、缩小回中、暂停下操作与复位')
for(let i=0;i<15;i++)advance(39)
assert.ok(engine.stats().quality<1)
const before=engine.stats().elapsed
engine.pause(true);advance();assert.equal(jobs.size,0)
advance(2000);engine.pause(false);advance();assert.equal(engine.stats().elapsed,before)
engine.stop();advance(360000);engine.start();advance();assert.equal(engine.stats().elapsed,before)
engine.destroy();assert.equal(jobs.size,0)
pass('持续慢帧触发降载，暂停、后台、恢复与销毁不跳时间')
{
 const e2=renderer.create({getContext:()=>ctx(),requestAnimationFrame:f=>{const i=++serial;jobs.set(i,f);return i},cancelAnimationFrame:id=>jobs.delete(id)},390,300,2,make)
 e2.update(places.hot[0],require('./fixtures.cjs').points(0)[0],null);e2.start()
 for(let i=0;i<20;i++)advance()
 assert.equal(e2.stats().idle,false)
 for(let i=0;i<310;i++)advance()
 assert.equal(e2.stats().idle,true,'5 秒无交互进入降帧')
 const idleBase=e2.stats().frames
 for(let i=0;i<60;i++)advance()
 const idleFrames=e2.stats().frames-idleBase
 assert.ok(idleFrames<=32&&idleFrames>=28,'静止约 30fps，实际 '+idleFrames)
 e2.magnify(1.05);advance()
 assert.equal(e2.stats().idle,false,'交互立即恢复满帧')
 e2.destroy();assert.equal(jobs.size,0)
}
pass('静止 5 秒后降为约 30fps，交互立即恢复')
;(async()=>{
 let count=0
 const point={validTime:'2026-03-01T00:15Z',condition:{code:'401',text:'中雪'},temperature:{value:-2},humidity:.8,wind:{direction:{degree:180},speed:{value:2,unit:'m/s'}},metadata:{attributions:['测试来源']}}
 const data=await cn.load(31.117,121.254,async(url,opts)=>{
   count++;assert.ok(url.pathname.endsWith('/31.12/121.25'));assert.equal(opts.headers['X-QW-Api-Key'],'fake')
   if(url.pathname.includes('/current/'))return Response.json(point)
   if(url.pathname.includes('/hourly/'))return Response.json({hours:[{...point,forecastTime:'2026-03-01T11:00Z',condition:{code:'302',text:'雷阵雨'}}]})
   return Response.json({days:[{forecastStartTime:'2026-02-28T16:00Z',temperatureMax:{value:7},temperatureMin:{value:-4},astro:{sunrise:'2026-02-28T22:11Z',sunset:'2026-03-01T10:58Z'}}]})
 },{QWEATHER_HOST:'sample.example.qweatherapi.com',QWEATHER_KEY:'fake'})
 assert.equal(count,3)
 const points=wxweather.decode(data).points
 assert.equal(points[0].sky,'snow');assert.equal(points[0].clock,'08:15')
 assert.equal(points[0].humidity,'80%');assert.equal(points[0].speed,7.2)
 assert.equal(points[0].attributions,'测试来源')
 assert.equal(points[1].day,false);assert.equal(points[1].sky,'storm')
 assert.equal(points[1].label,'雷阵雨');assert.equal(points[1].range,'7° / -4°')
 pass('和风天气模拟：时区、温湿度、风速换算、昼夜、现象、归因')
 await assert.rejects(cn.load(31,121,()=>{throw new Error('should not request')},{QWEATHER_HOST:'bad.invalid',QWEATHER_KEY:'fake'}),/Missing/)
 const degraded=cn.adapt(point,{},{});assert.equal(wxweather.decode(degraded).points.length,1)
 pass('未配置禁止转发，预报缺失保留当前值')
 console.log('Validated '+tests+' CN & motion groups')
})().catch(e=>{console.error(e);process.exitCode=1})
