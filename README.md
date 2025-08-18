# ipFashion 微信小程序

一个用于展示 **IP 详情**、查找**附近门店**并收集**用户反馈/问卷**的微信小程序，含 **管理员后台（增删改查）**、**腾讯位置服务搜索** 与 **云开发** 能力。

---

## ✨ 功能

* **IP 详情页**

  * 顶部品牌图；中间**固定橙色描边卡片**（卡片内的 slogan / 视频 / 文案可滚动）
  * 底部**固定**「附近门店」文字按钮（下划线样式）
* **附近门店**

  * 使用 **腾讯位置服务 WebService API** 搜索
  * 关键词输入、半径（1/3/5km）、按**距离/人气**排序
  * **重定位** / **手动选点**，展示 **店名 / 地址 / 距离**，点击跳微信地图导航
* **反馈 / 问卷**

  * 详情页自定义返回：弹出**是否选择该 IP**（Yes/No）；No 时可选**原因标签** + 其他输入
  * 附近门店页底部**问卷入口**（可选）；同一用户 7 天内不重复打扰
* **管理员后台**

  * 仅管理员可进；`ipList` 的**增删改查**、搜索、状态筛选、分页
  * 表单支持**上传 Logo / 背景 / 视频**（云存储 `cloud://`）

---

## 🧱 技术栈

* 微信小程序 · 云开发（数据库/存储/云函数）
* 腾讯位置服务（QQMap）WebService API
* 原生 WXML / WXSS / JS

---

## 📁 目录结构（示例）

```
project/
├─ miniprogram/
│  ├─ pages/
│  │  ├─ ipDetail/        # IP 详情页（固定卡片 + 内部 scroll）
│  │  ├─ mapNearby/       # 附近门店（搜索、筛选、导航）
│  │  └─ admin/ip/        # 管理后台（CRUD）
│  ├─ app.js / app.json / app.wxss
│  └─ utils/              # 工具（可选）
└─ cloudfunctions/
   ├─ ipAdmin/            # 管理后台鉴权 + CRUD
   ├─ ipFeedback/         # 反馈写入/近7天去重检查
   └─ login/              # 可选：获取 openid
```

---

## 🗄️ 数据库

### 集合：`ipList`

```json
{
  "name": "Labubu",
  "slogan": "每个灵魂都该有双叛逆的尖耳朵",
  "description": "……",
  "logoUrl": "cloud://env-id/images/logo.png",
  "bgUrl": "cloud://env-id/images/bg.png",
  "videoUrl": "cloud://env-id/videos/intro.mp4",
  "tags": ["潮玩"],
  "status": "published",          // 'draft' | 'published'
  "order": 0,
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

### 集合：`settings`

* `_id: "admins"`（管理员列表）

  ```json
  { "adminOpenIds": ["openid1", "openid2"] }
  ```
* `_id: "landing_bg"`（可选：IP 详情背景/字体）

  ```json
  { "bgUrl": "https://.../bg.png", "fontUrl": "" }
  ```

### 集合：`ipFeedback`

```json
{
  "ipId": "ipList._id",
  "openid": "用户 openid",
  "choose": true,                   // 是否选择该 IP
  "reasons": ["风格不合","门店太远"],
  "otherText": "",
  "source": "back",                 // 'back' | 'nearby'
  "createdAt": "Date"
}
```

**索引建议**

* `ipFeedback` 复合索引：`ipId_1, openid_1, createdAt_-1`

**权限建议**

* `ipList`：读可开，**写禁止**（走云函数）
* `settings`：读可开，**写禁止**
* `ipFeedback`：读写均**禁止**（仅云函数写/查）

---

## ☁️ 云函数

### `ipAdmin`（鉴权 + CRUD）

* `action`：

  * `isAdmin`：检查管理员
  * `list`：分页/筛选/搜索
  * `create` / `update` / `delete` / `get`
* 鉴权基于 `settings.admins.adminOpenIds` 与 `ctx.OPENID`

### `ipFeedback`

* `check`：检查近 7 天是否已反馈（避免重复弹窗）
* `submit`：提交“是否选择/原因/来源”等

> 所有函数需 `cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })`

---

## ⚙️ 项目配置

1. **创建云环境**，开启数据库 / 存储 / 云函数
2. **新建集合**：`ipList`、`settings`、`ipFeedback`，写入示例文档
3. **部署云函数**：`ipAdmin`、`ipFeedback`（可加 `login`）
4. **小程序后台 → 开发管理 → 服务器域名**

   * **request 合法域名**：`https://apis.map.qq.com`
   * **downloadFile 合法域名**：你的云存储域名，例如 `https://xxxx.tcb.qcloud.la`
