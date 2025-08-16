const db = wx.cloud.database();

Page({
  data: { list: [] },

  onLoad() { this.fetch(); },

  async fetch() {
    try {
      const { data } = await db.collection('ipList')
        .orderBy('order', 'asc')
        .field({ imgUrl: true })   
        .get();
      this.setData({ list: data });
    } catch (e) {
      console.error('load ipList failed:', e);
      wx.showToast({ title: '加载失败', icon: 'error' });
    }
  },

  onTap(e) {
    const id = e.currentTarget.dataset.id;
    // console.log('tap card id:', id);
    wx.navigateTo({ url: `/pages/ipDetail/ipDetail?id=${id}` });
  }
});
