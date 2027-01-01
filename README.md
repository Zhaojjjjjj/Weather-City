# TinySky · 国内城市与流畅动效版

这是一个可导入微信开发者工具的**原生小程序工程**，不是一个嵌入外站的 web-view。另附独立浏览器预览 `Weather-City-CN-Preview.html`，以及可选的自有域名转接服务。原型阶段，未上传微信、未部署服务器。

## 先看效果（不需要 AppID）

下载到电脑后，用 Chrome、Edge 或 Safari 打开 **Weather-City-CN-Preview.html**。预览默认使用虚构天气，**不代表当天实况**。

1. 点左上角的城市，输入 **heb**，选择“哈尔滨”，点「天气演示 → 下雪」。选择「天津 → 落日」可看天津之眼；「苏州 → 下雨」可看金鸡湖。
2. 横拖旋转街区，使用下方加减键、双指或滚轮缩放（0.7 至 4 倍）。放大后拖动平移，点左上角切换旋转。右上角展开大图，点倍率或回转箭头复位。暂停天气动效时也可以操作视角。
3. 点击下方不同小时，观察天空、窗灯和天气的变化。试试重庆夜景、杭州落日、成都下雨。
4. 点「返回当前天气」请求在线接口。没有网络或被浏览器限制时可继续演示。国内优先，搜索框支持中文、拼音、拼音首字母及省市连写。演示模式只查本地。在线模式精确命中手工地标条目（`featured: true`）、直辖市、拼音、英文、首字母或「省+市」时不发网络请求。非精选普通地级市的中文短名可能与市辖区或异地同名（如「朝阳」「中山」）时，先展示本地结果，同时向地名服务补充查询并去重合并。未精确命中且至少输入两个字符时，也会查询地名服务补充。浏览器预览默认演示模式；加参数 `?previewLive=1` 打开（例如 `Weather-City-CN-Preview.html?previewLive=1`）可从在线天气启动。

HTML 使用相同的 WXML 页面结构、样式、天气逻辑和 Canvas 绘制代码，通过一个轻量适配器运行。它不是微信真机环境。微信工程默认启动在线模式（`startInDemo: false`）。直接双击打开 HTML 时默认进入演示模式，不请求天气接口；加 `?previewLive=1` 才在首屏走在线天气。

点多日预报中的日期可展开降水概率、最高紫外线指数、日出日落和该日已有的逐时时段，选择时段可切换街景。城市选择面板支持管理收藏、单独清空最近浏览；收藏满 12 个时保留所有原记录。在线地图加载失败时，点击街区下方的标签，在数据说明中单独重新加载地图。

## 国内版改动与边界

- **376 个国内天气参考点，34 个省级分组**。包含各地城市及一部分区县、城镇与旅行目的地；不是 376 个独立实景模型，不等于所有区县全覆盖。海外 10 个精选取景点也保留。手工整理的经纬度是城市或景点附近的近似值，只用于天气与模型取景，不作为导航依据。手工地标条目（`featured`）的精确命中离线短路；同音如 suzhou（苏州 / 宿州）、taizhou（泰州 / 台州）用地区区分；支持「湖北省武汉市」「sjz」「石家庄」。
- 新增六类城市造型：天津之眼、哈尔滨索菲亚教堂、重庆朝天门建筑群、苏州东方之门、成都安顺廊桥、青岛栈桥。石家庄加入电视塔造型，海边城市可使用滨水街区。建筑是风格化示意而非测绘成果；网络瓦片可用时叠在简化地图上。
- **天气约 520 ms 渐变，城市约 360 ms 切换**。支持离屏画布时优先使用上一帧快照；背景经 CSS 过渡。拖动打断切换、松手短惯性、复位沿最短角度回转。暂停冻结动画时间，切到后台停止帧循环，不把后台时间补回画面。
- **渲染优化**：每帧合并触控输入，静止视角复用离屏建筑层；拖动阶段减少逐窗绘制、树、阴影与屋顶装饰，稳定后恢复。持续慢帧时减少粒子并限制绘制频率，恢复时逐档调回。无交互 5 秒后静止画面自动降为约 30 帧/秒以省电，任何拖动、缩放、复位或天气切换立即恢复满帧；云层渐变按画布上下文缓存。单个画布最大约 92 万像素，像素比上限 2；不支持离屏绘制时降为轻量画面，可能没有画布淡化。默认目标约 60 帧，降级目标约 30 帧，**均非实测承诺**。
- 这里的「国内优先」是地点数据、检索、场景和接入选项的优化，不代表在内地所有网络均可直连境外地名、天气和地图接口。未配置国内服务时，微信端仍使用上一版 Open-Meteo；如无法连通会提示无实况，演示入口始终可用。

