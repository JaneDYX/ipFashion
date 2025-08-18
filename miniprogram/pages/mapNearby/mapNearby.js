// pages/mapNearby/mapNearby.js
const QQMAP_KEY = 'H4YBZ-WBP2T-XUCXB-VJBU2-XEK3S-JKB4L'

// —— utils
const toRad = d => d * Math.PI / 180
function haversine(a, b){
  const R = 6378137
  const dLat = toRad(b.latitude - a.latitude)
  const dLng = toRad(b.longitude - a.longitude)
  const sa = Math.sin(dLat/2), sb = Math.sin(dLng/2)
  return 2 * R * Math.asin(Math.sqrt(sa*sa + Math.cos(toRad(a.latitude))*Math.cos(toRad(b.latitude))*sb*sb))
}
function fmtDistance(m){ return m == null ? '--' : (m < 1000 ? `${Math.round(m)} m` : `${(m/1000).toFixed(1)} km`) }
function debounce(fn, t = 400) {
  let id;
  return function (...args) {
    const ctx = this;                 // 记住触发时的 this（Page 实例）
    clearTimeout(id);
    id = setTimeout(() => fn.apply(ctx, args), t);  // 用 apply 还原 this
  };
}

// —— geocode：城市/地址 转 经纬度（零权限关键）
async function geocode({ address='', city='' }) {
  return new Promise(resolve=>{
    wx.request({
      url: 'https://apis.map.qq.com/ws/geocoder/v1',
      method: 'GET',
      data: { key: QQMAP_KEY, address, region: city },
      success: ({data})=>{
        if (data.status===0 && data.result?.location) {
          const { lat, lng } = data.result.location
          resolve({ latitude: lat, longitude: lng })
        } else resolve(null)
      },
      fail: _=> resolve(null)
    })
  })
}

