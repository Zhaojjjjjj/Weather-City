// 真实无头 Chrome 验收（可选）：node tests/browser.cjs
// 独立进程 + 临时 profile + headless，不连接用户日常浏览器，不弹出可见窗口；结束时删除临时目录。
// 需要本机 Chrome/Chromium/Edge 与 Node 22+（内置 WebSocket）。可用 CHROME 环境变量指定可执行文件。
const {spawn}=require('node:child_process')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),zlib=require('node:zlib')
const {pathToFileURL}=require('node:url')
const root=path.resolve(__dirname,'..')
const preview=path.join(root,'Weather-City-CN-Preview.html')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))

function findChrome(){
  const env=process.env.CHROME
  if(env&&fs.existsSync(env))return env
  const list=process.platform==='darwin'?[
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
  ]:process.platform==='win32'?[
    path.join(process.env.PROGRAMFILES||'C:\\Program Files','Google/Chrome/Application/chrome.exe'),
    path.join(process.env['PROGRAMFILES(X86)']||'C:\\Program Files (x86)','Google/Chrome/Application/chrome.exe'),
    path.join(process.env['PROGRAMFILES(X86)']||'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe')
  ]:['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser']
  return list.find(p=>{try{return fs.existsSync(p)}catch{return false}})||''
}

// 解析 PNG：IHDR 尺寸 + 解压采样颜色数/平均亮度，防止“文件存在但白屏/纯色”的假通过。
function pngStats(buf){
  assert.equal(buf.subarray(0,8).toString('hex'),'89504e470d0a1a0a','PNG 签名')
  let pos=8,w=0,h=0,bd=0,ct=0
  const idat=[]
  while(pos<buf.length){
    const len=buf.readUInt32BE(pos),type=buf.toString('ascii',pos+4,pos+8),data=buf.subarray(pos+8,pos+8+len)
    pos+=12+len
    if(type==='IHDR'){w=data.readUInt32BE(0);h=data.readUInt32BE(4);bd=data[8];ct=data[9]}
    else if(type==='IDAT')idat.push(data)
    else if(type==='IEND')break
  }
  assert.equal(bd,8,'PNG 位深');assert.ok(ct===6||ct===2||ct===0,'PNG 颜色类型 '+ct)
  const bpp=ct===6?4:ct===2?3:1,stride=w*bpp
  const raw=zlib.inflateSync(Buffer.concat(idat)),out=Buffer.alloc(stride*h)
  for(let y=0;y<h;y++){
    const ft=raw[y*(stride+1)],line=raw.subarray(y*(stride+1)+1,(y+1)*(stride+1))
    for(let x=0;x<stride;x++){
      const a=x>=bpp?out[y*stride+x-bpp]:0,b=y>0?out[(y-1)*stride+x]:0,c=x>=bpp&&y>0?out[(y-1)*stride+x-bpp]:0
      let v=line[x]
      if(ft===1)v+=a
      else if(ft===2)v+=b
      else if(ft===3)v+=(a+b)>>1
      else if(ft===4){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);v+=pa<=pb&&pa<=pc?a:pb<=pc?b:c}
      out[y*stride+x]=v&255
    }
  }
  const set=new Set();let sum=0,n=0
  const stepX=Math.max(1,Math.floor(w/80)),stepY=Math.max(1,Math.floor(h/120))
  for(let y=0;y<h;y+=stepY)for(let x=0;x<w;x+=stepX){
    const i=y*stride+x*bpp
    set.add(((out[i]>>4)<<8)|((out[i+1]>>4)<<4)|(out[i+2]>>4));sum+=(out[i]+out[i+1]+out[i+2])/3;n++
  }
  return {w,h,unique:set.size,brightness:sum/n,bytes:buf.length}
}