## 微信开发者工具

1. 解压，打开[微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)。选“小程序 → 导入”，选择 **含 project.config.json 的 Weather-City 文件夹**，不是单独的 miniprogram 文件夹。
2. 项目 `project.config.json` 的 AppID 为 `wx5cb19c251351c841`，正式使用前请替换为你自己的小程序 AppID 或测试号。`project.private.config.json` 只保留在本机，已通过 `.gitignore` 排除，不再入库。以工具可用的近期稳定基础库为准，建议 3.x。**不需要安装 npm、构建 npm 或开通云开发。**
3. 点击编译。顶端显示“正在更新”或“暂无实况”不影响模型操作。可先点「天气演示」离线检查交互。不要把演示模式解释成实时接口成功。
4. 在线访问要在微信公众平台对应小程序后台配置 **request 合法域名**，并在工具中刷新项目设置。按平台实际允许配置的域名和 HTTPS 证书要求执行，**无法满足条件时使用下方自有域名接入**。工程保持 `urlCheck: true`，不在项目配置中关闭 URL 校验。

| 用途 | 默认 HTTPS 请求域名 |
|---|---|
| 地名检索 | https://geocoding-api.open-meteo.com |
| 当前、逐时与多日天气 | https://api.open-meteo.com |
| 空气质量（默认） | https://air-quality-api.open-meteo.com |
| 街区矢量瓦片 | https://tiles.openfreemap.org |

5. 选中城市后观察是否出现当地日期、时间及“当前天气”或“最近更新”。点击地图下方的「城市示意 / 地图轮廓」查看数据状态；若底图服务失败、没有建筑或瓦片未正确解压，不能将示意画面作为实际地理数据。面向发行时需再次核验微信服务类目、地区可达性、地图及天气数据使用条件、必要的隐私告知和资质。没有运行工具真机预览前，不要将此工程当成已上线版本。

## 画面与数据是两件事

