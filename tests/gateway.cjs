const assert=require('node:assert/strict')
const {upstream,create}=require('../gateway/server.cjs')
assert.equal(upstream('/v1/search?name=上海').searchParams.get('name'),'上海')
assert.equal(upstream('/v1/forecast?latitude=30&longitude=119').searchParams.get('timezone'),'auto')
assert.equal(upstream('/v1/forecast?latitude=301&longitude=119'),null)
assert.equal(upstream('/planet/latest/14/16384/8000.pbf'),null)
assert.equal(upstream('/planet/latest/14/0/8000.pbf').hostname,'tiles.openfreemap.org')
assert.equal(upstream('/unrelated'),null)
const server=create(async target=>new Response(JSON.stringify({city:target.searchParams.get('name')})))
server.listen(0,'127.0.0.1',async()=>{
 try{
  const base='http://127.0.0.1:'+server.address().port
  const go=async path=>await fetch(base+path)
  assert.deepEqual(await (await go('/v1/search?name=Shanghai')).json(),{city:'Shanghai'})
  assert.equal((await go('/other')).status,400)
  assert.equal((await go('/health')).status,200)
  console.log('PASS optional gateway: fixed routes and mock HTTP response')
 }finally{server.close()}
})
