// cloudfunctions/ipFeedback/index.js
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, ctx) => {
  const { action, ipId } = event
  const openid = ctx.OPENID

  if (action === 'check') {
    const since = Number(event.since || 0)
    const { total } = await db.collection('ipFeedback').where({
      ipId, openid, createdAt: db.command.gte(new Date(since))
    }).count()
    return { has: total > 0 }
  }

  if (action === 'submit') {
    const doc = {
      ipId,
      openid,
      choose: !!event.choose,
      reasons: event.reasons || [],
      otherText: event.otherText || '',
      source: event.source || 'back',
      createdAt: new Date()
    }
    await db.collection('ipFeedback').add({ data: doc })
    return { ok: true }
  }

  return { ok:false }
}


// // 超级管理员白名单（openid）
// const SUPER_ADMINS = ['oBJV414Ulqme1UbYhtqwiH4HjNqQ'];

// // 云存储 Logo（fileID 或 HTTPS）
// const CLOUD_LOGO_FILE_ID =
//   'cloud://cloud1-9gdv42cnbd330b7f.636c-cloud1-9gdv42cnbd330b7f-1373652989/logo.png';

// // 路由
// const ADMIN_PAGE = '/pages/admin/ipManage';
// const NORMAL_PAGE = '/pages/ipList/ipList';

// Page({
//   data: {
//     isAdmin: false,
//     checked: false,
//     myOpenid: '',
//     logo: ''
//   },

//   onLoad() {
//     this.loadLogo();
//   },

//   async onShow() {
//     this.checkAdmin();
//   },

//   // 加载 Logo：支持 cloud:// 与 https://，失败走本地兜底
//   async loadLogo() {
//     try {
//       const url = await this.toUsableUrl(CLOUD_LOGO_FILE_ID);
//       this.setData({ logo: url || '/images/logo.png' });
//     } catch (e) {
//       console.warn('load logo failed:', e);
//       this.setData({ logo: '/images/logo.png' });
//     }
//   },

//   async toUsableUrl(u) {
//     if (!u) return '';
//     const s = String(u).replace(/^http:/, 'https:');
//     if (s.startsWith('cloud://')) {
//       const { fileList } = await wx.cloud.getTempFileURL({ fileList: [s] });
//       return fileList?.[0]?.tempFileURL || '';
//     }
//     return s;
//   },

//   // 登录并按角色分流
//   async login() {
//     try {
//       const { result } = await wx.cloud.callFunction({ name: 'login' });
//       const openid = result?.openid;
//       if (!openid) throw new Error('no openid');

//       wx.setStorageSync('openid', openid);

//       const isAdmin = SUPER_ADMINS.includes(openid);
//       if (!isAdmin) {
//         return this.goto('user');
//       }

//       wx.showActionSheet({
//         itemList: ['进入管理界面', '进入普通界面'],
//         success: ({ tapIndex }) =>
//           this.goto(tapIndex === 0 ? 'admin' : 'user')
//       });
//     } catch (err) {
//       console.error('login failed:', err);
//       wx.showToast({ title: '登录失败', icon: 'error' });
//     }
//   },

//   // 校验是否管理员（影响 UI 展示）
//   async checkAdmin() {
//     try {
//       const { result } = await wx.cloud.callFunction({ name: 'login' });
//       const openid = result?.openid || '';
//       const isAdmin = SUPER_ADMINS.includes(openid);
//       this.setData({ isAdmin, myOpenid: openid, checked: true });
//     } catch (e) {
//       console.warn('isAdmin check failed', e);
//       this.setData({ isAdmin: false, checked: true });
//     }
//   },

//   // 路由跳转
//   goto(mode) {
//     const url = mode === 'admin' ? ADMIN_PAGE : NORMAL_PAGE;
//     wx.navigateTo({ url });
//   }
// });

