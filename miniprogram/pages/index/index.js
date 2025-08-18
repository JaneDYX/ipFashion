const SUPER_ADMINS = ['oBJV414Ulqme1UbYhtqwiH4HjNqQ'];

const CLOUD_LOGO_FILE_ID = 'cloud://cloud1-9gdv42cnbd330b7f.636c-cloud1-9gdv42cnbd330b7f-1373652989/logo.png';

const ADMIN_PAGE  = '/pages/admin/ipManage';
const NORMAL_PAGE = '/pages/ipList/ipList';

const db = wx.cloud.database();

function isNotFoundError(e = {}) {
  const msg = (e.errMsg || '').toLowerCase();
  return (
    e.errCode === 101 ||
    msg.includes('cannot find document') ||
    msg.includes('not exist') ||
    msg.includes('no document to update') ||
    msg.includes('not found')
  );
}

async function ensureSetting(openid) {
  const coll = db.collection('settings');
  const docRef = coll.doc(openid);

  let updRes;
  try {
    updRes = await docRef.update({ data: { updatedAt: db.serverDate() } });
    console.log('[ensureSetting] update 返回:', updRes);
  } catch (e) {
    console.warn('[ensureSetting] update 抛异常:', e);
    updRes = null;
  }

  if (!updRes || !updRes.stats || updRes.stats.updated !== 1) {
    console.warn('[ensureSetting] updated=0，按不存在处理 → 新建');
    const isAdmin = SUPER_ADMINS.includes(openid);
    const newData = {
      role: isAdmin ? 'admin' : 'user',
      createdAt: db.serverDate(),
      updatedAt: db.serverDate(),
    };
    const setRes = await docRef.set({ data: newData });
    console.log('[ensureSetting] 🆕 set 返回:', setRes);

    try {
      const got = await docRef.get();
      console.log('[ensureSetting] set 后 get 文档:', got);
    } catch (ge) {
      console.warn('[ensureSetting] set 后 get 失败(可能是读权限):', ge);
    }
    return { action: 'create', data: newData };
  }

  try {
    const got = await docRef.get();
    console.log('[ensureSetting] update 后 get 文档:', got);
  } catch (ge) {
    console.warn('[ensureSetting] update 后 get 失败(可能是读权限):', ge);
  }
  console.log(`[ensureSetting] ✅ 已存在文档，已更新 { updatedAt }，_id=${openid}`);
  return { action: 'update' };
}

async function createIfNotExists(docRef, openid) {
  try {
    const isAdmin = SUPER_ADMINS.includes(openid);
    const newData = {
      _openid: openid,
      role: isAdmin ? 'admin' : 'user',
      createdAt: db.serverDate(),
      updatedAt: db.serverDate(),
    };
    const setRes = await docRef.set({ data: newData });
    console.log('[ensureSetting] 🆕 文档不存在，已新建 set 返回:', setRes);

    try {
      const got = await docRef.get();
      console.log('[ensureSetting] set 后 get 文档:', got);
    } catch (ge) {
      console.warn('[ensureSetting] set 后 get 失败(读权限问题可能):', ge);
    }
    return { _openid: openid, action: 'create', data: newData };
  } catch (se) {
    console.error('[ensureSetting] set 失败（多半是写权限/集合名问题）:', se);
    throw se;
  }
}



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

//   async login() {
//     try {
//       const { result } = await wx.cloud.callFunction({ name: 'login' }); 
//       const openid = result?.openid;
//       if (!openid) throw new Error('no openid');

//       wx.setStorageSync('openid', openid);

//       await ensureSetting(openid);

//       const isAdmin = SUPER_ADMINS.includes(openid);

//       if (!isAdmin) {
//         return this.goto('user');
//       }

//       wx.showActionSheet({
//         itemList: ['进入管理界面', '进入普通界面'],
//         success: ({ tapIndex }) => this.goto(tapIndex === 0 ? 'admin' : 'user')
//       });
//     } catch (err) {
//       console.error('login failed:', err);
//       wx.showToast({ title: '登录失败', icon: 'error' });
//     }
//   },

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

//   goto(mode) {
//     const url = mode === 'admin' ? ADMIN_PAGE : NORMAL_PAGE;
//     wx.navigateTo({ url });
//   }
// });
