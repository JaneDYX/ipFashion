const db = wx.cloud.database();

Page({
  data: {
    ipId: '',
    logo: '',

    dims: [
      { key: 'design',  label: '产品设计' },
      { key: 'social',  label: '社交影响' },
      { key: 'labor',   label: '情绪劳动' },
      { key: 'emotion', label: '情感价值' },
      { key: 'brand',   label: '品牌形象' },
      { key: 'budget',  label: '价格预算' }
    ],
    levelSizes: [44, 36, 30, 24, 30, 36, 44],
    classes: ['pos','pos','pos','neu','neg','neg','neg'],
    selected: {},

    submitting: false
  },

  async onLoad(options) {
    const ipId = options.ipId || '';
    const rawLogo = options.logo || options.logoUrl || ''; // 支持两种字段名
    this.setData({ ipId });

    // 1) 优先用传过来的 logo（cloud:// 或 https 都可）
    let url = await this._toUsableUrl(decodeURIComponent(rawLogo || ''));

    // 2) 没传 logo 或解析失败时，再用 ipId 去库里取
    if (!url && ipId) {
      try {
        const { data } = await db.collection('ipList').doc(ipId).get();
        const raw =
          data?.logoUrl || data?.imgUrl || data?.bgUrl || ''; // 多级兜底
        url = await this._toUsableUrl(raw);
      } catch (e) {
        console.warn('fetch logo by ipId failed:', e);
      }
    }

    // 3) 设置到页面
    if (url) this.setData({ logo: url });
  },

  async _toUsableUrl(u) {
    if (!u) return '';
    const s = String(u).replace(/^http:/, 'https:');
    if (s.startsWith('cloud://')) {
      try {
        const { fileList } = await wx.cloud.getTempFileURL({ fileList: [s] });
        return fileList?.[0]?.tempFileURL || '';
      } catch {
        return '';
      }
    }
    return s; // 已是 https 或本地路径
  },

  choose(e) {
    const { key, lidx } = e.currentTarget.dataset;
    const idx = Number(lidx);
    const next = Object.assign({}, this.data.selected);
    next[key] = idx;
    this.setData({ selected: next });
  },

  async submit() {
    // 检查是否每个维度都有选择
    const need = this.data.dims.map(d => d.key);
    for (const k of need) {
      if (typeof this.data.selected[k] !== 'number') {
        wx.showToast({ icon: 'none', title: '还有题目未选择' });
        return;
      }
    }
    // 0..6 → -3..+3
    const answers = {};
    need.forEach(k => { answers[k] = this.data.selected[k] - 3; });

    this.setData({ submitting: true });
    try {
      await wx.cloud.callFunction({
        name: 'ipSurvey',
        data: {
          action: 'submit',
          ipId: this.data.ipId,
          answers,
          raw: this.data.selected
        }
      });
      wx.showToast({ icon: 'success', title: '已提交' });
      setTimeout(() => wx.navigateBack(), 300);
    } catch (err) {
      console.error('submit survey failed:', err);
      wx.showToast({ icon: 'none', title: '提交失败' });
    } finally {
      this.setData({ submitting: false });
    }
  }
});
