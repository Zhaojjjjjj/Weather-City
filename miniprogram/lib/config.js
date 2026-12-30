// 原型为非商业试用。真机需将下列域名分别配置在公众平台的 request 合法域名内。
// 如已使用自己的合法服务，改为同字段、同路径的 HTTPS 服务，切勿把服务端密钥写入前端。
module.exports = {
  geocoding: 'https://geocoding-api.open-meteo.com/v1/search',
  forecast: 'https://api.open-meteo.com/v1/forecast',
  air: 'https://air-quality-api.open-meteo.com/v1/air-quality',
  tiles: 'https://tiles.openfreemap.org/planet/latest',
  // 可选国内天气网关，如 https://你的合法域名/v1/cn-forecast ，仅服务中国取景点。
  // 留空时沿用 Open-Meteo；第三方 key 仅留在服务端。
  // domesticAlerts / domesticAir 留空时按 domesticForecast 同前缀推导 /v1/cn-alerts、/v1/cn-air。
  domesticForecast: '',
  domesticAlerts: '',
  domesticAir: '',
  liveMap: true,
  fresh: 10 * 60 * 1000,
  stale: 2 * 60 * 60 * 1000,
  hourBucket: 60 * 60 * 1000,
  // 仅供构建离线可视演示的脚本覆盖。微信小程序打开时默认查询在线天气。
  startInDemo: false
}
