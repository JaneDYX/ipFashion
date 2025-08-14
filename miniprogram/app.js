// miniprogram/app.js
App({
  onLaunch() {
    if (!wx.cloud) {
      console.error('cloud error');
      return;
    }
    wx.cloud.init({
      // 写你在“云开发控制台”看到的环境ID，例如：cloud1-abc123
      env: 'cloud1-9gdv42cnbd330b7f',
      traceUser: true
    });
  },
  globalData: {
    env: 'cloud1-9gdv42cnbd330b7f'
  }
});
