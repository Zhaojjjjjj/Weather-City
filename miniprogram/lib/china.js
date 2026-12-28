// 手工维护的城市天气参考点（约至 0.01°），不是行政区边界或导航坐标。
// 采用可读格式：名称/分音节拼音/纬度/经度。与精选取景点重名时保留后者的视角。
const rows=`
北京 北京/beiJing/39.91/116.4
上海 上海/shangHai/31.23/121.47
天津 天津/tianJin/39.15/117.19
重庆 重庆/chongQing/29.56/106.55
河北 石家庄/shiJiaZhuang/38.04/114.51 唐山/tangShan/39.63/118.18 秦皇岛/qinHuangDao/39.94/119.6 邯郸/hanDan/36.62/114.49 邢台/xingTai/37.07/114.5 保定/baoDing/38.87/115.47 张家口/zhangJiaKou/40.81/114.88 承德/chengDe/40.97/117.94 沧州/cangZhou/38.3/116.83 廊坊/langFang/39.52/116.7 衡水/hengShui/37.74/115.67 雄安/xiongAn/39.05/115.88 正定/zhengDing/38.15/114.57
山西 太原/taiYuan/37.87/112.55 大同/daTong/40.08/113.3 阳泉/yangQuan/37.86/113.58 长治/changZhi/36.19/113.12 晋城/jinCheng/35.49/112.85 朔州/shuoZhou/39.33/112.43 晋中/jinZhong/37.69/112.75 运城/yunCheng/35.03/111.01 忻州/xinZhou/38.42/112.73 临汾/linFen/36.09/111.52 吕梁/lvLiang/37.52/111.14 平遥/pingYao/37.2/112.18
内蒙古 呼和浩特/huHeHaoTe/40.82/111.67 包头/baoTou/40.66/109.84 乌海/wuHai/39.66/106.82 赤峰/chiFeng/42.27/118.89 通辽/tongLiao/43.62/122.27 鄂尔多斯/eErDuoSi/39.61/109.78 呼伦贝尔/huLunBeiEr/49.21/119.77 巴彦淖尔/baYanNaoEr/40.74/107.39 乌兰察布/wuLanChaBu/40.99/113.13 乌兰浩特/wuLanHaoTe/46.07/122.07 锡林浩特/xiLinHaoTe/43.94/116.09 阿拉善左旗/aLaShanZuoQi/38.84/105.67 满洲里/manZhouLi/49.6/117.46
辽宁 沈阳/shenYang/41.8/123.43 大连/daLian/38.91/121.61 鞍山/anShan/41.11/122.99 抚顺/fuShun/41.88/123.96 本溪/benXi/41.3/123.77 丹东/danDong/40.13/124.39 锦州/jinZhou/41.1/121.13 营口/yingKou/40.67/122.23 阜新/fuXin/42.02/121.67 辽阳/liaoYang/41.27/123.17 盘锦/panJin/41.12/122.07 铁岭/tieLing/42.29/123.84 朝阳/chaoYang/41.57/120.45 葫芦岛/huLuDao/40.71/120.84
吉林 长春/changChun/43.88/125.32 吉林/jiLin/43.84/126.55 四平/siPing/43.17/124.35 辽源/liaoYuan/42.89/125.14 通化/tongHua/41.73/125.94 白山/baiShan/41.94/126.42 松原/songYuan/45.14/124.82 白城/baiCheng/45.62/122.84 延吉/yanJi/42.91/129.5
黑龙江 哈尔滨/haErBin/45.76/126.62 齐齐哈尔/qiQiHaEr/47.35/123.92 鸡西/jiXi/45.3/130.97 鹤岗/heGang/47.33/130.29 双鸭山/shuangYaShan/46.64/131.16 大庆/daQing/46.59/125.1 伊春/yiChun/47.73/128.9 佳木斯/jiaMuSi/46.81/130.32 七台河/qiTaiHe/45.77/131.01 牡丹江/muDanJiang/44.58/129.6 黑河/heiHe/50.24/127.53 绥化/suiHua/46.64/126.99 加格达奇/jiaGeDaQi/50.42/124.11 漠河/moHe/52.97/122.54
江苏 南京/nanJing/32.06/118.8 无锡/wuXi/31.57/120.3 徐州/xuZhou/34.26/117.19 常州/changZhou/31.81/119.97 苏州/suZhou/31.3/120.62 南通/nanTong/32.02/120.86 连云港/lianYunGang/34.6/119.22 淮安/huaiAn/33.61/119.02 盐城/yanCheng/33.35/120.16 扬州/yangZhou/32.39/119.43 镇江/zhenJiang/32.2/119.45 泰州/taiZhou/32.46/119.92 宿迁/suQian/33.96/118.28 昆山/kunShan/31.38/120.98 常熟/changShu/31.65/120.75 江阴/jiangYin/31.91/120.28
浙江 杭州/hangZhou/30.25/120.17 宁波/ningBo/29.87/121.55 温州/wenZhou/28/120.7 嘉兴/jiaXing/30.75/120.75 湖州/huZhou/30.87/120.1 绍兴/shaoXing/30/120.58 金华/jinHua/29.1/119.65 衢州/quZhou/28.94/118.87 舟山/zhouShan/30/122.2 台州/taiZhou/28.66/121.42 丽水/liShui/28.45/119.92 义乌/yiWu/29.31/120.07 乌镇/wuZhen/30.75/120.49
安徽 合肥/heFei/31.86/117.28 芜湖/wuHu/31.33/118.38 蚌埠/bengBu/32.92/117.39 淮南/huaiNan/32.63/117 马鞍山/maAnShan/31.67/118.51 淮北/huaiBei/33.96/116.8 铜陵/tongLing/30.93/117.81 安庆/anQing/30.51/117.05 黄山/huangShan/29.71/118.33 滁州/chuZhou/32.3/118.32 阜阳/fuYang/32.9/115.81 宿州/suZhou/33.64/116.98 六安/luAn/31.75/116.51 亳州/boZhou/33.85/115.78 池州/chiZhou/30.66/117.49 宣城/xuanCheng/30.94/118.76
福建 福州/fuZhou/26.08/119.3 厦门/xiaMen/24.48/118.09 莆田/puTian/25.45/119.01 三明/sanMing/26.26/117.64 泉州/quanZhou/24.91/118.59 漳州/zhangZhou/24.51/117.65 南平/nanPing/27.33/118.12 龙岩/longYan/25.09/117.02 宁德/ningDe/26.66/119.55 武夷山/wuYiShan/27.76/118.04
江西 南昌/nanChang/28.68/115.86 景德镇/jingDeZhen/29.29/117.18 萍乡/pingXiang/27.62/113.85 九江/jiuJiang/29.71/116 新余/xinYu/27.82/114.92 鹰潭/yingTan/28.26/117.07 赣州/ganZhou/25.83/114.94 吉安/jiAn/27.11/114.99 宜春/yiChun/27.81/114.42 抚州/fuZhou/27.95/116.36 上饶/shangRao/28.45/117.97 婺源/wuYuan/29.25/117.86
山东 济南/jiNan/36.66/117.03 青岛/qingDao/36.06/120.32 淄博/ziBo/36.81/118.05 枣庄/zaoZhuang/34.81/117.32 东营/dongYing/37.43/118.67 烟台/yanTai/37.47/121.4 潍坊/weiFang/36.71/119.16 济宁/jiNing/35.41/116.59 泰安/taiAn/36.2/117.09 威海/weiHai/37.51/122.12 日照/riZhao/35.42/119.53 临沂/linYi/35.1/118.35 德州/deZhou/37.45/116.3 聊城/liaoCheng/36.46/115.99 滨州/binZhou/37.38/117.97 菏泽/heZe/35.23/115.48 曲阜/quFu/35.6/116.99
河南 郑州/zhengZhou/34.75/113.65 开封/kaiFeng/34.79/114.31 洛阳/luoYang/34.62/112.45 平顶山/pingDingShan/33.74/113.19 安阳/anYang/36.1/114.39 鹤壁/heBi/35.75/114.3 新乡/xinXiang/35.3/113.88 焦作/jiaoZuo/35.22/113.24 濮阳/puYang/35.76/115.03 许昌/xuChang/34.03/113.85 漯河/luoHe/33.58/114.02 三门峡/sanMenXia/34.77/111.2 南阳/nanYang/32.99/112.53 商丘/shangQiu/34.42/115.65 信阳/xinYang/32.13/114.07 周口/zhouKou/33.63/114.65 驻马店/zhuMaDian/32.98/114.02 济源/jiYuan/35.09/112.59
湖北 武汉/wuHan/30.59/114.3 黄石/huangShi/30.21/115.04 十堰/shiYan/32.65/110.8 宜昌/yiChang/30.7/111.29 襄阳/xiangYang/32.02/112.14 鄂州/eZhou/30.39/114.89 荆门/jingMen/31.04/112.2 孝感/xiaoGan/30.92/113.92 荆州/jingZhou/30.34/112.24 黄冈/huangGang/30.45/114.88 咸宁/xianNing/29.84/114.32 随州/suiZhou/31.69/113.38 恩施/enShi/30.28/109.48 仙桃/xianTao/30.36/113.45 潜江/qianJiang/30.4/112.9 天门/tianMen/30.66/113.17 神农架/shenNongJia/31.74/110.68
湖南 长沙/changSha/28.19/112.98 株洲/zhuZhou/27.83/113.13 湘潭/xiangTan/27.83/112.94 衡阳/hengYang/26.9/112.57 邵阳/shaoYang/27.24/111.47 岳阳/yueYang/29.37/113.09 常德/changDe/29.03/111.7 张家界/zhangJiaJie/29.12/110.48 益阳/yiYang/28.55/112.36 郴州/chenZhou/25.8/113.02 永州/yongZhou/26.42/111.61 怀化/huaiHua/27.55/109.98 娄底/louDi/27.73/112 吉首/jiShou/28.31/109.74 凤凰/fengHuang/27.95/109.6
广东 广州/guangZhou/23.13/113.27 深圳/shenZhen/22.54/114.06 珠海/zhuHai/22.27/113.58 汕头/shanTou/23.35/116.68 佛山/foShan/23.02/113.12 韶关/shaoGuan/24.81/113.6 湛江/zhanJiang/21.27/110.36 肇庆/zhaoQing/23.05/112.47 江门/jiangMen/22.58/113.08 茂名/maoMing/21.66/110.93 惠州/huiZhou/23.11/114.42 梅州/meiZhou/24.29/116.12 汕尾/shanWei/22.78/115.37 河源/heYuan/23.74/114.7 阳江/yangJiang/21.86/111.98 清远/qingYuan/23.68/113.06 东莞/dongGuan/23.02/113.75 中山/zhongShan/22.52/113.39 潮州/chaoZhou/23.66/116.62 揭阳/jieYang/23.55/116.37 云浮/yunFu/22.92/112.04
广西 南宁/nanNing/22.82/108.32 柳州/liuZhou/24.33/109.42 桂林/guiLin/25.27/110.29 梧州/wuZhou/23.48/111.28 北海/beiHai/21.48/109.12 防城港/fangChengGang/21.69/108.35 钦州/qinZhou/21.98/108.65 贵港/guiGang/23.1/109.6 玉林/yuLin/22.63/110.15 百色/baiSe/23.9/106.62 贺州/heZhou/24.4/111.56 河池/heChi/24.69/108.06 来宾/laiBin/23.75/109.22 崇左/chongZuo/22.38/107.36 阳朔/yangShuo/24.78/110.49
海南 海口/haiKou/20.04/110.34 三亚/sanYa/18.25/109.51 三沙/sanSha/16.83/112.34 儋州/danZhou/19.52/109.58 文昌/wenChang/19.54/110.79 琼海/qiongHai/19.26/110.47 万宁/wanNing/18.8/110.39 陵水/lingShui/18.51/110.04
四川 成都/chengDu/30.66/104.07 自贡/ziGong/29.34/104.78 攀枝花/panZhiHua/26.58/101.72 泸州/luZhou/28.89/105.44 德阳/deYang/31.13/104.4 绵阳/mianYang/31.47/104.74 广元/guangYuan/32.44/105.84 遂宁/suiNing/30.51/105.57 内江/neiJiang/29.58/105.06 乐山/leShan/29.56/103.76 南充/nanChong/30.8/106.08 眉山/meiShan/30.05/103.84 宜宾/yiBin/28.77/104.62 广安/guangAn/30.46/106.63 达州/daZhou/31.21/107.47 雅安/yaAn/29.98/103.01 巴中/baZhong/31.86/106.75 资阳/ziYang/30.12/104.65 马尔康/maErKang/31.9/102.22 康定/kangDing/30.05/101.96 西昌/xiChang/27.89/102.27 都江堰/duJiangYan/31/103.62 九寨沟/jiuZhaiGou/33.26/104.24
贵州 贵阳/guiYang/26.58/106.71 六盘水/liuPanShui/26.59/104.83 遵义/zunYi/27.7/106.93 安顺/anShun/26.25/105.95 毕节/biJie/27.3/105.29 铜仁/tongRen/27.72/109.18 兴义/xingYi/25.09/104.9 凯里/kaiLi/26.58/107.98 都匀/duYun/26.26/107.52
云南 昆明/kunMing/25.04/102.71 曲靖/quJing/25.49/103.8 玉溪/yuXi/24.35/102.55 保山/baoShan/25.11/99.16 昭通/zhaoTong/27.34/103.72 丽江/liJiang/26.87/100.23 普洱/puEr/22.79/100.97 临沧/linCang/23.89/100.09 楚雄/chuXiong/25.04/101.55 蒙自/mengZi/23.36/103.38 文山/wenShan/23.37/104.25 景洪/jingHong/22.01/100.8 大理/daLi/25.6/100.27 芒市/mangShi/24.44/98.59 泸水/luShui/25.85/98.86 香格里拉/xiangGeLiLa/27.83/99.71 腾冲/tengChong/25.03/98.49
西藏 拉萨/laSa/29.65/91.13 日喀则/riKaZe/29.27/88.88 昌都/changDu/31.14/97.17 林芝/linZhi/29.65/94.36 山南/shanNan/29.24/91.77 那曲/naQu/31.48/92.06 狮泉河/shiQuanHe/32.5/80.09
陕西 西安/xiAn/34.26/108.94 铜川/tongChuan/34.9/108.95 宝鸡/baoJi/34.36/107.14 咸阳/xianYang/34.33/108.71 渭南/weiNan/34.5/109.5 延安/yanAn/36.6/109.49 汉中/hanZhong/33.07/107.02 榆林/yuLin/38.28/109.74 安康/anKang/32.69/109.02 商洛/shangLuo/33.87/109.94
甘肃 兰州/lanZhou/36.06/103.83 嘉峪关/jiaYuGuan/39.77/98.29 金昌/jinChang/38.52/102.19 白银/baiYin/36.55/104.14 天水/tianShui/34.58/105.72 武威/wuWei/37.93/102.64 张掖/zhangYe/38.93/100.45 平凉/pingLiang/35.54/106.67 酒泉/jiuQuan/39.73/98.49 庆阳/qingYang/35.73/107.64 定西/dingXi/35.58/104.62 陇南/longNan/33.4/104.93 临夏/linXia/35.6/103.21 合作/heZuo/35/102.91 敦煌/dunHuang/40.14/94.66
青海 西宁/xiNing/36.62/101.78 海东/haiDong/36.48/102.41 海晏/haiYan/36.9/100.99 同仁/tongRen/35.52/102.02 共和/gongHe/36.29/100.62 玛沁/maQin/34.48/100.24 玉树/yuShu/33/97 德令哈/deLingHa/37.37/97.36 格尔木/geErMu/36.41/94.9
宁夏 银川/yinChuan/38.47/106.27 石嘴山/shiZuiShan/39.02/106.38 吴忠/wuZhong/37.99/106.2 固原/guYuan/36.01/106.24 中卫/zhongWei/37.51/105.19
新疆 乌鲁木齐/wuLuMuQi/43.82/87.62 克拉玛依/keLaMaYi/45.59/84.89 吐鲁番/tuLuFan/42.95/89.19 哈密/haMi/42.83/93.51 昌吉/changJi/44.01/87.3 博乐/boLe/44.9/82.06 库尔勒/kuErLe/41.73/86.17 阿克苏/aKeSu/41.17/80.26 阿图什/aTuShi/39.72/76.17 喀什/kaShi/39.47/75.99 和田/heTian/37.11/79.92 伊宁/yiNing/43.92/81.32 塔城/taCheng/46.75/82.98 阿勒泰/aLeTai/47.85/88.14 石河子/shiHeZi/44.31/86.04
香港 香港/xiangGang/22.28/114.16
澳门 澳门/aoMen/22.2/113.54
台湾 台北/taiBei/25.04/121.56 台中/taiZhong/24.15/120.68 高雄/gaoXiong/22.63/120.3 台南/taiNan/23/120.2 新竹/xinZhu/24.81/120.97 花莲/huaLian/23.98/121.61 基隆/jiLong/25.13/121.74
`
const extra={
  天津:['wheel','天津之眼',39.153,117.185], 石家庄:['tower','电视塔',38.013,114.535],
  哈尔滨:['dome','索菲亚广场',45.769,126.621], 重庆:['sail','朝天门',29.566,106.588],
  成都:['arch','安顺廊桥',30.646,104.084], 苏州:['gate','金鸡湖 · 东方之门',31.317,120.675],
  青岛:['pier','栈桥',36.061,120.316], 正定:['pagoda','开元寺',38.144,114.57],
  澳门:['tower','澳门塔',22.18,113.537], 长沙:['river','湘江'], 大连:['coast','星海湾',38.878,121.59],
  厦门:['coast','鹭江',24.455,118.076], 杭州:['pagoda','西湖 · 雷峰塔',30.23,120.149]
}
const aliases={哈尔滨:'harbin 冰城',北京:'帝都',上海:'魔都',广州:'羊城',深圳:'鹏城',成都:'蓉城',重庆:'山城',杭州:'杭城',天津:'津门',石家庄:'石门',沈阳:'盛京',南京:'金陵',澳门:'macau macao',乌鲁木齐:'urumqi',呼和浩特:'hohhot',拉萨:'lhasa',喀什:'kashgar',香港:'hongkong',齐齐哈尔:'qiqihar',延吉:'延边 yanbian',吉首:'湘西 xiangxi',景洪:'西双版纳 xishuangbanna',蒙自:'红河 honghe',康定:'甘孜 ganzi',西昌:'凉山 liangshan',伊宁:'伊犁 yili',九寨沟:'九寨 jiuzhai',加格达奇:'大兴安岭 daxinganling',马尔康:'阿坝 aba',香格里拉:'迪庆 diqing',乌兰浩特:'兴安盟 xinganmeng',锡林浩特:'锡林郭勒 xilinguole',库尔勒:'巴音郭楞 巴州',凯里:'黔东南',兴义:'黔西南',都匀:'黔南',德令哈:'海西',狮泉河:'阿里',阿拉善左旗:'阿拉善',吕梁:'luliang'}
function expand(list){
 const byName=new Map(list.map(p=>[p.name,p]))
 for(const line of rows.trim().split('\n')){
  const [province,...cities]=line.split(' ')
  for(const field of cities){
   const [name,py,lat,lon]=field.split('/')
   let p=byName.get(name)
   if(!p){
     const coast=/^(三亚|烟台|威海|舟山|北海|海口|泉州|珠海|汕头|秦皇岛|湛江|香港|大连|厦门|高雄)$/.test(name)
     const river=/^(柳州|桂林|长沙|宜昌|南昌|兰州|无锡|温州|宁波|南宁|济南|扬州|福州|南通|合肥|乐山|洛阳|郑州)$/.test(name)
     p={name,id:'cn-'+name,en:py[0].toUpperCase()+py.slice(1).toLowerCase(),country:'中国',lat:+lat,lon:+lon,style:coast?'coast':river?'river':'grid',spot:'',aliases:''}
     list.push(p)
   }
   p.province=province;p.domestic=true
   p.initials=(py[0]+py.slice(1).replace(/[^A-Z]/g,'')).toLowerCase()
   p.aliases=[p.aliases,py.toLowerCase(),aliases[name]].filter(Boolean).join(' ')
   const a=extra[name]
   if(a){p.style=a[0];p.spot=a[1];if(a.length>2){p.lat=a[2];p.lon=a[3]}}
  }
 }
 return list
}
module.exports=expand
