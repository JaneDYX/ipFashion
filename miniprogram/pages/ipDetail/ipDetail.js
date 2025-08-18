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

  onShow(){ wx.disableAlertBeforeUnload(); },

  async fetchDetail(id) {
    try {
      wx.showLoading({ title: '加载中...' });

      const [docRes, bgRes] = await Promise.all([
        db.collection('ipList').doc(id).get(),
        db.collection('settings').doc('landing_bg').get().catch(()=>({data:{}}))
      ]);

      const doc = docRes?.data || {};
      const settingBg = bgRes?.data?.bgUrl || '';
      const rawBg = settingBg || doc.bgUrl || '';
      const bgUrl = await this._toUsableUrl(rawBg);
      this.setData({ doc, bgUrl });
      if (bgUrl) this._preloadImage(bgUrl);

      if (doc?.name) wx.setNavigationBarTitle({ title: doc.name }); 

      await this._ensureVideo(doc?.videoUrl || '');

    } catch (e) {
      console.error('load ip detail failed:', e);
      wx.showToast({ title: '加载失败', icon: 'error' });
    } finally {
      wx.hideLoading();
    }
  },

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

  async _ensureVideo(urlOrFileId) {
    const url = await this._toUsableUrl(urlOrFileId);
    this.setData({ videoSrc: url });
    const { platform } = wx.getSystemInfoSync();
    if (platform === 'devtools') {
      wx.showToast({ icon:'none', title:'开发者工具可能拦截视频，真机更准' });
    }
    return url; // ★ 别忘了 return
  },

  _preloadImage(src) {
    try { wx.getImageInfo({ src }); } catch (_) {}
  },

  // ====== 返回拦截，展示问答弹窗 ======
  async onBackTap(){
    const has = await this.hasFeedbackIn7Days();
    if (has) return wx.navigateBack();
    this.setData({ showExitPoll:true, step:1, selectedReasons:[], otherText:'' });
  },
  cancelExit(){ this.setData({ showExitPoll:false }); },

  chooseYes(){
    this.submitFeedback({ choose:true, reasons:[], otherText:'', source:'back' })
      .finally(() => {
        const id = this.data.id;
        const logo = encodeURIComponent(this.data.doc.logoUrl || '');
        console.log("ipDetail id is "+ id)
        console.log("ipDetail logo is "+ logo)
        wx.navigateTo({ url: `/pages/survey/survey?ipId=${id}&logoUrl=${logo}` });
      });
  },
  chooseNo(){ this.setData({ step:2 }); },
  toggleReason(e){
    const v = e.currentTarget.dataset.val;
    let arr = this.data.selectedReasons.slice();
    const i = arr.indexOf(v);
  
    // 切换选中状态
    if (i > -1) arr.splice(i, 1);
    else arr.push(v);
  
    // 处理输入框内容：追加或移除该词
    let t = this.data.otherText || '';
  
    if (i > -1) {
      // 从文本中移除该 token（兼容各种逗号/空格）
      const re = new RegExp(`(^|[，,\\s])${v}(?=([，,\\s]|$))`, 'g');
      t = t.replace(re, '$1');              // 删除匹配
      t = t.replace(/[，,\s]+/g, '，')       // 归一化分隔符
           .replace(/^，|，$/g, '');         // 去首尾
    } else {
      // 追加到末尾（去重）
      if (!t) t = v;
      else if (!new RegExp(`(^|[，,\\s])${v}([，,\\s]|$)`).test(t)) t = `${t}，${v}`;
      t = t.replace(/[，,\s]+/g, '，').replace(/^，|，$/g, '');
    }
  
    this.setData({ selectedReasons: arr, otherText: t });
  },
  
  onOtherInput(e){ this.setData({ otherText:e.detail.value }); },

  async submitNo(){
    await this.submitFeedback({
      choose:false,
      reasons:this.data.selectedReasons,
      otherText:(this.data.otherText||'').trim(),
      source:'back'
    });
    wx.showToast({ title:'已提交，感谢反馈', icon:'success' });
    setTimeout(() => {
      this.goIpList();
    }, 200);
  },
  goIpList(){
    const pages = getCurrentPages();
    const prev = pages[pages.length - 2];
  
    // 上一页就是 ipList，则直接返回，动画更顺畅
    if (prev && prev.route === 'pages/ipList/ipList') {
      wx.navigateBack();
    } else {
      // 否则强制回到列表
      // 如果 ipList 配在 tabBar，用 wx.switchTab({ url:'/pages/ipList/ipList' })
      wx.reLaunch({ url: '/pages/ipList/ipList' });
    }
  },

  async hasFeedbackIn7Days(){
    try{
      const seven = Date.now() - 7*24*3600*1000;
      const { result } = await wx.cloud.callFunction({
        name:'ipFeedback', data:{ action:'check', ipId:this.data.id, since: seven }
      });
      return !!result?.has;
    }catch{ return false; }
  },

  submitFeedback(payload){
    return wx.cloud.callFunction({
      name:'ipFeedback',
      data:{ action:'submit', ipId:this.data.id, ...payload }
    });
  },

  goNearby() {
    const q     = (this.data.doc?.name || '潮玩').trim();
    const ipId  = this.data.id;
    const logo  = encodeURIComponent(this.data.doc.logoUrl || '');
  
    wx.navigateTo({
      url: `/pages/mapNearby/mapNearby?q=${encodeURIComponent(q)}&ipId=${ipId}&logoUrl=${logo}`
    });
  }
});
