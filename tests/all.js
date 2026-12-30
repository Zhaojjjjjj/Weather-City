// Aggregated offline checks. Node 20+, no install. Run: node tests/all.js
// 1) syntax check 2) preview freshness 3) unit/regression suites 4) optional real headless Chrome screenshot.
const {spawnSync}=require('node:child_process'),path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const root=path.resolve(__dirname,'..')
const node=process.execPath
function run(script,args){
  const r=spawnSync(node,[script,...(args||[])],{cwd:root,encoding:'utf8'})
  if(r.status!==0){console.error('\nFAIL',path.relative(root,script),'\n'+(r.stdout||'')+(r.stderr||''));process.exit(1)}
  return (r.stdout||'').trim()
}
// 预览是提交产物：必须与当前源码构建结果一致。
function previewFresh(){
  const target=path.join(root,'Weather-City-CN-Preview.html')
  if(!fs.existsSync(target))return 'MISSING'
  const before=fs.readFileSync(target,'utf8')
  run(path.join(root,'scripts/build-preview.js'))
  const after=fs.readFileSync(target,'utf8')
  if(before!==after){console.error('\nFAIL preview drift: Weather-City-CN-Preview.html is stale; rebuild with node scripts/build-preview.js');process.exit(1)}
  return 'PASS preview in sync'
}
console.log(run(path.join(root,'scripts/check-syntax.js'),['--run']))
console.log(previewFresh())
for(const s of ['tests/run.js','tests/cn.cjs','tests/features.cjs','tests/gateway.cjs','tests/preview.cjs','tests/regressions.cjs']){
  const out=run(path.join(root,s))
  console.log(out.split('\n').slice(-1)[0]||out)
}
if(process.argv.includes('--browser')){
  const r=spawnSync(node,[path.join(root,'tests/browser.cjs')],{cwd:root,encoding:'utf8'})
  if(r.status!==0){console.error('\nFAIL browser acceptance\n'+(r.stdout||'')+(r.stderr||''));process.exit(1)}
  console.log((r.stdout||'').trim())
}
console.log('ALL OFFLINE CHECKS PASSED')