Page({
  data:{
    // 搜索关键词
    keywordInput: '',
    keyword: '',

    // 城市输入（零权限）
    cityInput: '',
    cityList: [
      '上海','北京','深圳','杭州','广州','成都','武汉','苏州','西安','重庆',
      '南京','厦门','福州','天津','合肥','郑州','长沙','东莞','佛山','青岛',
      '沈阳','大连','宁波'
    ],
    cityIdx: 0,
    center: null,                // {latitude, longitude}：城市中心或用户选点（零权限不使用选点）

    // 列表
    list: [],
    loading: false,

    // 问卷
    ipId: '',
    logoUrl: '',
    surveyDone: false,

    // 过滤
    radiusIdx: 1,                // 0/1/2 → 1km/3km/5km
    radiusOptions: [1000, 3000, 5000],
    radiusTexts: ['1km','3km','5km'],
    sortMode: 'distance'         // 'distance' | 'rank'
  },

  onLoad(options) {
    const kw = options.q ? decodeURIComponent(options.q) : '潮玩'
    const rawId  = (options.ipId || '').trim()
    const ipId   = (!rawId || rawId === 'undefined' || rawId === 'null') ? '' : rawId
    const logoUrl = options.logoUrl ? decodeURIComponent(options.logoUrl) : ''
    const city = options.city ? decodeURIComponent(options.city) : (wx.getStorageSync('cityInput') || '')

    this.setData({ keywordInput: kw, keyword: kw, ipId, logoUrl, cityInput: city })

    // 如果有缓存中心点（上一城市 geocode 结果），直接用
    const cachedCenter = wx.getStorageSync('center')
    if (cachedCenter && cachedCenter.latitude) {
      this.setData({ center: cachedCenter })
    }

    // 首次直接搜（若有城市或有缓存中心）
    if (this.data.center || this.data.cityInput) {
      this.search()
    }
    this.checkSurvey()
  },

  // ========== 问卷 ==========
  async checkSurvey(){
    try{
      if (!this.data.ipId) { this.setData({ surveyDone: false }); return; }
      const { result } = await wx.cloud.callFunction({
        name:'ipFeedback',
        data:{ action:'check', ipId:this.data.ipId, since: Date.now() - 7*24*3600*1000 }
      })
      this.setData({ surveyDone: !!result?.has })
    }catch(e){
      console.warn('checkSurvey failed:', e)
      this.setData({ surveyDone: false })
    }
  },
  goSurvey(){
    const { ipId, logoUrl } = this.data
    const safeId   = (!ipId || ipId === 'undefined' || ipId === 'null') ? '' : ipId
    const safeLogo = (!logoUrl || logoUrl === 'undefined' || logoUrl === 'null') ? '' : logoUrl

    const qs = []
    if (safeId)   qs.push(`ipId=${encodeURIComponent(safeId)}`)
    if (safeLogo) qs.push(`logoUrl=${encodeURIComponent(safeLogo)}`)

    const url = `/pages/survey/survey${qs.length ? '?' + qs.join('&') : ''}`
    wx.navigateTo({ url })
  },

  // ========== 交互 ==========
  onInput: debounce(function(e){ this.setData({ keywordInput: e.detail.value }) }, 0),
  onCityPick(e){
    const idx = Number(e.detail.value);
    const city = this.data.cityList[idx] || '';
    this.setData({ cityIdx: idx, cityInput: city, center: null }); // 置空 center 触发城市 geocode
    wx.setStorageSync('cityInput', city);
    this.search();  // 选中后直接搜索
  },
  onSearchConfirm(){
    this.setData({ keyword: (this.data.keywordInput || '潮玩').trim() })
    this.search()
  },
  clear(){ this.setData({ keywordInput: '' }) },

  onRadiusChange(e){
    this.setData({ radiusIdx: Number(e.detail.value) })
    this.search()
  },
  setSort(e){
    const mode = e.currentTarget.dataset.mode
    if(mode !== this.data.sortMode){
      this.setData({ sortMode: mode })
      this.search()
    }
  },

  // ========== 搜索主流程（零权限） ==========
  async search(){
    const kw1 = (this.data.keyword || '潮玩').trim()
    const radius = this.data.radiusOptions[this.data.radiusIdx]
    const city = (this.data.cityInput || '').trim()

    // 1) 如果没有 center，就尝试把城市 geocode 成“城市中心”
    let center = this.data.center
    if (!center) {
      if (!city) {
        wx.showToast({ icon:'none', title:'请输入城市' })
        this.setData({ list: [] })
        return
      }
      this.setData({ loading:true })
      center = await geocode({ address: city, city })
      if (center) {
        this.setData({ center })
        wx.setStorageSync('center', center)
      } else {
        // geocode 失败也能搜整城（无距离排序）
        console.warn('geocode failed for city:', city)
      }
    } else {
      this.setData({ loading:true })
    }

    // 2) 根据是否有 center 选择 boundary：nearby / region
    let pois = []
    if (center) {
      pois = await this.searchNearby(center, kw1, radius, this.data.sortMode)
      if ((pois||[]).length === 0) {
        pois = await this.searchNearby(center, '潮玩 手办 模型', radius, this.data.sortMode)
      }
    } else {
      // 无 center → 整城检索
      pois = await this.searchNearby(city, kw1, radius, this.data.sortMode)
      if ((pois||[]).length === 0) {
        pois = await this.searchNearby(city, '潮玩 手办 模型', radius, this.data.sortMode)
      }
    }

    // 3) 距离与排序
    let cityCenter = center
    if (!cityCenter && city) {
      cityCenter = await geocode({ address: city, city }) // 尝试用城市中心估距
    }
    const list = (pois||[]).map(p=>{
      let d = null
      if (cityCenter) {
        const pt = { latitude: p.location.lat, longitude: p.location.lng }
        d = haversine(cityCenter, pt)
      }
      return { ...p, _distance: d, _distanceText: fmtDistance(d) }
    })
    if (this.data.sortMode === 'distance' && cityCenter) {
      list.sort((a,b)=>(a._distance||Infinity)-(b._distance||Infinity))
    }

    this.setData({ list, loading:false })
  },

  // QQMap WebService 搜索（支持 nearby / region）
  async searchNearby(centerOrCity, keyword, radius, sortMode){
    const url = 'https://apis.map.qq.com/ws/place/v1/search'
    let boundary = ''
    if (typeof centerOrCity === 'string') {
      // 城市名
      boundary = `region(${centerOrCity},1)`
    } else if (centerOrCity && centerOrCity.latitude) {
      // 坐标点
      const { latitude, longitude } = centerOrCity
      boundary = `nearby(${latitude},${longitude},${radius})`
    } else {
      // 兜底：全国（不推荐，但保证功能不中断）
      boundary = 'region(全国,1)'
    }

    const orderby = (sortMode === 'distance' && boundary.startsWith('nearby(')) ? '_distance' : ''

    return new Promise(resolve=>{
      wx.request({
        url, method:'GET',
        data:{
          key: QQMAP_KEY,
          keyword, boundary,
          page_size: 20, page_index: 1,
          orderby
        },
        success: ({data})=>{
          if(data.status===0) resolve(data.data || [])
          else { console.warn('qqmap', data); resolve([]) }
        },
        fail: err=>{ console.error(err); resolve([]) }
      })
    })
  },

  // 打开地图（不依赖设备定位）
  openMap(e){
    const item = this.data.list[e.currentTarget.dataset.index]
    if(!item) return
    wx.openLocation({
      latitude: item.location.lat,
      longitude: item.location.lng,
      name: item.title,
      address: item.address,
      scale: 16
    })
  },

  // 下拉刷新
  onPullDownRefresh(){
    this.search().finally(()=>wx.stopPullDownRefresh())
  }
})