- **天气**：按城市取景点的 WGS84 经纬度请求 Open-Meteo。current 是格点天气模式计算结果，并非现场相机或专属气象站实时观测。温度摄氏度、风速 km/h、相对湿度 %；当地时区由接口返回。预报取未来最多 12 个整点，并请求 5 天日预报（界面最多展示解码出的 7 天，实际由上游返回长度决定）；刚过午夜、高低温和日出日落按当地日期关联。城市中心的天气不能代表全市每个街道。
- **逐时与多日预报**：逐时卡与选中时段显示降水概率（缺失不显示，0% 与缺失区分）；多日展示日期（今天/明天/星期）、天气图标与中文现象、最高/最低温、降水概率及口径（和风取昼夜最大概率并标注「昼夜最高」，仅白天数据标「白天」）。当前取景点显示当地今日日出与日落时间。演示数据为稳定的虚构数值，字段与真实数据同形。
- **空气质量**：默认使用 Open-Meteo air-quality 的 `us_aqi` 与 `pm2_5`（美国 EPA 0–500 分级，中文等级：优/良/轻度污染/中度污染/重度污染/严重污染）；国内网关模式改用和风 `/airquality/v1/current`，只采纳 `us-epa` 指数，不与 `qaqi`（0–10 标度）混用。空气请求独立降级与缓存：抓取后 1 小时内视为新鲜；源数据时间按整点对齐预留 1 小时时段容差（`config.hourBucket`）。和风空气响应没有源时间字段，网关返回 `fetchedAt` 抓取时刻作为数据时间。手动刷新天气会同时强制重新请求空气。空气失败不影响主天气，也不改变天气缓存时间戳；缓存空气在指标行标「缓存」，选择未来小时时隐藏实时空气指标避免误导。
- **气象预警**：只有配置了国内网关（和风 `/weatheralert/v1/current`）才请求；Open-Meteo 不提供预警。先过滤已过期、已取消和被 update/cancel 替代的预警，再按红、橙、黄、蓝排序取最多 4 条；点击展开描述与防御指引。预警独立于天气缓存，每 60 秒刷新。刷新失败时，如果已有预警是 2 分钟内成功获取的且本地未到期，保留展示并把状态标为「缓存」；超过 2 分钟未成功刷新时清空并标「暂不可用」，即使单条预警的 `expireTime` 尚未到点。本地到期也会即时隐藏。界面区分「无预警」「暂不可用」「未接入」；未知颜色按蓝色兜底，缺少有效期字段时不猜测。
- **收藏与分享**：本地收藏最多 12 个城市（导航栏星标），搜索面板展示“我的收藏”；微信内支持 `onShareAppMessage` / `onShareTimeline`，标题含城市名、数据类别（当前/逐时预报/缓存/演示）、时段与温度现象，链接携带城市（含在线搜索点的坐标）与选中时段。演示分享额外写入 `demo=1` 与 `mode`，只有带 `demo=1` 的链接才进入演示模式，手动在普通链接后加 `mode=0` 不会强开演示。小程序 `onLoad` 参数由微信解码一次，`share.read` 不再二次 `decodeURIComponent`。打开链接后重新取数而非展示快照，失效时段回到当前。收藏与最近浏览只保存在本地存储。
- **动态样式**：WMO 0–3 为晴到阴，45/48 雾，51–67 和 80–82 雨类，71–77 与 85–86 雪类，95/96/99 雷雨类。is_day 决定日夜；落日按日出、日落附近的光照生成。雨雪粒子、风偏、积雪色和灯光都是视觉表达，非积雪深度或逐滴降水测量。未知天气码不默认为晴天。
- **地图轮廓**：从 OpenFreeMap 读取最多 4 张 z14 瓦片，按 OpenMapTiles 图层解析建筑、道路、绿地与水面。默认取景约 1.15 km 宽，埃菲尔铁塔约 850 m，高纬度主动收窄。建筑高度优先使用地图字段，缺失时估算；最多选择 430 个建筑，采用平地、外轮廓、简化遮挡和手工地标，不含完整高程、建筑内环及严格深度缓冲。并非整个城市的精确建模或导航地图。
- **城市示意**：取景区建筑少于 4 个、瓦片错误、不可用、或选择离线演示且没有此前的在线模型时，使用稳定种子的艺术街区。东方明珠、埃菲尔铁塔、广州塔等为程序手绘几何。未制作专属地标的城市不强配其他城市地标。地面、建筑与地标可随拖动旋转，使用 Canvas 2D 将空间坐标投影成微缩透视效果，不是移植整套 Three.js 或 GLB 导出器。
- **数据可靠性**：天气、空气质量、预警与底图各自独立加载与降级，主天气失败不阻断预警。每类数据在「数据说明」面板独立标注状态（更新中/已更新/缓存/暂不可用/未接入/演示）、来源与当地时间。缓存区分获取时间 `time` 与源数据时间 `dataAt`，读取只更新 LRU 顺序不续期。Open-Meteo `current.time` 按整点对齐（如 `14:50` 返回 `14:00`），代表一小时时段的起点，因此新鲜度判断给 `dataAt` 加 1 小时时段容差（`config.hourBucket`，即距 `dataAt` 小于 3 小时），同时距抓取时间 `time` 必须小于 2 小时。成功天气缓存 10 分钟，过期后刷新失败在期限内回退标「上次缓存」，超期即清除；按供应商 ID 隔离，只返回当前天气的响应也可缓存。请求失败按 30 秒 → 60 秒 → 120 秒退避（同城连续失败累计，不因手动刷新重置），`wx.onNetworkStatusChange` 复连立即刷新；同城刷新保留仍有效的选中小时。关闭搜索中止在途地名请求。模拟数据不进入天气缓存。隐藏页面停止动画、定时刷新与退避计时。旧天气缓存键（v1，读取曾错误续期）不再读取，收藏与历史保留。
- **隐私**：不调用设备定位，不需要用户账号。手工地标/直辖市/拼音/首字母/省市连写精确命中不发网络；非精选同名地级市短名与普通模糊搜索词会发送给地名服务做补充；选中城市的公共坐标及瓦片编号分别用于天气、空气与地图。最近 6 个地点、最多 12 个收藏和最多 8 份天气缓存保存在本地。分享链接含城市名与公共坐标（在线搜索点）、时段与演示模式，不含个人信息。浏览器预览与微信不共享存储。清除对应本地站点数据/小程序缓存可清空。

