// pages/ipList/ipList.js
const db = wx.cloud.database();
const _  = db.command;

const BATCH_SIZE = 50;

Page({
  data: {
    list: [],
    loading: false,
    done: false,
    last: null // { order: number, _id: string }
  },

  onLoad() {
    this.fetch(true);
  },

  // 整页滚动场景：到达底部自动加载
  onReachBottom() {
    this.fetch();
  },

  // <scroll-view> 场景：把容器的 bindscrolltolower 绑定到这个
  onScrollToLower() {
    this.fetch();
  },

  onPullDownRefresh() {
    this.fetch(true).finally(() => wx.stopPullDownRefresh());
  },

  async fetch(reset = false) {
    if (this.data.loading || (this.data.done && !reset)) return;
    this.setData({ loading: true });

    try {
      let query;
      if (reset || !this.data.last) {
        // 首批：用一个“非空条件”避免空查询告警；稳定排序
        query = db.collection('ipList')
          .where({ _id: _.exists(true) })                   // ✅ 非空 where，避免全表告警
          .orderBy('order', 'asc').orderBy('_id', 'asc')    // 稳定排序（需要时在控制台建复合索引：order(ASC), _id(ASC)）
          .field({ _id: true, name: true, imgUrl: true, order: true })
          .limit(BATCH_SIZE);
      } else {
        const { order, _id } = this.data.last;
        // 后续：基于 (order, _id) 的区间查询（性能优于 skip）
        query = db.collection('ipList')
          .where(_.or([
            { order: _.gt(order) },
            { order, _id: _.gt(_id) }
          ]))
          .orderBy('order', 'asc').orderBy('_id', 'asc')
          .field({ _id: true, name: true, imgUrl: true, order: true })
          .limit(BATCH_SIZE);
      }

      const { data } = await query.get();

      // 批量将 cloud:// 转为临时 https（只处理本批）
      const translated = await this._translateBatchUrls(data, 'imgUrl');

      const nextList = reset ? translated : this.data.list.concat(translated);
      const lastDoc  = translated[translated.length - 1];

      this.setData({
        list: nextList,
        last: translated.length ? { order: Number(lastDoc.order || 0), _id: lastDoc._id } : this.data.last,
        done: translated.length < BATCH_SIZE
      });
    } catch (e) {
      console.error('load ipList failed:', e);
      wx.showToast({ title: '加载失败', icon: 'error' });
    } finally {
      this.setData({ loading: false });
    }
  },

  // 批量把 cloud:// 文件ID 转成临时 https；http→https 也顺手修正
  async _translateBatchUrls(arr, key = 'imgUrl') {
    if (!Array.isArray(arr) || !arr.length) return [];

    const isCloud = (u) => typeof u === 'string' && u.startsWith('cloud://');
    const toHttps = (u) => typeof u === 'string' ? u.replace(/^http:/, 'https:') : u;

    const fileIds = Array.from(new Set(arr.filter(x => isCloud(x[key])).map(x => x[key])));
    let map = {};
    if (fileIds.length) {
      try {
        const { fileList } = await wx.cloud.getTempFileURL({ fileList: fileIds });
        map = (fileList || []).reduce((acc, it) => {
          acc[it.fileID] = it.tempFileURL || '';
          return acc;
        }, {});
      } catch (err) {
        console.warn('getTempFileURL failed:', err);
      }
    }

    return arr.map(doc => {
      const u = doc[key];
      if (isCloud(u)) {
        const tmp = map[u] || '';
        return { ...doc, [key]: tmp || '' };
      }
      return { ...doc, [key]: toHttps(u) };
    });
  },

  onTap(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: `/pages/ipDetail/ipDetail?id=${id}` });
  }
});
