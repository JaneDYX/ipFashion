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
