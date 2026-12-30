// Deterministic weather fixtures for offline suites only. Never imported by app code.
const weather=require('../miniprogram/lib/weather')
const scenes=weather.modes
function points(index){return weather.demo(index).points}
module.exports={scenes,points}
