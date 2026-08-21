'use strict'

const cloud = require('wx-server-sdk')
const domain = require('./domain')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV, timeout: 150000 })

const db = cloud.database()
const _ = db.command

function error(code, message) {
  const value = new Error(message || code)
  value.code = code
  return value
}

function cleanClientDocument(document) {
  if (!document) return null
  const copy = Object.assign({}, document)
  delete copy._openid
  delete copy._id
  return copy
}

function docId(prefix, value) {
  const reversed = String(value).split('').reverse().join('')
  return `${prefix}-${domain.stableHash(value)}-${domain.stableHash(reversed)}`.slice(0, 64)
}

function formatTime(timestamp) {
  const date = new Date(timestamp + 8 * 60 * 60 * 1000)
  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`
}

async function getDocument(collection, id, transaction) {
  try {
    const result = await (transaction || db).collection(collection).doc(id).get()
    return result && result.data ? result.data : null
  } catch (value) {
    const source = `${value && value.code || ''} ${value && value.message || ''} ${value && value.errMsg || ''}`
    if (/not[ _-]?found|does not exist|DOCUMENT_NOT_FOUND|-502005/i.test(source)) return null
    throw value
  }
}

async function getPetByPetId(openid, petId) {
  const result = await db.collection('pets').where({ _openid: openid, petId }).limit(1).get()
  return result.data && result.data[0] ? result.data[0] : null
}

async function queryToday(collection, openid, limit) {
  const range = domain.dayRange(Date.now())
  const result = await db.collection(collection)
    .where({ _openid: openid, createdAt: _.gte(range.start).and(_.lt(range.end)) })
    .orderBy('createdAt', 'desc')
    .limit(limit)
    .get()
  return (result.data || []).map(cleanClientDocument)
}

function isMissingCollection(value) {
  const source = `${value && value.code || ''} ${value && value.message || ''} ${value && value.errMsg || ''}`
  return /COLLECTION.*(?:NOT|ALREADY)|collection.*(?:not found|does not exist)|-502005/i.test(source)
}

async function optionalCollection(collection, openid, limit) {
  try {
    return await queryToday(collection, openid, limit)
  } catch (value) {
    if (isMissingCollection(value)) return []
    throw value
  }
}

function syncAsStoryEvent(sync) {
  const behavior = sync.behavior || '现实生活'
  return {
    time: formatTime(sync.createdAt),
    title: `同步「${behavior}」`,
    desc: `主人把${behavior}记录同步到了赛博宠物岛。`,
    tag: sync.skillKey ? `现实能力 · ${sync.skillLevel || 1}` : '现实记忆 +1',
    createdAt: sync.createdAt
  }
}

async function reserveAIUsage(openid, action, timestamp) {
  const minute = Math.floor(timestamp / 60000)
  const id = docId('ai', `${openid}|${action}|${minute}`)
  return db.runTransaction(async transaction => {
    const existed = await getDocument('ai_usage', id, transaction)
    if (existed) throw error('RATE_LIMITED', '操作太频繁，请稍后再试')
    await transaction.collection('ai_usage').doc(id).set({
      data: { _openid: openid, action, createdAt: timestamp, expiresAt: timestamp + 24 * 60 * 60 * 1000 }
    })
    return true
  })
}

async function generateText(modelName, messages) {
  const model = cloud.ai().createModel('cloudbase')
  const result = await model.generateText({ model: modelName, messages })
  if (!result || typeof result.text !== 'string' || !result.text.trim()) throw error('AI_EMPTY_RESULT')
  return result.text
}

function buildFallbackStory(pet, events) {
  const items = events.slice(0, 6).map(item => ({
    time: item.time || formatTime(item.createdAt),
    title: item.title,
    desc: item.desc,
    tag: item.tag
  }))
  return {
    items,
    quote: items.length ? `${items[0].title}，是我今天最想记住的事。` : '今天也在岛上认真生活。'
  }
}

async function getTodayStory(openid, event) {
  const pet = await getPetByPetId(openid, event.petId)
  if (!pet) throw error('PET_NOT_FOUND')
  const range = domain.dayRange(Date.now())
  const storyId = docId('story', `${openid}|${pet.petId}|${range.start}`)
  let events = await optionalCollection('agent_events', openid, 12)
  if (!events.length) {
    const syncs = await optionalCollection('syncs', openid, 12)
    events = syncs.map(syncAsStoryEvent)
  }
  const existing = await getDocument('stories', storyId)
  if (domain.isStoryFresh(existing, events)) return { ok: true, story: cleanClientDocument(existing) }

  let story = buildFallbackStory(pet, events)
  let aiGenerated = false
  if (events.length) {
    try {
      await reserveAIUsage(openid, 'story', Date.now())
      const facts = events.slice(0, 8).map(item => ({ time: item.time, title: item.title, desc: item.desc, tag: item.tag }))
      const prompt = `根据以下真实事件为宠物「${pet.name}」整理今天的岛屿故事。不能新增未发生的人物、地点或能力。返回 JSON：{"items":[{"time":"HH:MM","title":"标题","desc":"一到两句描述","tag":"标签"}],"quote":"宠物第一人称感受"}。事件：${JSON.stringify(facts)}`
      const generated = domain.parseModelJSON(await generateText('hy3', [{ role: 'user', content: prompt }]))
      if (generated && Array.isArray(generated.items) && generated.items.length && typeof generated.quote === 'string') {
        story = { items: generated.items.slice(0, 8), quote: generated.quote.slice(0, 120) }
        aiGenerated = true
      }
    } catch (value) {
      if (value.code !== 'RATE_LIMITED') console.error('story generation fallback', { code: value.code, message: value.message })
    }
  }

  const doc = Object.assign({
    _openid: openid,
    petId: pet.petId,
    petName: pet.name,
    dayStart: range.start,
    sourceEventCount: events.length,
    sourceLatestEventAt: events.reduce((value, item) => Math.max(value, Number(item.createdAt) || 0), 0),
    aiGenerated,
    createdAt: Date.now()
  }, story)
  await db.collection('stories').doc(storyId).set({ data: doc })
  return { ok: true, story: cleanClientDocument(doc) }
}

exports.main = async event => {
  try {
    const wxContext = cloud.getWXContext()
    if (!wxContext || !wxContext.OPENID) throw error('UNAUTHENTICATED')
    if (!event || event.action !== 'getTodayStory') throw error('UNKNOWN_ACTION')
    return await getTodayStory(wxContext.OPENID, event)
  } catch (value) {
    console.error('story-service action failed', { code: value.code, message: value.message })
    return {
      ok: false,
      error: value.code || 'CLOUD_ERROR',
      message: value.code ? value.message : '云服务暂时不可用，请稍后重试'
    }
  }
}

exports._test = { getTodayStory, queryToday, buildFallbackStory }
