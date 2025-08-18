// pages/admin/ipManage/index.js
const db = wx.cloud.database();
const _  = db.command;
const DEV_SKIP_AUTH = true;

const BATCH_SIZE = 20;  

const SUPER_ADMINS = ['oBJV414Ulqme1UbYhtqwiH4HjNqQ'];

function toHttps(u){
  if (typeof u !== 'string') return u;
  if (u.indexOf('http:') === 0) return 'https:' + u.slice(5);
  return u;
}

Page({
  data:{
    // 列表
    list: [], loading:false, done:false,
    last: null,                     // { order, _id }
    keyword: '',

    // 表单
    showForm:false,
    form:{},                      
  },

  onLoad: function(){
    this.guard().then((ok)=>{
      if (ok) this.fetch(true);
    });
  },

  // —— 管理员守卫：前端提示；真正拦截在云函数（写操作）
  guard: async function(){
    if (DEV_SKIP_AUTH) return true;
    try{
      const ret = await wx.cloud.callFunction({ name:'ipAdmin', data:{ action:'isAdmin' }})
      if (ret?.result?.ok) return true
      wx.showToast({ icon:'none', title:'无权限' })
      setTimeout(()=>wx.navigateBack(), 800)
      return false
    }catch(e){
      wx.showToast({ icon:'none', title:'校验失败' })
      setTimeout(()=>wx.navigateBack(), 800)
      return false
    }
  },

  // —— 搜索
  onKeywordInput: function(e){
    this.setData({ keyword: e.detail.value });
  },
  onSearchConfirm: function(){
    this.fetch(true);
  },
  refresh: function(){
    this.fetch(true);
  },

  // —— 列表加载（透明分批，不显示分页）
  onScrollToLower: function(){
    this.fetch();
  },

  async fetch(reset){
    if (reset === void 0) reset = false;
    if (this.data.loading || (this.data.done && !reset)) return;

    this.setData({ loading:true });

    try{
      var kw = (this.data.keyword || '').trim();
      var hasKw = kw.length > 0;
      var nameReg = hasKw ? db.RegExp({ regexp: kw, options:'i' }) : null;

      var query;
      if (reset || !this.data.last) {
        // 首批：非空 where + 可选关键词 + 稳定排序
        if (hasKw) {
          query = db.collection('ipList')
            .where({ name: nameReg })
            .orderBy('order','asc').orderBy('_id','asc')
            .field({ _id:true, name:true, imgUrl:true, order:true, updatedAt:true })
            .limit(BATCH_SIZE);
        } else {
          query = db.collection('ipList')
            .where({ _id: _.exists(true) }) // 避免空查询告警
            .orderBy('order','asc').orderBy('_id','asc')
            .field({ _id:true, name:true, imgUrl:true, order:true, updatedAt:true })
            .limit(BATCH_SIZE);
        }
      } else {
        var anchor = this.data.last;
        if (hasKw) {
          // 关键词 + 区间（把 name 条件合并进两个分支）
          query = db.collection('ipList')
            .where(_.or([
              { name: nameReg, order: _.gt(anchor.order) },
              { name: nameReg, order: anchor.order, _id: _.gt(anchor._id) }
            ]))
            .orderBy('order','asc').orderBy('_id','asc')
            .field({ _id:true, name:true, imgUrl:true, order:true, updatedAt:true })
            .limit(BATCH_SIZE);
        } else {
          // 无关键词，只做区间
          query = db.collection('ipList')
            .where(_.or([
              { order: _.gt(anchor.order) },
              { order: anchor.order, _id: _.gt(anchor._id) }
            ]))
            .orderBy('order','asc').orderBy('_id','asc')
            .field({ _id:true, name:true, imgUrl:true, order:true, updatedAt:true })
            .limit(BATCH_SIZE);
        }
      }

      const resp = await query.get();
      const raw = resp.data || [];
      const translated = await this._translateListThumb(raw);

      var nextList = reset ? translated : this.data.list.concat(translated);
      var lastDoc  = translated.length ? translated[translated.length - 1] : null;

      this.setData({
        list: nextList,
        last: lastDoc ? { order: Number(lastDoc.order || 0), _id: lastDoc._id } : this.data.last,
        done: translated.length < BATCH_SIZE
      });
    }catch(e){
      console.error('load ip manage failed:', e);
      wx.showToast({ icon:'none', title:'加载失败' });
    }finally{
      this.setData({ loading:false });
    }
  },

  // 将 imgUrl（cloud://）批量转临时 https，存入 _imgThumb 字段用于展示
  async _translateListThumb(arr){
    if (!arr || !arr.length) return [];
    function isCloud(u){ return typeof u === 'string' && u.indexOf('cloud://') === 0; }

    var fileIds = [];
    for (var i=0;i<arr.length;i++){
      var u = arr[i].imgUrl;
      if (isCloud(u) && fileIds.indexOf(u) === -1) fileIds.push(u);
    }

    var map = {};
    if (fileIds.length){
      try{
        const ret = await wx.cloud.getTempFileURL({ fileList: fileIds });
        const fl = (ret && ret.fileList) ? ret.fileList : [];
        for (var j=0;j<fl.length;j++){
          var it = fl[j];
          map[it.fileID] = it.tempFileURL || '';
        }
      }catch(err){
        console.warn('getTempFileURL thumb failed:', err);
      }
    }

    // 输出不使用对象展开，兼容性稳
    var out = [];
    for (var k=0;k<arr.length;k++){
      var d = arr[k], nd = {};
      for (var p in d) if (Object.prototype.hasOwnProperty.call(d,p)) nd[p] = d[p];
      var src = d.imgUrl;
      nd._imgThumb = isCloud(src) ? (map[src] || '') : toHttps(src || '');
      nd._updatedAtFmt = d.updatedAt ? new Date(d.updatedAt).toLocaleString() : '';
      out.push(nd);
    }
    return out;
  },

  // —— 表单
  openCreate: function(){
    this.setData({ showForm:true, form:{ name:'', slogan:'', description:'', logoUrl:'', bgUrl:'', imgUrl:'', videoUrl:''} });
  },
  openEdit: function(e){
    var id = e.currentTarget.dataset.id;
    var arr = this.data.list;
    var doc = null;
    for (var i=0;i<arr.length;i++){ if (arr[i]._id === id){ doc = arr[i]; break; } }
    if (!doc) return;
    // 拷贝到 form
    var f = {};
    var keys = ['_id','name','slogan','description','logoUrl','bgUrl','imgUrl','videoUrl'];
    for (var k=0;k<keys.length;k++){
      var key = keys[k];
      f[key] = doc[key] || (key==='order' ? 0 : '');
    }
    this.setData({ showForm:true, form: f });
  },
  closeForm: function(){ this.setData({ showForm:false }); },
  onFormInput: function(e){
    var k = e.currentTarget.dataset.k;
    var v = e.detail.value;
    var nf = {};
    for (var p in this.data.form) if (Object.prototype.hasOwnProperty.call(this.data.form,p)) nf[p] = this.data.form[p];
    nf[k] = v;
    this.setData({ form: nf });
  },

  // —— 保存（走云函数 ipAdmin，后端做 OPENID 鉴权）
  save: async function(){
    var f = this.data.form || {};
    if (!f.name || !String(f.name).trim()){
      wx.showToast({ icon:'none', title:'名称必填' }); return;
    }
    wx.showLoading({ title:'保存中' });
    try{
      if (f._id){
        // update
        var patch = {};
        var keys = ['name','slogan','description','logoUrl','bgUrl','imgUrl','videoUrl'];
        for (var i=0;i<keys.length;i++){
          var key = keys[i]; patch[key] = f[key] || (key==='order'?0:'');
        }
        await wx.cloud.callFunction({ name:'ipAdmin', data:{ action:'update', payload: Object.assign({ _id: f._id }, patch) } });
      }else{
        const payload = {
                name: f.name, slogan: f.slogan, description: f.description,
                logoUrl: f.logoUrl, bgUrl: f.bgUrl, imgUrl: f.imgUrl, videoUrl: f.videoUrl
               };
               await wx.cloud.callFunction({ name:'ipAdmin', data:{ action:'create', payload } });
              
      }
      this.setData({ showForm:false });
      // 重新加载（回到顶部从头拉，保证顺序）
      await this.fetch(true);
      wx.showToast({ icon:'success', title:'已保存' });
    }catch(e){
      console.error(e);
      wx.showToast({ icon:'none', title:'保存失败' });
    }finally{
      wx.hideLoading();
    }
  },

  // —— 删除（云函数鉴权）
  remove: async function(e){
    var id = e.currentTarget.dataset.id;
    if (!id) return;
    var ok = await new Promise(function(resolve){
      wx.showModal({ title:'确认删除？', success: function(r){ resolve(!!r.confirm); } });
    });
    if (!ok) return;

    wx.showLoading({ title:'删除中' });
    try{
      await wx.cloud.callFunction({ name:'ipAdmin', data:{ action:'delete', payload:{ _id:id } } });
      // 本地移除
      var arr = this.data.list.slice();
      for (var i=arr.length-1;i>=0;i--){ if (arr[i]._id === id) { arr.splice(i,1); break; } }
      this.setData({ list: arr });
      wx.showToast({ icon:'success', title:'已删除' });
    }catch(e){
      console.error(e);
      wx.showToast({ icon:'none', title:'删除失败' });
    }finally{
      wx.hideLoading();
    }
  },

  // —— 上传
  pickImage: async function(e){
    var k = e.currentTarget.dataset.k;
    try{
      const ch = await wx.chooseImage({ count:1 });
      const fileID = await this._upload(ch.tempFilePaths[0], 'images');
      var nf = {}; for (var p in this.data.form) if (Object.prototype.hasOwnProperty.call(this.data.form,p)) nf[p]=this.data.form[p];
      nf[k] = fileID;
      this.setData({ form: nf });
    }catch(_){}
  },
  pickVideo: async function(e){
    var k = e.currentTarget.dataset.k;
    try{
      const ch = await wx.chooseVideo({ sourceType:['album','camera'] });
      const fileID = await this._upload(ch.tempFilePath, 'videos');
      var nf = {}; for (var p in this.data.form) if (Object.prototype.hasOwnProperty.call(this.data.form,p)) nf[p]=this.data.form[p];
      nf[k] = fileID;
      this.setData({ form: nf });
    }catch(_){}
  },
  _upload: async function(filePath, dir){
    dir = dir || 'misc';
    var ext = '';
    var i = filePath.lastIndexOf('.');
    if (i >= 0) ext = filePath.slice(i);
    var cloudPath = dir + '/' + Date.now() + '_' + Math.floor(Math.random()*1e6) + ext;
    const ret = await wx.cloud.uploadFile({ cloudPath: cloudPath, filePath: filePath });
    return ret.fileID;
  }
});