5. **腾讯位置服务 Key**

   * LBS 控制台申请 **WebServiceAPI** Key（域名白名单可留空；先**不要勾签名校验**）
   * 在 `pages/mapNearby/mapNearby.js` 中替换 `QQMAP_KEY`
6. **权限声明（`app.json`）**

   ```json
   {
     "permission": {
       "scope.userLocation": { "desc": "用于查找附近门店并计算距离" }
     },
     "requiredPrivateInfos": ["getLocation", "getFuzzyLocation"]
   }
   ```
7. **视频播放（云存储）**

   * 前端统一用 `wx.cloud.getTempFileURL` 将 `cloud://` 转临时 `https`
   * 若开防盗链，建议**允许空 Referer**（开发者工具调试常为空）

---

## ▶️ 运行

1. 用**微信开发者工具**打开项目根目录
2. 选择云环境，勾选“使用云函数”
3. 上传部署云函数 `ipAdmin`、`ipFeedback`
4. 真机调试（定位/地图/视频以真机为准）

---

## 🖥️ 页面要点

### `pages/ipDetail/`

* 自定义导航（`navigationStyle: custom`）拦截返回，弹“是否选择该 IP”投票
* **固定橙框 + 内部滚动**

  * 外层：`page{ height:100vh; overflow:hidden }`
  * 卡片：`.frame{ position:fixed; top:120rpx; bottom:140rpx; left/right:24rpx }`
  * 内部滚动：`.content{ position:absolute; inset:0 }` + `scroll-y` + `catch-move`
* 底部“附近门店”按钮：`position:fixed; bottom:0; padding-bottom:env(safe-area-inset-bottom)`
* 数据来自 `ipList.doc(id)`；背景可用 `settings.landing_bg.bgUrl`

### `pages/mapNearby/`

* 入口参数：`?q=IP名称`（默认“潮玩”）
* QQMap 搜索接口：`/ws/place/v1/search`，`boundary=nearby(lat,lng,radius)`
* 支持：关键词、半径、排序、重定位/选点；点击 `wx.openLocation`
* 列表底部可放**问卷按钮**（固定或 sticky）

### `pages/admin/ip/`

* 入口仅对管理员显示（`ipAdmin.isAdmin`）
* 列表：搜索/状态筛选/分页；表单：创建/编辑/删除
* 上传图片/视频：`wx.cloud.uploadFile`，保存 `cloud://` 到相应字段

---

## 🔧 常见问题

* **视频在开发者工具播放失败（`devtools_no_referrer`）**
  真机通常正常；若开防盗链需**允许空 Referer**；确认 `Content-Type=video/mp4`。
* **卡片内部不能滚**
  检查外层是否 `overflow:hidden;height:100vh`；`scroll-view.content` 是否 `position:absolute; inset:0` 且加了 `scroll-y`；iOS 可加 `catch-move="true"`。
* **底部按钮遮挡列表**
  按钮用 `position:fixed`；在内容末尾加与按钮同高的**占位块**（spacer）。


---

## 🗺️ TODO / 可选扩展

* 问卷页（多题型/NPS）与后台统计报表
* 管理后台：批量导入（CSV）、草稿预览、操作日志
* 详情页自定义网络字体（`wx.loadFontFace`）
* 门店详情：电话拨打、收藏、更多筛选


