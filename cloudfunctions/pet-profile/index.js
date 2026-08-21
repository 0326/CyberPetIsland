'use strict'

const cloud = require('wx-server-sdk')
const domain = require('./domain')
const { createApplication } = require('./application')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV, timeout: 150000 })

const db = cloud.database()
const COLLECTIONS = ['pets', 'syncs', 'stories', 'friends', 'agent_events', 'analyses', 'ai_usage']

function error(code, message) {
  const value = new Error(message || code)
  value.code = code
  return value
}

function isNotFound(value) {
  const source = `${value && value.code || ''} ${value && value.message || ''} ${value && value.errMsg || ''}`
  return /not[ _-]?found|does not exist|DOCUMENT_NOT_FOUND|-502005/i.test(source)
}

function isAlreadyExists(value) {
  const source = `${value && value.code || ''} ${value && value.message || ''} ${value && value.errMsg || ''}`
  return /already exists|DATABASE_COLLECTION_EXIST|集合已存在|-502002/i.test(source)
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
  const copy = cleanClientDocument(Object.assign({}, pet, {
    digitalLifeDays: domain.digitalLifeDays(pet.createdAt || now, now)
  }))
  delete copy.appliedEventIds
  return copy
}

async function getDocument(collection, id) {
  try {
    const result = await db.collection(collection).doc(id).get()
    return result && result.data ? result.data : null
  } catch (value) {
    if (isNotFound(value)) return null
    throw value
  }
}

async function setupCollections() {
  for (const name of COLLECTIONS) {
    try {
      await db.createCollection(name)
    } catch (value) {
      if (!isAlreadyExists(value)) throw value
    }
  }
  return COLLECTIONS
}

async function getPetByPetId(openid, petId) {
  const result = await db.collection('pets').where({ _openid: openid, petId }).limit(1).get()
  return result.data && result.data[0] ? result.data[0] : null
}

async function getLatestPet(openid) {
  const result = await db.collection('pets').where({ _openid: openid }).orderBy('createdAt', 'desc').limit(1).get()
  return result.data && result.data[0] ? result.data[0] : null
}

const repository = {
  async createPet(doc) {
    const result = await db.collection('pets').add({ data: doc })
    return Object.assign({ _id: result._id }, doc)
  },
  async updatePet(id, patch) {
    await db.collection('pets').doc(id).update({ data: patch })
    return patch
  },
  getPetByPetId,
  async saveAnalysis() {
    throw error('UNSUPPORTED_ACTION')
  },
  async reserveAIUsage() {
    throw error('UNSUPPORTED_ACTION')
  }
}

const application = createApplication({ repo: repository, ai: {}, now: Date.now })

async function prepareUpload(openid, event) {
  const folders = new Set(['pets', 'syncs'])
  const folder = folders.has(event.folder) ? event.folder : 'syncs'
  const raw = typeof event.extension === 'string' ? event.extension.toLowerCase() : '.jpg'
  const extension = /^\.(jpg|jpeg|png|webp|mp4|mov)$/.test(raw) ? raw : '.jpg'
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
  return { ok: true, cloudPath: `users/${openid}/${folder}/${token}${extension}` }
}

async function deleteMedia(openid, event) {
  const files = (Array.isArray(event.fileIDs) ? event.fileIDs : []).filter(fileID =>
    typeof fileID === 'string' && fileID.includes(`/users/${openid}/`)
  ).slice(0, 10)
  if (!files.length) return { ok: true, deleted: 0 }
  const result = await cloud.deleteFile({ fileList: files })
  return { ok: true, deleted: result.fileList ? result.fileList.length : files.length }
}

async function route(action, openid, event) {
  if (action === 'setup') return { ok: true, ready: true, collections: await setupCollections() }
  if (!openid) throw error('UNAUTHENTICATED')
  if (action === 'prepareUpload') return prepareUpload(openid, event)
  if (action === 'deleteMedia') return deleteMedia(openid, event)
  if (action === 'createPet') return application.createPet(openid, event)
  if (action === 'getMyPet') return { ok: true, pet: cleanPet(await getLatestPet(openid), Date.now()) }
  if (action === 'updatePetVisibility') {
    const result = await application.updateVisibility(openid, event)
    result.pet = cleanPet(result.pet, Date.now())
    return result
  }
  throw error('UNKNOWN_ACTION')
}

exports.main = async event => {
  try {
    const wxContext = cloud.getWXContext()
    return await route(event && event.action, wxContext && wxContext.OPENID, event || {})
  } catch (value) {
    console.error('pet-profile action failed', { action: event && event.action, code: value.code, message: value.message })
    return {
      ok: false,
      error: value.code || 'CLOUD_ERROR',
      message: value.code ? value.message : '云服务暂时不可用，请稍后重试'
    }
  }
}

exports._test = { route, setupCollections, getPetByPetId, getLatestPet, getDocument }
