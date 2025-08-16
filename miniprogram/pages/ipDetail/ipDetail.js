// pages/ipDetail/ipDetail.js
const db = wx.cloud.database();

Page({
  data: { 
    id: '', 
    doc: {}, 
    videoSrc: '', 
    bgUrl: '',
    showExitPoll:false, step:1,
    reasonOptions:['风格不合','价格不合适','门店太少/太远','图文/视频没打动','已有替代IP','其他'],
    selectedReasons:[], otherText:''
  },

  async onLoad({ id }) {
    if (!id) { wx.showToast({ title: '缺少参数', icon: 'error' }); return; }
    this.setData({ id });
    await this.fetchDetail(id);
  },

  async fetchDetail(id) {
    try {
      wx.showLoading({ title: '加载中...' });

      // 并行拉：IP文档 + 背景配置
      const [docRes, bgRes] = await Promise.all([
        db.collection('ipList').doc(id).get(),
        db.collection('settings').doc('landing_bg').get().catch(() => ({ data: {} }))
      ]);

      const doc = docRes?.data || {};
      const settingBg = bgRes?.data?.bgUrl || '';

      // 背景图优先取 settings，其次取文档
      const rawBg = settingBg || doc.bgUrl || '';
      const bgUrl = await this._toUsableUrl(rawBg);
      this.setData({ doc, bgUrl });
      if (bgUrl) this._preloadImage(bgUrl);

      // 标题
      if (doc?.name) wx.setNavigationBarTitle({ title: doc.name });

      // 视频地址
      const videoSrc = await this._ensureVideo(doc?.videoUrl || '');;
      this.setData({ videoSrc });

      // —— 字体相关（先按你的要求注释掉）——
      // const fontUrl = (bgRes?.data?.fontUrl) || '';
      // if (fontUrl) this._loadFontOnce('LabuFont', fontUrl);

    } catch (e) {
      console.error('load ip detail failed:', e);
      wx.showToast({ title: '加载失败', icon: 'error' });
    } finally {
      wx.hideLoading();
    }
  },

  // 统一把 cloud:// 转临时 https；并把 http → https
  async _toUsableUrl(url) {
    if (!url) return '';
    const fixed = url.replace(/^http:/, 'https:');
    if (fixed.startsWith('cloud://')) {
      try {
        const { fileList } = await wx.cloud.getTempFileURL({ fileList: [fixed] });
        return fileList?.[0]?.tempFileURL || '';
      } catch { return ''; }
    }
    return fixed;
  },
  
  // 2) 发现 403/ERR_FAILED 时重刷一次临时链接（签名过期/鉴权失败）
  async _ensureVideo(urlOrFileId) {
    let url = await this._toUsableUrl(urlOrFileId);
    this.setData({ videoSrc: url });
  
    // 开发者工具里提示下（Referer 常被拦）
    const { platform } = wx.getSystemInfoSync();
    if (platform === 'devtools') {
      wx.showToast({ icon:'none', title:'DevTools 可能拦截视频，真机预览更准确' });
    }
  },
  

  _preloadImage(src) {
    try { wx.getImageInfo({ src }); } catch (_) {}
  },

  // —— 字体加载（按需启用，上面已注释调用）——
  // _loadFontOnce(family, srcUrl) {
  //   if (this._fontLoaded) return;
  //   this._fontLoaded = true;
  //   wx.loadFontFace({
  //     family,
  //     source: `url("${String(srcUrl).replace(/^http:/, 'https:')}")`,
  //     global: true,
  //     success: () => this.setData({ __fontReady: Date.now() }),
  //     fail: (e) => { console.warn('loadFontFace fail', e); this._fontLoaded = false; }
  //   });
  // },
  async onBackTap(){
    // 最近 7 天已反馈过就不再弹
    const has = await this.hasFeedbackIn7Days()
    if (has) return wx.navigateBack()
    this.setData({ showExitPoll:true, step:1, selectedReasons:[], otherText:'' })
  },
  cancelExit(){ this.setData({ showExitPoll:false }) },

  chooseYes(){
    // 记录选择，直接跳问卷（或直接返回）
    this.submitFeedback({ choose:true, reasons:[], otherText:'', source:'back' })
      .finally(()=> wx.navigateTo({ url:`/pages/survey/survey?ipId=${this.data.id}` }))
  },
  chooseNo(){ this.setData({ step:2 }) },
  toggleReason(e){
    const v = e.currentTarget.dataset.val
    const arr = this.data.selectedReasons.slice()
    const i = arr.indexOf(v)
    i>-1 ? arr.splice(i,1) : arr.push(v)
    this.setData({ selectedReasons:arr })
  },
  onOtherInput(e){ this.setData({ otherText:e.detail.value }) },

  async submitNo(){
    await this.submitFeedback({
      choose:false,
      reasons:this.data.selectedReasons,
      otherText:(this.data.otherText||'').trim(),
      source:'back'
    })
    wx.showToast({ title:'已提交，感谢反馈', icon:'success' })
    wx.navigateBack()
  },

  // —— 是否 7 天内已有反馈
  async hasFeedbackIn7Days(){
    try{
      const seven = Date.now() - 7*24*3600*1000
      const { result } = await wx.cloud.callFunction({
        name:'ipFeedback', data:{ action:'check', ipId:this.data.id, since: seven }
      })
      return !!result?.has
    }catch{ return false }
  },

  // —— 写入反馈（云函数）
  submitFeedback(payload){
    return wx.cloud.callFunction({
      name:'ipFeedback',
      data:{ action:'submit', ipId:this.data.id, ...payload }
    })
  },

  goNearby() {
    const q = (this.data.doc?.name || '潮玩').trim()  
    wx.navigateTo({ url: `/pages/mapNearby/mapNearby?q=${encodeURIComponent(q)}` })
  }
});
