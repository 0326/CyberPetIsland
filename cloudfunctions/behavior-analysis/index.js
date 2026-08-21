'use strict'

const cloud = require('wx-server-sdk')
const domain = require('./domain')
const { createApplication } = require('./application')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV, timeout: 150000 })

const db = cloud.database()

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

async function getPetByPetId(openid, petId) {
  const result = await db.collection('pets').where({ _openid: openid, petId }).limit(1).get()
  return result.data && result.data[0] ? result.data[0] : null
}

async function getDocument(collection, id) {
  try {
    const result = await db.collection(collection).doc(id).get()
    return result && result.data ? result.data : null
  } catch (value) {
    const source = `${value && value.code || ''} ${value && value.message || ''} ${value && value.errMsg || ''}`
    if (/not[ _-]?found|does not exist|DOCUMENT_NOT_FOUND|-502005/i.test(source)) return null
    throw value
  }
}

function docId(prefix, value) {
  let hash = 2166136261
  for (const char of String(value)) {
    hash ^= char.charCodeAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return `${prefix}-${(hash >>> 0).toString(36)}`.slice(0, 64)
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

async function temporaryURL(fileID) {
  const result = await cloud.getTempFileURL({ fileList: [fileID] })
  const item = result.fileList && result.fileList[0]
  if (!item || !item.tempFileURL || (item.status && item.status !== 0)) throw error('MEDIA_UNAVAILABLE')
  return item.tempFileURL
}

async function generateText(modelName, messages) {
  const model = cloud.ai().createModel('cloudbase')
  const result = await model.generateText({ model: modelName, messages })
  if (!result || typeof result.text !== 'string' || !result.text.trim()) throw error('AI_EMPTY_RESULT')
  return result.text
}

const repository = {
  getPetByPetId,
  reserveAIUsage,
  async saveAnalysis(doc) {
    const result = await db.collection('analyses').add({ data: doc })
    return result._id
  }
}

const ai = {
  async analyze({ mediaFileID, mediaType, pet }) {
    const url = await temporaryURL(mediaFileID)
    const content = [{
      type: 'text',
      text: `这是宠物「${pet.name}」（${pet.species}）的现实生活媒体。请仅从奔跑、游泳、接球、飞盘、跳跃、进食、睡觉、玩耍中判断最主要行为。只返回 JSON：{"behavior":"行为","confidence":0到100的整数}`
    }]
    if (mediaType === 'video') content.push({ type: 'video_url', video_url: { url } })
    else content.push({ type: 'image_url', image_url: { url } })
    const model = mediaType === 'video' ? 'qwen3.5-plus' : 'glm-5v-turbo'
    const text = await generateText(model, [{ role: 'user', content }])
    const parsed = domain.parseModelJSON(text)
    if (!parsed) throw error('AI_PARSE_FAILED')
    return parsed
  }
}

const application = createApplication({ repo: repository, ai, now: Date.now })

exports.main = async event => {
  try {
    const wxContext = cloud.getWXContext()
    if (!wxContext || !wxContext.OPENID) throw error('UNAUTHENTICATED')
    if (!event || event.action !== 'analyze') throw error('UNKNOWN_ACTION')
    return await application.analyze(wxContext.OPENID, event)
  } catch (value) {
    console.error('behavior-analysis action failed', { code: value.code, message: value.message })
    return {
      ok: false,
      error: value.code || 'CLOUD_ERROR',
      message: value.code ? value.message : '云服务暂时不可用，请稍后重试'
    }
  }
}

exports._test = { analyze: application.analyze, getPetByPetId, reserveAIUsage }
