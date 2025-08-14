// pages/index/index.js
Page({
  async login() {
    try {
      const res = await wx.cloud.callFunction({ name: 'login' });
      const openid = res?.result?.openid;
      console.log('openid:', openid);
      if (!openid) throw new Error('no openid');

      wx.setStorageSync('openid', openid);
      wx.navigateTo({ url: '/pages/ipList/ipList' });
    } catch (err) {
      console.error('login failed:', err);
      wx.showToast({ title: '登录失败', icon: 'error' });
    }
  }
});