## 自有域名接入（可选）

如果微信无法配置上述域名，使用已获授权且满足平台要求的服务。包内 `gateway/server.cjs` 是单域名接入样例，使用固定上游，不接受任意转发目标。它不是已部署的公共网关，也无法保证你的服务器所在地可以访问上游。

- Node.js 20+，在项目根目录执行 `node gateway/server.cjs`。默认仅监听 127.0.0.1:8088。健康检查：`curl http://127.0.0.1:8088/health`。支持 `PORT` 与 `GATEWAY_LOG=silent`（关闭结构化日志）。
- 固定路由：`/v1/search`、`/v1/forecast`、`/v1/air`、`/planet/latest/14/{x}/{y}.pbf`；国内和风路由：`/v1/cn-forecast`、`/v1/cn-air`、`/v1/cn-alerts`。其他路径或越界参数返回 400；未配置和风环境变量时国内路由返回 503。
- 内置基础防护：瓦片 LRU 缓存（默认 96 块）与国内响应短缓存（默认 192 条，按两位小数坐标约 1 km 合并，预警 60 秒、天气与空气 5 分钟）在限流与并发计数之前查询。缓存命中返回 `X-Cache: hit` 和缓存秒数 `X-Cache-Age`，不占用上游配额。同一国内坐标并发未命中合并为一次上游请求（single-flight）。限流只作用于回源请求：每 IP 60 次/分钟、全局 120 次/分钟（429 附 `Retry-After`），并发回源上限 8。上游 400、404、429 状态码透传（429 透传上游 `Retry-After` 或补默认 60 秒），其余上游错误与解析失败返回 502；响应体上限 3 MB。结构化 JSON 日志（路由、状态码、耗时，不含查询词、坐标与 IP）。这些只是基础样例，公开服务前仍需正式鉴权、HTTPS 入口、监控与日志脱敏，见 `docs/release-checklist.md`。
- 用自己的 HTTPS 服务把上述路径反向代理到该本地端口。微信后台配置自己的 request 合法域名，然后在 `miniprogram/lib/config.js` 修改以下四项；不要修改服务端上游地址为自身。只需和风预警时可单独设置 `domesticAlerts`，不必切换主天气源。

```js
geocoding: 'https://你的有效域名/v1/search',
forecast:  'https://你的有效域名/v1/forecast',
air:       'https://你的有效域名/v1/air',
tiles:     'https://你的有效域名/planet/latest',
```

- 若改用付费天气接口，密钥只存服务器；不要写入小程序或浏览器文件。个人非商业测试与公开商用是不同授权范围。若仅需要天气，可设 `liveMap:false`，此时明确只显示示意街区。

