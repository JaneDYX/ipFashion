// miniprogram/app.js
App({
  onLaunch() {
    if (!wx.cloud) {
      console.error('cloud error');
      return;
    }
    wx.cloud.init({
      env: 'cloud1-9gdv42cnbd330b7f',
      traceUser: true
    });
  },
  globalData: {
    env: 'cloud1-9gdv42cnbd330b7f'
  }
});
