'use strict'

const cloud = require('wx-server-sdk')
const https = require('https')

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

function cleanPet(pet, now) {
  if (!pet) return null
  const copy = cleanClientDocument(Object.assign({}, pet, { updatedAt: pet.updatedAt || now }))
  delete copy.appliedEventIds
  return copy
}

function docId(prefix, value) {
  let hash = 2166136261
  for (const char of String(value)) {
    hash ^= char.charCodeAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return `${prefix}-${(hash >>> 0).toString(36)}`.slice(0, 64)
}

async function getPetByPetId(openid, petId) {
  const result = await db.collection('pets').where({ _openid: openid, petId }).limit(1).get()
  return result.data && result.data[0] ? result.data[0] : null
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

function downloadBuffer(url, redirects) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, response => {
      if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location && redirects > 0) {
        response.resume()
        downloadBuffer(response.headers.location, redirects - 1).then(resolve, reject)
        return
      }
      if (response.statusCode !== 200) {
        response.resume()
        reject(error('AVATAR_DOWNLOAD_FAILED'))
        return
      }
      const chunks = []
      response.on('data', chunk => chunks.push(chunk))
      response.on('end', () => resolve(Buffer.concat(chunks)))
      response.on('error', value => reject(value && value.code ? value : error('AVATAR_DOWNLOAD_FAILED')))
    })
    // 兜底：生成结果下载卡死时主动断开，避免云函数挂满 180 秒
    const timeoutId = setTimeout(() => request.destroy(error('AVATAR_DOWNLOAD_FAILED')), 30000)
    request.on('error', value => {
      clearTimeout(timeoutId)
      reject(value && value.code ? value : error('AVATAR_DOWNLOAD_FAILED'))
    })
    request.on('close', () => clearTimeout(timeoutId))
  })
}

async function generateAvatar(openid, event) {
  const pet = await getPetByPetId(openid, event.petId)
  if (!pet) throw error('PET_NOT_FOUND')
  if (pet.digitalAvatar) return { ok: true, pet: cleanPet(pet, Date.now()), cached: true }
  if (!pet.photos || !pet.photos[0] || !pet.photos[0].includes(`/users/${openid}/`)) throw error('MEDIA_NOT_OWNED')

  await reserveAIUsage(openid, 'avatar', Date.now())
  const sourceURL = await temporaryURL(pet.photos[0])
  const imageModel = cloud.ai().createImageModel('hunyuan-image')
  const result = await imageModel.generateImage({
    model: 'HY-Image-v3.0-I2I-ToB-v1.0.1',
    prompt: `以参考照片中的${pet.species}为唯一主体，保留真实毛色、花纹、脸型和眼睛特征，生成可爱的二维赛博宠物岛数字分身。蓝青与紫色轻科技装备，深蓝描边，明亮柔和，纯净浅蓝背景，正方形头像构图，不添加文字、徽章或其他动物。`,
    image_urls: [sourceURL],
    size: '1024x1024',
    revise: { value: true }
  })
  const generatedURL = result && result.data && result.data[0] && result.data[0].url
  if (!generatedURL) throw error('AVATAR_GENERATION_FAILED')

  const fileContent = await downloadBuffer(generatedURL, 3)
  const cloudPath = `users/${openid}/pets/avatar-${pet.petId}-${Date.now().toString(36)}.jpg`
  const uploaded = await cloud.uploadFile({ cloudPath, fileContent })
  try {
    await db.collection('pets').doc(pet._id).update({ data: { digitalAvatar: uploaded.fileID, updatedAt: Date.now() } })
  } catch (value) {
    try {
      await cloud.deleteFile({ fileList: [uploaded.fileID] })
    } catch (cleanupError) {
      console.error('avatar cleanup failed', { code: cleanupError.code, message: cleanupError.message })
    }
    throw value
  }
  return { ok: true, pet: cleanPet(Object.assign({}, pet, { digitalAvatar: uploaded.fileID }), Date.now()), cached: false }
}

exports.main = async event => {
  try {
    const wxContext = cloud.getWXContext()
    if (!wxContext || !wxContext.OPENID) throw error('UNAUTHENTICATED')
    if (!event || event.action !== 'generateAvatar') throw error('UNKNOWN_ACTION')
    return await generateAvatar(wxContext.OPENID, event)
  } catch (value) {
    console.error('avatar-generation action failed', { code: value.code, message: value.message })
    return {
      ok: false,
      error: value.code || 'CLOUD_ERROR',
      message: value.code ? value.message : '云服务暂时不可用，请稍后重试'
    }
  }
}

exports._test = { generateAvatar, getPetByPetId, reserveAIUsage }