## 国内天气接入：可选和风天气 v1 网关

没有购买、部署、使用任何真实密钥。默认路由可继续使用；国内天气接口为另一个独立选项。需要合法的服务授权、API Host、后端服务以及微信可用的 HTTPS 域名。

1. 在服务器运行环境中单独设置 `QWEATHER_HOST`（控制台分配的主机名，必须匹配 `*.qweatherapi.com`，不含协议和斜杠）和 `QWEATHER_KEY`（服务端 API KEY）。**不在前端、仓库、预览或聊天里填密钥**。若你的项目仅允许 JWT，请在服务端使用供应商推荐的 JWT 配置后再上线。
2. 使用前文网关部署流程，将 `/v1/cn-forecast` 路径通过自有认证、限流的 HTTPS 入口转到本地服务。将小程序 `miniprogram/lib/config.js` 的 `domesticForecast` 设为 `https://你的合法域名/v1/cn-forecast`，不改其他字段即可单独接入国内取景点。`domesticAir` 与 `domesticAlerts` 留空时会按 `domesticForecast` 同前缀自动推导为 `/v1/cn-air`、`/v1/cn-alerts`，也可单独指定。若只依赖本地示意城市，可另设 `liveMap: false`。自有域名也需要在微信后台配置。
3. 国内模式一次更新最多并行调用 [实时天气](https://dev.qweather.com/docs/api/weather/weather-current/)、[小时预报](https://dev.qweather.com/docs/api/weather/weather-hourly-forecast/) 和 [每日预报](https://dev.qweather.com/docs/api/weather/weather-daily-forecast/)（3 次），另加 [空气质量实时](https://dev.qweather.com/docs/api/air-quality/air-current/) 与 [天气预警](https://dev.qweather.com/docs/api/warning/weather-alert/)（各 1 次），共最多 **5 次上游请求**，网关短缓存会合并重复坐标的请求。按 UTC+8 转换并保留现象中文原文。风速按响应 `unit` 换算到 km/h（`m/s` 乘 3.6、`km/h` 乘 1、`kn` 或 `kt` 乘 1.852、`mph` 乘 1.609344，缺省单位按 `m/s`，未知单位返回 `null` 不猜测）。和风 `humidity` 契约是 0 到 1 小数，越界值返回 `null`，不会显示成 `8000%`。雨夹雪用雪效、霾沙尘用低能见度示意。日出日落（`astro`）不可用时按经纬度与日期估算太阳赤纬、均时差与日照时长判断昼夜，不再写死 06:00 到 18:00。预报失败仍使用有效的当前天气；空气只采纳 `us-epa` 指数，预警按红/橙/黄/蓝归一。任一附属请求失败独立降级，不会偷偷更换供应商；更换供应商后不复用另一来源的缓存。第三方接口可能调整，请按实际账号文档验证。
4. 参考 [身份认证](https://dev.qweather.com/docs/configuration/authentication/)、[Host](https://dev.qweather.com/docs/configuration/api-host/)、[天气现象](https://dev.qweather.com/docs/api/weather/weather-conditions/)、[注明来源](https://dev.qweather.com/docs/terms/attribution/)；底部显示和风天气来源文本，空气质量与预警接口的 `attributions` 在「数据说明」面板展示。正式部署前核实授权、归因展示、缓存许可、公开发布和地图服务条件。切勿将这个没有鉴权的本地样例直接暴露至公网。

## 项目结构与验证

| 路径 | 说明 |
|---|---|
| miniprogram/pages/home/ | 微信原生 WXML、WXSS 和页面状态管理（重试状态机、收藏、分享、多日/空气/预警展示） |
| miniprogram/lib/config.js、store.js、search.js | 接口配置、最近/收藏/天气缓存（获取时间与源时间分离）与搜索状态机 |
| miniprogram/lib/availability.js、share.js | 各数据类目的状态/来源/时效模型，分享链接编解码与入口还原 |
| miniprogram/lib/china.js、places.js、network.js、weather.js | 城市检索与校验、网络生命周期；`decode` 与 `demo` 统一返回 `{points, daily, providerId, attributions, dataAt, demo}` |
| miniprogram/lib/tiles.js、geometry.js | MVT 解码、裁切与示意场景 |
| miniprogram/lib/scene.js、landmark.js、renderer.js、tone.js | 三维投影、地标、粒子、日夜材质与静止降帧 |
| scripts/ | 生成图标、构建浏览器预览、语法检查、可选在线契约检查（check-live.cjs）；不在微信包内 |
| gateway/、tests/ | 可选服务（含缓存与限流）、离线回归、聚合检查与无头浏览器验收 |

在项目根目录执行（Node.js 20+，无安装步骤）：

```sh
node tests/all.js            # 语法检查 + 预览同步断言 + 全部离线套件
node tests/all.js --browser  # 追加真实无头 Chrome 验收（需 Node 22+、本机 Chrome/Chromium/Edge）
node tests/features.cjs      # 单跑搜索/store/多日/空气/预警/重试/收藏分享/国内网关回归
node tests/regressions.cjs   # 单跑审计回归（整点时效/预警失败保留/空气/和风单位/分享/搜索消歧/网关缓存限流）
node tests/gateway.cjs       # 单跑网关测试
node tests/preview.cjs       # 单跑预览 DOM 模拟（默认演示离线、切雪天、?previewLive=1 在线首屏）
node scripts/check-live.cjs https://你的网关 --cn --map  # 可选：真实接口契约抽查（需已授权部署）
```

`tests/browser.cjs` 会启动独立进程的无头 Chrome，使用系统临时目录中的全新 profile，不读取或操作用户日常浏览器，不弹可见窗口，结束后删除临时目录；通过 Chrome DevTools Protocol 的 `Fetch` 域拦截全部 http(s)：演示离线流程零请求；「返回当前天气」与分享在线时段由本地构造的响应代答；地图瓦片请求被阻断以验证示意街区降级路径；其余非预期外部请求一律失败并记为测试失败。测试只读取 `#frame` 的可见文本检查 `undefined`/`NaN` 与「演示」字样。可用 `CHROME=/path/to/chrome` 指定浏览器路径，CI 无沙箱环境下设 `CHROME_NO_SANDBOX=1`。

已做：语法检查、13 组离线逻辑与绘制检查、11 组国内检索/帧调度/模拟和风天气测试、11 组功能回归（搜索状态机、store 时间语义与缓存隔离、多日/空气/预警解析与排序过滤、页面实际退避 30/60/120s 与复连刷新、空气时效、预警独立于天气成败、分享入口还原、国内网关派生端点与逐时上限）、模拟 HTTP 网关回归（固定路由、坐标校验统一、瓦片 LRU、短缓存、限流 Retry-After、错误码）、预览 DOM 模拟（含可见文本无 undefined/NaN 门禁），以及真实无头 Chrome 验收（390×844@2x 演示首屏/下雪/搜索/收藏/逐时降水概率/暂停，780×1688 截图校验，分享深链在 320px 与 1280px 无横向溢出，0 外部请求、0 脚本错误）。另有 7 组审计回归（`tests/regressions.cjs`）覆盖 Open-Meteo 整点源时间容差、预警刷新失败保留与超时失效、空气整点容差与和风 `fetchedAt`、和风湿度与风速单位及纬度昼夜估算、分享单次解码与 `demo=1` 防注入、短重名搜索在线补充、网关缓存命中绕过限流与并发合并及上游状态码透传。`tests/all.js` 用 `scripts/build-preview.js` 重建预览并逐字节比对。GitHub Actions（`.github/workflows/checks.yml`）在 Node 22 下跑 `node tests/all.js --browser`（含无头 Chrome 验收，`CHROME_NO_SANDBOX=1`）。合成数据验证不能替代真实微信 API 或在线瓦片验收；国内网关只用模拟上游验证，**未使用真实和风密钥联调**；未在微信开发者工具或 iOS / Android 真机上运行。上线门槛见 `docs/release-checklist.md`。

### 动效验证口径

`node tests/cn.cjs` 用模拟 60 Hz 时钟检查静止晴景的画布复用、缩放平移与复位，以及无交互 5 秒后的静止降帧。脚本列出同样大小、角度和夜间色板下 10 个取景点的精细层和交互层绘制指令数，不能用作真机 FPS 或耗电结论。

真机验收建议：任选中端安卓与 iPhone 各一台，分别在晴、雪、雷雨下连续拖动 10 秒，切换演示天气和城市各 10 次，进后台 30 秒再返回。微信开发者工具调试时可在当前页面读取 `getCurrentPages().slice(-1)[0]._engine.stats()`，观察 frame 计数、quality、cap、modelFrames、lowFrames、idle 和 scheduled。比较两次 frames 差与实际时间，不要拿显示器刷新率作为实测 FPS。检查是否有白屏、长帧、松手后细节未恢复、旧天气覆盖新城等问题；性能和内存最终以真机工具为准。

### 首次联调建议

- 天津与重庆反复切换；核对地点、当地时间、高低温及模型归属一致。再搜一个非内置地点（如 Dublin），核对国家、经纬度与模型状态。
- 开发者工具 Network 中核对 /v1/forecast 的 current、is_day 和 weather_code，与页面一致。地图如返回 gzip 原始字节，检查 HTTP 解压及响应头；若有内容缺失，保持示意标记。移动端检查反复旋转、双指缩放、前后台恢复，观察内存、帧率与文字裁切。
- 开飞行模式后，空缓存不能显示假温度；缓存必须标来源。切回在线后点击刷新。点晴、雨、雪和夜晚演示，不应污染当前天气缓存。
- 修改原生代码后运行 `node scripts/build-preview.js` 重新生成预览（或直接 `node tests/all.js` 同时校验同步）。不要直接改生成文件。若改动了原生标签语法，也同步更新编译器支持的 WXML 子集。

## 来源与条款

- 设计参考：[Dani Marín · city-3d](https://github.com/danimarindev/city-3d)。参考其小范围切片、立体底座与地标展示思路，未复制 Web 端代码、字体、数据库或网格资源。
- 天气：[Open-Meteo Weather](https://open-meteo.com/en/docs) · [空气质量](https://open-meteo.com/en/docs/air-quality-api) · [城市搜索，地点源自 GeoNames](https://open-meteo.com/en/docs/geocoding-api) · [服务条款](https://open-meteo.com/en/terms)。数据采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，页面将数值取整、天气码转为中文、生成风格化场景。免费 API 仅限非商业用途且有访问配额，商业使用先确认许可和方案。
- 国内天气（可选）：[和风天气开发服务](https://dev.qweather.com/)（实时/逐时/每日预报、空气质量实时、天气预警）。仅由服务端网关用操作者自己的密钥调用，页面显示其要求的数据来源标注。
- 地图：[OpenFreeMap](https://openfreemap.org/) · [© OpenMapTiles](https://openmaptiles.org/) · [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，数据依 [ODbL](https://opendatacommons.org/licenses/odbl/1-0/)；[OpenFreeMap 条款](https://openfreemap.org/tos/)，[矢量瓦片规范](https://github.com/mapbox/vector-tile-spec/tree/master/2.1)。
- 微信平台：[网络配置](https://developers.weixin.qq.com/miniprogram/dev/framework/ability/network.html) · [Canvas](https://developers.weixin.qq.com/miniprogram/dev/component/canvas.html) · [微信官方 API 类型定义](https://github.com/wechat-miniprogram/api-typings)。具体配置以实际开发工具和小程序后台为准。
