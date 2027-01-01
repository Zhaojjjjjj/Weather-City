const fs=require('node:fs'),path=require('node:path')
const dir=path.resolve(__dirname,'../miniprogram/icons')
fs.mkdirSync(dir,{recursive:true})
function save(key,shapes,size=48){
  fs.writeFileSync(path.join(dir,key+'.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+size+' '+size+'" width="'+size+'" height="'+size+'">'+shapes+'</svg>')
}
const sun='<g stroke="#f7ad43" stroke-width="2.8" stroke-linecap="round"><path d="M24 5V1 M24 47V43 M5 24H1 M43 24H47 M8 8L11 11 M37 37L40 40 M8 40L11 37 M37 11L40 8"/></g><circle cx="24" cy="24" r="14" fill="#ffbf51"/><circle cx="23" cy="22" r="11.3" fill="#ffcc64"/>'
const moon='<path d="M34 33A18 18 0 0 1 17 5A19 19 0 1 0 43 31Z" fill="#ffdc86"/><path fill="#ffbf59" d="M35 3L37 10 44 12 37 14 35 21 33 14 26 12 33 10Z"/>'
const cloud='<path fill="#7ea2bb" d="M12 36a10 10 0 0 1-2-20 13 13 0 0 1 25-1 10.5 10.5 0 0 1 1 21Z"/><path fill="#cfdfeb" d="M12 33a8 8 0 1 1 .1-16 11.5 11.5 0 0 1 22.5.4A8.1 8.1 0 1 1 36 33Z"/><path fill="#e8f2fb" d="M11 28a5 5 0 0 1 3-9 10 10 0 0 1 19-1c-10 0-14 7-22 10Z"/>'
const wet='<g transform="translate(0 -5)">'+cloud+'</g>'
const inset=(o)=>'<g transform="translate(0 0) scale(.68)">'+o+'</g><g transform="translate(7 10) scale(.85)">'+cloud+'</g>'
const icons={clear:sun,moon,mooncloud:inset(moon),partly:inset(sun),cloud:inset(cloud),overcast:cloud,
 fog:wet+'<path stroke="#789ba9" stroke-width="3.4" stroke-linecap="round" d="M7 36H30 M19 43H41"/>',
 rain:wet+'<path stroke="#4394cb" stroke-linecap="round" stroke-width="4" d="M14 35L11 41 M26 34L21 45 M36 35L33 41"/>',
 snow:wet+'<g fill="#71b8df"><circle cx="12" cy="37" r="3"/><circle cx="23" cy="43" r="3"/><circle cx="35" cy="37" r="3"/></g>',
 storm:wet+'<path fill="#ffb637" d="M24 20H34L26 31H34L15 47 21 34H14Z"/>',
 unknown:'<circle cx="24" cy="24" r="10" fill="none" stroke="#8ba7b7" stroke-width="3"/>',
 sunset:'<path d="M8 31a16 16 0 0 1 32 0Z" fill="#ff9c55"/><path d="M4 34H44M12 40H36" stroke="#8caabc" stroke-width="3.6" stroke-linecap="round"/>'}
for(const key in icons)save(key,icons[key])
;['clear','cloud','rain','snow','fog','storm','sunset','moon'].forEach((name,i)=>save('mode'+i,icons[name]))
const controls={search:'<circle cx="10.2" cy="10.2" r="6.8"/><path d="M15.2 15.2L21 21"/>',pause:'<path d="M8.5 5.5V18.5M15.5 5.5V18.5"/>',play:'<path d="M7 4L20 12L7 20Z"/>',reset:'<path d="M3 10A9 9 0 1 1 4.8 17M3 4V10H9"/><circle cx="12" cy="12" r="1.6"/>',effects:'<path d="M10 4Q11 12 18 12Q11 12 10 20Q9 12 2 12Q9 12 10 4ZM19 2V7M16.5 4.5H21.5M19 17V21M17 19H21"/>'}
// Lucide controls, see docs/lucide-LICENSE.txt.
Object.assign(controls,{
  plus:'<path d="M5 12h14M12 5v14"/>',minus:'<path d="M5 12h14"/>',
  maximize:'<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  minimize:'<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>',
  move:'<path d="M12 2v20M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M5 9l-3 3 3 3M9 5l3-3 3 3"/>'
})
for(const key in controls)save(key,'<g stroke="#18394f" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round">'+controls[key]+'</g>',24)