;(async()=>{
  const chrome=findChrome()
  if(!chrome){console.log('SKIP browser acceptance: no local Chrome/Chromium/Edge found');return}
  if(typeof WebSocket!=='function'){console.log('SKIP browser acceptance: needs Node 22+ (global WebSocket)');return}
  assert.ok(fs.existsSync(preview),'Weather-City-CN-Preview.html missing; run node scripts/build-preview.js')
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'weather-city-browser-'))
  const profile=path.join(tmp,'profile')
  let child=null,ws=null,stderr=''
  const cleanup=async()=>{
    try{ws&&ws.close()}catch{}
    if(child&&child.exitCode===null){
      child.kill('SIGTERM')
      for(let i=0;i<30&&child.exitCode===null;i++)await sleep(100)
      if(child.exitCode===null)child.kill('SIGKILL')
    }
    await sleep(150)
    try{fs.rmSync(tmp,{recursive:true,force:true})}catch{}
  }
  try{
    const args=[
      '--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run','--no-default-browser-check',
      '--disable-extensions','--disable-background-networking','--disable-default-apps','--disable-sync',
      '--disable-translate','--disable-component-update','--metrics-recording-only','--mute-audio',
      '--use-mock-keychain','--password-store=basic',
      '--user-data-dir='+profile,'--crash-dumps-dir='+path.join(tmp,'crash'),
      '--remote-debugging-port=0','--window-size=390,844','about:blank'
    ]
    if(process.env.CHROME_NO_SANDBOX==='1')args.unshift('--no-sandbox')
    child=spawn(chrome,args,{stdio:['ignore','ignore','pipe']})
    child.stderr.on('data',d=>{stderr=(stderr+d.toString()).slice(-4000)})
    const portFile=path.join(profile,'DevToolsActivePort')
    const deadline=Date.now()+20000
    while(!fs.existsSync(portFile)){
      if(child.exitCode!==null)throw Error('Chrome 提前退出: '+stderr)
      if(Date.now()>deadline)throw Error('等待 Chrome 调试端口超时: '+stderr)
      await sleep(100)
    }
    await sleep(100)
    const port=fs.readFileSync(portFile,'utf8').split(/\r?\n/)[0].trim()
    const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()
    const target=targets.find(t=>t.type==='page')
    assert.ok(target&&target.webSocketDebuggerUrl,'page target')
    ws=new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((res,rej)=>{
      const timer=setTimeout(()=>rej(Error('WebSocket 连接超时')),8000)
      ws.addEventListener('open',()=>{clearTimeout(timer);res()})
      ws.addEventListener('error',()=>{clearTimeout(timer);rej(Error('WebSocket 连接失败'))})
    })
    let seq=0
    const pending=new Map(),pageErrors=[],externalRequests=[],fulfilled=[]
    const liveWeather={current:{temperature_2m:-2,weather_code:73,time:'2026-01-01T10:15',is_day:1,wind_speed_10m:12,wind_direction_10m:120,relative_humidity_2m:87,apparent_temperature:-4,precipitation:2.4},
      hourly:{time:Array.from({length:12},(_,i)=>'2026-01-01T'+String(11+i).padStart(2,'0')+':00'),
        temperature_2m:Array.from({length:12},(_,i)=>-1+Math.round(Math.sin(i/2))),
        weather_code:Array.from({length:12},(_,i)=>i<3?73:i>7?0:2),
        is_day:Array.from({length:12},(_,i)=>i<7?1:0),
        precipitation_probability:Array.from({length:12},(_,i)=>i<3?80:25),
        apparent_temperature:Array(12).fill(-4),precipitation:Array(12).fill(2.4),
        wind_speed_10m:Array(12).fill(12),wind_direction_10m:Array(12).fill(120),relative_humidity_2m:Array(12).fill(87)},
      daily:{time:['2026-01-01','2026-01-02','2026-01-03','2026-01-04'],weather_code:[73,2,3,1],
        temperature_2m_max:[1,1,1,1],temperature_2m_min:[-7,-7,-7,-7],
        sunrise:['2026-01-01T07:05','2026-01-02T07:06','2026-01-03T07:06','2026-01-04T07:07'],
        sunset:['2026-01-01T17:20','2026-01-02T17:21','2026-01-03T17:22','2026-01-04T17:23'],
        precipitation_probability_max:[80,20,40,0]}}
    const liveAir={current:{us_aqi:46,pm2_5:11,time:'2026-01-01T10:00'},utc_offset_seconds:28800}
    ws.addEventListener('message',ev=>{
      const m=JSON.parse(String(ev.data))
      if(m.id){const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);if(m.error)p.reject(Error(m.error.message));else p.resolve(m.result);return}
      if(m.method==='Fetch.requestPaused'){
        const {requestId,request}=m.params,url=request.url
        if(/https:\/\/api\.open-meteo\.com\/v1\/forecast/.test(url)||/https:\/\/air-quality-api\.open-meteo\.com\//.test(url)){
          const payload=url.includes('air-quality')?liveAir:liveWeather
          fulfilled.push(url)
          send('Fetch.fulfillRequest',{requestId,responseCode:200,
            responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:'*'}],
            body:Buffer.from(JSON.stringify(payload)).toString('base64')}).catch(()=>{})
        }else if(!/https:\/\/tiles\.openfreemap\.org\//.test(url)){
          externalRequests.push(url)
          send('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'}).catch(()=>{})
        }
        return
      }
      if(m.method==='Runtime.exceptionThrown'){
        const d=m.params.exceptionDetails
        pageErrors.push((d.exception&&d.exception.description)||d.text||'exception')
      }else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error'){
        pageErrors.push(m.params.args.map(a=>a.value||a.description||'').join(' '))
      }else if(m.method==='Log.entryAdded'&&m.params.entry.level==='error'){
        pageErrors.push(m.params.entry.text+(m.params.entry.url?' @ '+m.params.entry.url:''))
      }
    })
    const send=(method,params={})=>new Promise((resolve,reject)=>{
      const id=++seq
      const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP 超时: '+method))},15000)
      pending.set(id,{resolve,reject,timer})
      ws.send(JSON.stringify({id,method,params}))
    })
    const evaluate=async expression=>{
      const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
      if(r.exceptionDetails){const d=r.exceptionDetails;throw Error('页面脚本异常: '+((d.exception&&d.exception.description)||d.text))}
      return r.result.value
    }
    await send('Page.enable');await send('Runtime.enable');await send('Log.enable');await send('Network.enable')
    await send('Fetch.enable',{patterns:[{urlPattern:'http://*'},{urlPattern:'https://*'}]})
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true})
    await send('Page.navigate',{url:pathToFileURL(preview).href})
    // 等待页面加载与首屏绘制
    const loadDeadline=Date.now()+15000
    while(await evaluate(`location.protocol==='file:'&&document.readyState==='complete'`)!==true){
      if(Date.now()>loadDeadline)throw Error('页面加载超时')
      await sleep(80)
    }
    await sleep(600)
    const initial=await evaluate(`(()=>{
      const q=s=>document.querySelector(s),c=q('canvas.scene')
      const src=(q('.source')||{}).textContent||''
      return {
        title:document.title,city:(q('.city-text')||{}).textContent||'',
        temp:(q('.temperature')||{}).textContent||'',condition:(q('.condition')||{}).textContent||'',
        source:src,demo:/演示|模拟/.test((document.getElementById("frame")||document.body).textContent),
        hours:document.querySelectorAll('.hours .hour').length,
        days:document.querySelectorAll('.days .day').length,
        readings:document.querySelectorAll('.metrics .reading').length,
        canvas:!!c,w:c?c.width:0,h:c?c.height:0,
        overflow:document.documentElement.scrollWidth-window.innerWidth,
        badImgs:Array.from(document.querySelectorAll('img')).filter(i=>!i.complete||!i.naturalWidth).length,
        badText:/undefined|NaN/.test((document.getElementById("frame")||document.body).textContent)
      }})()`)
    assert.equal(initial.demo,true,'预览默认演示模式')
    assert.equal(initial.badText,false,'首屏无 undefined/NaN')
    assert.equal(initial.city,'上海')
    assert.match(initial.temp,/-?\d+°/,'演示首屏温度 '+initial.temp)
    assert.equal(initial.hours,13,'逐时 13 段')
    assert.equal(initial.days,4,'多日预报 4 天')
    assert.ok(initial.readings>=3,'指标行 '+initial.readings)
    assert.ok(initial.canvas&&initial.w>0&&initial.h>0,'画布已创建')
    assert.ok(initial.overflow<=1,'无横向溢出 '+initial.overflow)
    assert.equal(initial.badImgs,0,'图标全部加载')
    assert.ok(await evaluate(`!!document.querySelector('.flat-control')`),'演示入口可见')
    assert.match(initial.source,/非实况/)
    const clickControl=name=>evaluate(`document.querySelector('[data-tap="${name}"]').click()`)
    await clickControl('zoomIn');await clickControl('zoomIn');await sleep(500)
    assert.equal(await evaluate(`document.querySelector('.zoom-value').textContent`),'2×')
    assert.ok(await evaluate(`Math.abs(page._engine.stats().zoom-2)<.01`))
    await clickControl('toggleExpand');await sleep(220)
    assert.ok(await evaluate(`document.querySelector('canvas').height>${initial.h}&&Math.abs(page._engine.stats().zoom-2)<.01`))
    await clickControl('toggleExpand');await sleep(220)
    await clickControl('resetView');await sleep(500)
    assert.ok(await evaluate(`!document.querySelector('.pan')&&Math.abs(page._engine.stats().zoom-1)<.01`))
    console.log('PASS headless 放大、切换大图保留倍率、复位')

    await evaluate(`document.querySelector('.flat-control').click()`)
    await sleep(150)
    await evaluate(`document.querySelectorAll('.veil .options .option')[3].click()`)
    await sleep(750)
    const snow=await evaluate(`(()=>{const q=s=>document.querySelector(s);return {temp:q('.temperature').textContent,veil:!!q('.veil'),source:q('.source').textContent}})()`)
    assert.equal(snow.temp,'-2°','下雪演示温度 '+snow.temp)
    assert.equal(snow.veil,false,'选择后关闭面板')
    assert.ok(snow.source.includes('天气演示'))
    assert.deepEqual(externalRequests,[],'演示流程零外部请求')

    await evaluate(`Array.from(document.querySelectorAll('.link')).find(el=>el.textContent.includes('返回当前天气')).click()`)
    await sleep(500)
    const liveNow=await evaluate(`(()=>({temp:document.querySelector('.temperature').textContent,cond:document.querySelector('.condition').textContent,hours:document.querySelectorAll('.hours .hour').length,hasDemo:/演示/.test(document.querySelector('.source').textContent)}))()`)
    assert.ok(fulfilled.some(u=>u.includes('/forecast')),'返回当前天气触发接口请求')
    assert.equal(liveNow.temp,'-2°');assert.equal(liveNow.cond,'中雪');assert.equal(liveNow.hours,13)
    assert.equal(liveNow.hasDemo,false,'在线来源不标演示')
    assert.equal(await evaluate(`document.querySelector('.provider').textContent.includes('Open-Meteo')`),true)
    console.log('PASS headless 首屏与模式切换：离线演示上海、下雪 -2°、返回当前天气由接口代答')

    await evaluate(`document.querySelector('.city').click()`)
    await sleep(180)
    const chips=await evaluate(`document.querySelectorAll('.search-layer .tags .chip').length`)
    assert.ok(chips>=3,'热门城市 chips '+chips)
    await evaluate(`(()=>{const i=document.querySelector('.search-layer input');i.value='beijing';i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`)
    await sleep(520)
    const found=await evaluate(`(()=>{const r=document.querySelectorAll('.search-layer .result');return {n:r.length,text:r[0]?r[0].textContent:''}})()`)
    assert.ok(found.n>=1&&found.text.includes('北京'),'精确拼音命中北京：'+found.text)
    assert.equal(fulfilled.filter(u=>u.includes('geocoding')).length,0,'精确拼音未发地名请求')
    assert.deepEqual(externalRequests,[],'搜索无外部直连请求')
    await evaluate(`document.querySelector('.search-layer .result').click()`)
    await sleep(400)
    const beijing=await evaluate(`(()=>{const q=s=>document.querySelector(s);let recent=[];try{recent=JSON.parse(localStorage.getItem('preview/city-weather/recent/v1')||'[]')}catch{}return {city:(q('.city-text')||{}).textContent||'',searching:!!q('.search-layer'),recent:recent.map(x=>x&&x.name),temp:(q('.temperature')||{}).textContent||''}})()`)
    assert.equal(beijing.city,'北京','切换到北京')
    assert.equal(beijing.searching,false,'搜索层关闭')
    assert.ok(beijing.recent.includes('北京'),'最近浏览写入 localStorage：'+beijing.recent.join(','))
    assert.match(beijing.temp,/-?\d+°/,'切换后仍有温度')
    console.log('PASS headless 搜索：beijing 本地精确命中零请求，切换北京并写入最近浏览')

    // 收藏与分享入口（本地收藏星标）
    await evaluate(`document.querySelector('.fav').click()`)
    await sleep(120)
    const fav=await evaluate(`(()=>{const f=document.querySelector('.fav');return {text:f.textContent,on:f.classList.contains('on')}})()`)
    assert.equal(fav.text,'★','收藏星标');assert.equal(fav.on,true)
    const favStore=await evaluate(`(()=>{try{return JSON.parse(localStorage.getItem('preview/city-weather/favorites/v1')||'[]')}catch{return []}})()`)
    assert.ok(Array.isArray(favStore)&&favStore.some(x=>x&&x.name==='北京'),'收藏写入 localStorage')
    await evaluate(`document.querySelector('.city').click()`)
    await sleep(160)
    const favChip=await evaluate(`(()=>{const c=document.querySelector('.search-layer .tags .chip');return c?c.textContent:''})()`)
    assert.ok(favChip.includes('北京'),'收藏首项为北京：'+favChip)
    await evaluate(`document.querySelector('.search-heading .cancel').click()`)
    await sleep(120)

    // 逐时选择与暂停按钮
    await evaluate(`document.querySelectorAll('.hours .hour')[2].click()`)
    await sleep(150)
    const hour=await evaluate(`(()=>{const h=document.querySelectorAll('.hours .hour');const s=document.querySelector('.hours .hour.selected');return {idx:Array.prototype.indexOf.call(h,s),rain:s.querySelector('.h-rain')?.textContent,map:document.querySelector('.map-tag').textContent}})()`)
    assert.equal(hour.idx,2,'逐时选择第 3 项')
    assert.equal(hour.rain,'80%');assert.match(hour.map,/特色地标/)
    const beforePause=await evaluate(`document.querySelector('.actions .icon-button img').getAttribute('src')`)
    await evaluate(`document.querySelector('.actions .icon-button').click()`)
    await sleep(120)
    const afterPause=await evaluate(`document.querySelector('.actions .icon-button img').getAttribute('src')`)
    assert.notEqual(beforePause,afterPause,'暂停按钮切换图标')
    await evaluate(`document.querySelector('.actions .icon-button').click()`)
    await sleep(120)
    console.log('PASS headless 互动：收藏星标与收藏列表、逐时选择、暂停/继续')

    const shot=await send('Page.captureScreenshot',{format:'png',fromSurface:true})
    const png=Buffer.from(shot.data,'base64')
    if(process.env.BROWSER_SHOT)fs.writeFileSync(process.env.BROWSER_SHOT,png)
    const stats=pngStats(png)
    assert.ok(stats.w===780&&stats.h===1688,'截图尺寸 '+stats.w+'x'+stats.h)
    assert.ok(stats.unique>=64,'截图颜色过少 '+stats.unique)
    assert.ok(stats.brightness>8&&stats.brightness<250,'截图亮度异常 '+stats.brightness.toFixed(1))
    console.log('PASS headless 截图：'+stats.w+'x'+stats.h+'，'+stats.bytes+' 字节，'+stats.unique+' 色，平均亮度 '+stats.brightness.toFixed(1))

    const linked=pathToFileURL(preview)
    linked.search='city=p1&time=2026-01-01T12%3A00'
    await send('Page.navigate',{url:linked.href})
    const linkDeadline=Date.now()+10000
    while(!await evaluate(`document.readyState==='complete'&&location.search.includes('time=')&&!!document.querySelector('.hour.selected')`)){
      if(Date.now()>linkDeadline)throw Error('分享预览未加载')
      await sleep(80)
    }
    for(const [width,height] of [[320,700],[1280,900]]){
      await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600})
      await sleep(500)
      const layout=await evaluate(`(()=>{const q=s=>document.querySelector(s);const a=q('.summary').getBoundingClientRect(),b=q('.source').getBoundingClientRect();return {city:q('.city-text').textContent,active:q('.hour.selected .h-time').textContent,overflow:document.documentElement.scrollWidth-innerWidth,summary:a.right<=b.left+1&&a.width>0,canvas:q('canvas').width}})()`)
      assert.equal(layout.city,'北京');assert.equal(layout.active,'12时')
      assert.ok(layout.overflow<=1&&layout.summary&&layout.canvas>0,'分享页面布局 '+width+': '+JSON.stringify(layout))
    }
    console.log('PASS headless 分享：打开北京指定时段，320px 与 1280px 布局无横向溢出')

    assert.deepEqual(externalRequests.filter(u=>!/ERR_BLOCKED/i.test(u)),[],'除被代答/拦截的接口与瓦片外不应有任何外部请求')
    assert.deepEqual(pageErrors.filter(e=>!/ERR_BLOCKED_BY_CLIENT/.test(e)),[],'页面无脚本错误')
    console.log('PASS headless 页面无异常：0 外部请求，0 脚本错误')
  }finally{
    await cleanup()
  }
})().catch(e=>{console.error('FAIL browser acceptance:',e&&e.message||e);process.exitCode=1})
