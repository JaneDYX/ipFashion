const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const DEV_SKIP_AUTH = true

async function assertAdmin(OPENID){
  if (DEV_SKIP_AUTH) return;
  const r = await db.collection('settings').doc('admins').get()
  const arr = Array.isArray(r.data?.adminOpenIds) ? r.data.adminOpenIds : []
  if (!arr.includes(OPENID)) throw new Error('NO_AUTH')
}

exports.main = async (event, ctx) => {
  const action  = event.action
  const payload = event.payload || {}
  const page    = Number(event.page || 1)
  const pageSize= Math.min(100, Number(event.pageSize || 20))
  const keyword = (event.keyword || '').trim()
  const col = db.collection('ipList')

  // 仅用于前端快速判断身份
  if (action === 'isAdmin') {
    return { ok: true, devSkip: DEV_SKIP_AUTH }
  }

  await assertAdmin(cloud.getWXContext().OPENID)

  if (action === 'list') {
    const where = {}
    if (keyword) where.name = db.RegExp({ regexp: keyword, options: 'i' })
    const q = col.where(where)
      .orderBy('order','asc').orderBy('_id','asc')
      .field({ name:true, imgUrl:true, order:true, updatedAt:true })
    const total = (await q.count()).total
    const list  = (await q.skip((page-1)*pageSize).limit(pageSize).get()).data
    return { list, total, page, pageSize }
  }

  if (action === 'get') {
    if (!payload._id) throw new Error('ID_REQUIRED')
    const { data } = await col.doc(payload._id).get()
    return { data }
  }

  if (action === 'create') {
    const t = await db.startTransaction()
    try {
      const now = Date.now()

      const doc = {
        name: (payload.name || '').trim(),
        slogan: payload.slogan || '',
        description: payload.description || '',
        logoUrl: payload.logoUrl || '',
        bgUrl: payload.bgUrl || '',
        imgUrl: payload.imgUrl || '',
        videoUrl: payload.videoUrl || '',
        order: Number.isFinite(payload.order) ? Number(payload.order) : now,
        createdAt: db.serverDate(),
        updatedAt: db.serverDate()
      }
      if (!doc.name) throw new Error('NAME_REQUIRED')

      const addRes = await t.collection('ipList').add({ data: doc })
      await t.commit()
      return { _id: addRes._id, order: doc.order }
    } catch (e) {
      try { await t.rollback() } catch(_) {}
      throw e
    }
  }

  if (action === 'update') {
    if (!payload._id) throw new Error('ID_REQUIRED')
    const patch = {
      name: payload.name || '',
      slogan: payload.slogan || '',
      description: payload.description || '',
      logoUrl: payload.logoUrl || '',
      bgUrl: payload.bgUrl || '',
      imgUrl: payload.imgUrl || '',
      videoUrl: payload.videoUrl || '',
      updatedAt: db.serverDate()
    }
    await col.doc(payload._id).update({ data: patch })
    return { ok:true }
  }

  if (action === 'delete') {
    if (!payload._id) throw new Error('ID_REQUIRED')
    await col.doc(payload._id).remove()
    return { ok:true }
  }

  throw new Error('BAD_ACTION')
}
