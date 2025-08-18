const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _  = db.command

const LIMIT_ONE_PER_DAY = false

exports.main = async (event, ctx) => {
  const { action, ipId, answers = {}, raw = {} } = event
  const { OPENID } = cloud.getWXContext()

  if (action !== 'submit') return { ok:false, msg:'BAD_ACTION' }
  if (!ipId) throw new Error('IP_REQUIRED')
  if (Object.prototype.toString.call(answers) !== '[object Object]') {
    throw new Error('BAD_ANSWERS')
  }

  // 可选：频率限制
  if (LIMIT_ONE_PER_DAY) {
    const start = new Date(); start.setHours(0,0,0,0)
    const { total } = await db.collection('ipFeedback').where({
      ipId, openid: OPENID, createdAt: _.gte(start)
    }).count()
    if (total > 0) return { ok:false, msg:'ALREADY_SUBMITTED_TODAY' }
  }

  await db.collection('ipFeedback').add({
    data: {
      ipId,
      openid: OPENID,      
      answers,             
      raw,                 
      ua: event.ua || '',  
      createdAt: db.serverDate()
    }
  })

  return { ok:true }
}
