// pages/mapNearby/mapNearby.js
const QQMAP_KEY = '把你的腾讯位置服务Key放这里'

// —— utils
const toRad = d => d * Math.PI / 180
function haversine(a, b){
  const R = 6378137
  const dLat = toRad(b.latitude - a.latitude)
  const dLng = toRad(b.longitude - a.longitude)
  const sa = Math.sin(dLat/2), sb = Math.sin(dLng/2)
  return 2 * R * Math.asin(Math.sqrt(sa*sa + Math.cos(toRad(a.latitude))*Math.cos(toRad(b.latitude))*sb*sb))
}
function fmtDistance(m){ return m < 1000 ? `${Math.round(m)} m` : `${(m/1000).toFixed(1)} km` }
function debounce(fn, t=400){ let id; return (...a)=>{ clearTimeout(id); id=setTimeout(()=>fn(...a), t) } }

Page({
  data:{
    keywordInput: '',
    keyword: '',
    center: null,                // {latitude, longitude}
    list: [],
    loading: false,

    radiusIdx: 1,                // 0/1/2 → 1km/3km/5km
    radiusOptions: [1000, 3000, 5000],
    radiusTexts: ['1km','3km','5km'],

    sortMode: 'distance'         // 'distance' | 'rank'
  },

  onLoad({ q }) {
    const kw = q ? decodeURIComponent(q) : '潮玩'
    this.setData({ keywordInput: kw, keyword: kw })
    this.init()
    this.checkSurvey()
  },

  // ========== 交互 ==========
  onInput: debounce(function(e){
    this.setData({ keywordInput: e.detail.value })
  }, 0),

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

  async recenter(){
    const loc = await this.getLocation(true)
    if (loc){ this.setData({ center: loc }); this.search() }
  },

  async chooseCenter(){
    const loc = await new Promise(resolve=>{
      wx.chooseLocation({
        success:r=>resolve({ latitude:r.latitude, longitude:r.longitude }),
        fail:()=>resolve(null)
      })
    })
    if (loc){ this.setData({ center: loc }); this.search() }
  },

  // ========== 逻辑 ==========
  async init(){
    let loc = await this.getLocation()
    if(!loc){
      wx.showToast({ icon:'none', title:'未获得定位，可手动选择位置' })
    }
    this.setData({ center: loc || null })
    this.search()
  },

  async getLocation(force=false){
    try{
      if(force) await wx.authorize({ scope:'scope.userLocation' })
    }catch(_){}
    const get = api => new Promise(res=>{
      wx[api]({ type:'gcj02',
        success:r=>res({ latitude:r.latitude, longitude:r.longitude }),
        fail:()=>res(null)
      })
    })
    return await get('getLocation') || await get('getFuzzyLocation')
  },

  async search(){
    if(!this.data.center){
      // 没中心点：弹选位置
      return this.chooseCenter()
    }
    this.setData({ loading:true })

    const kw1 = (this.data.keyword || '潮玩').trim()
    const radius = this.data.radiusOptions[this.data.radiusIdx]

    // 1) 先搜 kw1（如“Labubu 潮玩”）；无结果则退化搜“潮玩 手办”
    let pois = await this.searchNearby(this.data.center, kw1, radius, this.data.sortMode)
    if((pois||[]).length === 0){
      pois = await this.searchNearby(this.data.center, '潮玩 手办 模型', radius, this.data.sortMode)
    }

    // 2) 计算距离并排序（距离模式本地再保险按距离排，人气模式保持接口顺序）
    const list = (pois||[]).map(p=>{
      const pt = { latitude: p.location.lat, longitude: p.location.lng }
      const d = haversine(this.data.center, pt)
      return { ...p, _distance: d, _distanceText: fmtDistance(d) }
    })
    if(this.data.sortMode === 'distance'){
      list.sort((a,b)=>a._distance - b._distance)
    }

    this.setData({ list, loading:false })
  },

  // QQMap WebService 搜索
  async searchNearby(center, keyword, radius, sortMode){
    const { latitude, longitude } = center
    const url = 'https://apis.map.qq.com/ws/place/v1/search'
    const boundary = `nearby(${latitude},${longitude},${radius})`
    const orderby = sortMode === 'distance' ? '_distance' : ''   // 留空按平台默认“人气”排序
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

  // 打开地图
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
  },
  async checkSurvey(){
    const { result } = await wx.cloud.callFunction({ name:'ipFeedback', data:{ action:'check', ipId:this.data.ipId, since: Date.now()-7*24*3600*1000 }})
    this.setData({ surveyDone: !!result?.has })
  },
  goSurvey(){ wx.navigateTo({ url:`/pages/survey/survey?ipId=${this.data.ipId}` }) },
  goNearby() {
    const q = (this.data.doc?.name || '潮玩').trim()  
    wx.navigateTo({ url:`/pages/survey/survey?ipId=${this.data.id}`})
  }
})
