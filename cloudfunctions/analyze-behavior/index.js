'use strict'

const cloud = require('wx-server-sdk')
const https = require('https')
const domain = require('./domain')
const { createApplication } = require('./application')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command
const COLLECTIONS = ['pets', 'syncs', 'stories', 'friends', 'agent_events', 'analyses', 'ai_usage']
const AREA_NAMES = { town: '宠物镇', grass: '自由草原', bay: '蓝湾', forest: '森林秘境', cloud: '云顶山谷' }
const SKILL_NAMES = { run: '奔跑', swim: '游泳', frisbee: '飞盘', jump: '跳跃' }
const SKILL_AREAS = { run: 'grass', swim: 'bay', frisbee: 'forest', jump: 'cloud' }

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

function docId(prefix, value) {
  const reversed = String(value).split('').reverse().join('')
  return `${prefix}-${domain.stableHash(value)}-${domain.stableHash(reversed)}`.slice(0, 64)
}

async function getDocument(collection, id, transaction) {
  try {
    const target = (transaction || db).collection(collection).doc(id)
    const result = await target.get()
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

function cleanClientDocument(document) {
  if (!document) return null
  const copy = Object.assign({}, document)
  delete copy._openid
  delete copy._id
  return copy
}

function cleanPet(pet, now) {
  if (!pet) return null
  const copy = cleanClientDocument(Object.assign({}, pet, { digitalLifeDays: domain.digitalLifeDays(pet.createdAt || now, now) }))
  delete copy.appliedEventIds
  return copy
}

function publicPet(pet) {
  return {
    petId: pet.petId,
    name: pet.name,
    avatar: pet.digitalAvatar || '',
    species: pet.species || '其他'
  }
}

async function getPetByPetId(openid, petId) {
  const result = await db.collection('pets').where({ _openid: openid, petId }).limit(1).get()
  return result.data && result.data[0] ? result.data[0] : null
}

async function getLatestPet(openid) {
  const result = await db.collection('pets').where({ _openid: openid }).orderBy('createdAt', 'desc').limit(1).get()
  return result.data && result.data[0] ? result.data[0] : null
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
  reserveAIUsage,
  async saveAnalysis(doc) {
    const result = await db.collection('analyses').add({ data: doc })
    return result._id
  }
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

function downloadBuffer(url, redirects) {
  return new Promise((resolve, reject) => {
    https.get(url, response => {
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
      response.on('error', reject)
    }).on('error', reject)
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
  },
  async story(pet, events) {
    const facts = events.slice(0, 8).map(item => ({ time: item.time, title: item.title, desc: item.desc, tag: item.tag }))
    const prompt = `根据以下真实事件为宠物「${pet.name}」整理今天的岛屿故事。不能新增未发生的人物、地点或能力。返回 JSON：{"items":[{"time":"HH:MM","title":"标题","desc":"一到两句描述","tag":"标签"}],"quote":"宠物第一人称感受"}。事件：${JSON.stringify(facts)}`
    const text = await generateText('hy3', [{ role: 'user', content: prompt }])
    return domain.parseModelJSON(text)
  }
}

const application = createApplication({ repo: repository, ai, now: Date.now })

function formatTime(timestamp) {
  const date = new Date(timestamp + 8 * 60 * 60 * 1000)
  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`
}

function relationOf(intimacy) {
  if (intimacy <= 20) return '刚认识'
  if (intimacy <= 50) return '认识'
  if (intimacy <= 75) return '好友'
  return '挚友'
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

async function commitSync(openid, event) {
  const input = application.normalizeCommitInput(event)
  if (!input.mediaFileID || !input.mediaFileID.includes(`/users/${openid}/`)) throw error('MEDIA_NOT_OWNED')
  if (input.thumbFileID && !input.thumbFileID.includes(`/users/${openid}/`)) throw error('MEDIA_NOT_OWNED')
  const pet = await getPetByPetId(openid, input.petId)
  if (!pet) throw error('PET_NOT_FOUND')

  let skillKey = input.skillKey
  let behavior = skillKey ? SKILL_NAMES[skillKey] : '日常生活'
  let confidence = 0
  if (!input.manual) {
    if (!input.analysisId) throw error('ANALYSIS_REQUIRED')
    const analysis = await getDocument('analyses', input.analysisId)
    if (!analysis || analysis._openid !== openid || analysis.petId !== pet.petId || analysis.mediaFileID !== input.mediaFileID) {
      throw error('INVALID_ANALYSIS')
    }
    if (analysis.expiresAt < Date.now()) throw error('ANALYSIS_EXPIRED')
    skillKey = analysis.result.skillKey
    behavior = analysis.result.behavior
    confidence = analysis.result.confidence
  }

  const syncId = docId('sync', `${openid}|${input.eventId}`)
  const eventDocId = docId('event', `${openid}|${input.eventId}`)
  const timestamp = Date.now()
  const transactionResult = await db.runTransaction(async transaction => {
    const existing = await getDocument('syncs', syncId, transaction)
    if (existing) return { duplicate: true, sync: existing }
    const current = await getDocument('pets', pet._id, transaction)
    if (!current || current._openid !== openid) throw error('PET_NOT_FOUND')
    const progression = domain.planSyncProgress(current, { eventId: input.eventId, skillKey })
    const currentAreaKey = skillKey ? (SKILL_AREAS[skillKey] || current.currentAreaKey || 'town') : (current.currentAreaKey || 'town')
    const status = Object.assign({}, current.status || {}, {
      energy: Math.min(100, Number(current.status && current.status.energy || 80) + 5),
      mood: Math.min(100, Number(current.status && current.status.mood || 75) + 3)
    })
    await transaction.collection('pets').doc(pet._id).update({
      data: {
        skills: progression.pet.skills,
        memories: progression.pet.memories,
        appliedEventIds: progression.pet.appliedEventIds,
        currentAreaKey,
        status,
        updatedAt: timestamp
      }
    })
    const skill = skillKey && progression.pet.skills.find(item => item.key === skillKey)
    const areaName = AREA_NAMES[currentAreaKey] || '宠物镇'
    const sync = {
      _openid: openid,
      eventId: input.eventId,
      petId: pet.petId,
      behavior,
      confidence,
      skillKey: skillKey || '',
      skillLevel: skill ? skill.level : 0,
      mediaFileID: input.mediaFileID,
      thumbFileID: input.thumbFileID,
      source: input.manual ? 'manual-confirmed' : 'ai-confirmed',
      createdAt: timestamp
    }
    await transaction.collection('syncs').doc(syncId).set({ data: sync })
    await transaction.collection('agent_events').doc(eventDocId).set({
      data: {
        _openid: openid,
        eventId: input.eventId,
        petId: pet.petId,
        type: 'reality-sync',
        areaKey: currentAreaKey,
        areaName,
        time: formatTime(timestamp),
        title: skillKey ? `解锁「${SKILL_NAMES[skillKey]}」` : `记录「${behavior}」`,
        desc: skillKey ? `${pet.name}把现实中的${behavior}带到了${areaName}。` : `${pet.name}新增了一段现实生活记忆。`,
        tag: skillKey ? `新能力 · ${SKILL_NAMES[skillKey]} Lv.${skill.level}` : '现实记忆 +1',
        createdAt: timestamp
      }
    })
    return { duplicate: false, sync, pet: Object.assign({}, progression.pet, { _id: pet._id, currentAreaKey, status }) }
  })
  const payload = transactionResult.result || transactionResult
  if (payload.pet) payload.pet = cleanPet(payload.pet, Date.now())
  if (payload.sync) {
    payload.sync = Object.assign({}, payload.sync)
    delete payload.sync._openid
  }
  return Object.assign({ ok: true }, payload)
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

async function getTodayStory(openid, event) {
  const pet = await getPetByPetId(openid, event.petId)
  if (!pet) throw error('PET_NOT_FOUND')
  const range = domain.dayRange(Date.now())
  const storyId = docId('story', `${openid}|${pet.petId}|${range.start}`)
  const events = await queryToday('agent_events', openid, 12)
  const existing = await getDocument('stories', storyId)
  if (domain.isStoryFresh(existing, events)) return { ok: true, story: cleanClientDocument(existing) }
  let story = buildFallbackStory(pet, events)
  let aiGenerated = false
  if (events.length) {
    try {
      await reserveAIUsage(openid, 'story', Date.now())
      const generated = await ai.story(pet, events)
      if (generated && Array.isArray(generated.items) && generated.items.length && typeof generated.quote === 'string') {
        story = { items: generated.items.slice(0, 8), quote: generated.quote.slice(0, 120) }
        aiGenerated = true
      }
    } catch (value) {
      if (value.code !== 'RATE_LIMITED') console.error('story generation fallback', value)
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

async function getFriends(openid) {
  const result = await db.collection('friends').where({ _openid: openid }).orderBy('intimacy', 'desc').limit(20).get()
  return (result.data || []).map(item => {
    const copy = cleanClientDocument(item)
    if (copy.friendAvatarKind !== 'digital') copy.friendAvatar = ''
    return copy
  })
}

async function listPublicPets(openid, limit) {
  const result = await db.collection('pets')
    .where({ _openid: _.neq(openid), publicProfile: true })
    .limit(Math.min(Math.max(Number(limit) || 4, 1), 10))
    .get()
  return (result.data || []).map(publicPet)
}

async function runAgentForPet(pet) {
  const areaKey = domain.canAccessArea(pet.skills, pet.currentAreaKey) ? pet.currentAreaKey : 'town'
  const timestamp = Date.now()
  const eventId = domain.agentEventId(pet.petId, areaKey, timestamp)
  const eventDocId = docId('agent', `${pet._openid}|${eventId}`)
  const existing = await getDocument('agent_events', eventDocId)
  if (existing) return { duplicate: true, event: existing }

  const othersResult = await db.collection('pets').where({ _openid: _.neq(pet._openid), publicProfile: true }).limit(10).get()
  const others = othersResult.data || []
  const other = others.length ? others[parseInt(domain.stableHash(eventId), 36) % others.length] : null
  const areaName = AREA_NAMES[areaKey] || '宠物镇'
  const friendId = other ? docId('friend', `${pet._openid}|${other.petId}`) : ''
  const transactionResult = await db.runTransaction(async transaction => {
    const duplicate = await getDocument('agent_events', eventDocId, transaction)
    if (duplicate) return { duplicate: true, event: duplicate }
    let friend = null
    let title = `${pet.name}在${areaName}自主探索`
    let desc = `${pet.name}按照自己的好奇心，在${areaName}发现了新的角落。`
    let tag = `${areaName} · 自主事件`
    if (other) {
      const existed = await getDocument('friends', friendId, transaction)
      const intimacy = Math.min(100, Number(existed && existed.intimacy || 0) + 5)
      const memory = { eventId, emoji: '🐾', name: `${areaName}${existed ? '同行' : '初遇'}`, createdAt: timestamp }
      friend = Object.assign({}, existed || {}, {
        _openid: pet._openid,
        petId: pet.petId,
        friendPetId: other.petId,
        friendPetName: other.name,
        friendAvatar: other.digitalAvatar || '',
        friendAvatarKind: 'digital',
        friendSpecies: other.species || '其他',
        relation: relationOf(intimacy),
        intimacy,
        sharedMemories: ((existed && existed.sharedMemories) || []).concat(memory).slice(-12),
        lastArea: areaName,
        updatedAt: timestamp,
        firstMetAt: existed && existed.firstMetAt || timestamp
      })
      await transaction.collection('friends').doc(friendId).set({ data: friend })
      title = `${other.name}来到了${areaName}`
      desc = `${pet.name}和${other.name}自主结伴探索，留下了一段共同记忆。`
      tag = `${friend.relation} · 亲密度 ${friend.intimacy}`
    }
    const eventDoc = {
      _openid: pet._openid,
      eventId,
      petId: pet.petId,
      type: other ? 'social' : 'explore',
      areaKey,
      areaName,
      friendPetId: other && other.petId || '',
      friendName: other && other.name || '',
      time: formatTime(timestamp),
      title,
      desc,
      tag,
      createdAt: timestamp
    }
    await transaction.collection('agent_events').doc(eventDocId).set({ data: eventDoc })
    await transaction.collection('pets').doc(pet._id).update({
      data: {
        islandMemories: Math.max(0, Number(pet.islandMemories) || 0) + 1,
        lastAgentAt: timestamp,
        updatedAt: timestamp
      }
    })
    return { duplicate: false, event: eventDoc, friend }
  })
  const payload = transactionResult.result || transactionResult
  if (payload && payload.event) payload.event = cleanClientDocument(payload.event)
  if (payload && payload.friend) payload.friend = cleanClientDocument(payload.friend)
  return payload
}

async function route(action, openid, event) {
  if (action === 'setup') return { ok: true, ready: true, collections: await setupCollections() }
  if (action === 'scheduledAgentTick') {
    if (openid) throw error('FORBIDDEN')
    await setupCollections()
    const result = await db.collection('pets').orderBy('lastAgentAt', 'asc').limit(100).get()
    const pets = result.data || []
    let processed = 0
    for (const pet of pets) {
      try {
        const tick = await runAgentForPet(pet)
        if (!tick.duplicate) processed += 1
      } catch (value) {
        console.error('scheduled pet tick failed', { petId: pet.petId, code: value.code, message: value.message })
      }
    }
    return { ok: true, scanned: pets.length, processed }
  }
  if (!openid) throw error('UNAUTHENTICATED')
  if (action === 'prepareUpload') return prepareUpload(openid, event)
  if (action === 'deleteMedia') return deleteMedia(openid, event)
  if (action === 'createPet') return application.createPet(openid, event)
  if (action === 'generateAvatar') return generateAvatar(openid, event)
  if (action === 'getMyPet') return { ok: true, pet: cleanPet(await getLatestPet(openid), Date.now()) }
  if (action === 'updatePetVisibility') {
    const result = await application.updateVisibility(openid, event)
    result.pet = cleanPet(result.pet, Date.now())
    return result
  }
  if (action === 'analyze') return application.analyze(openid, event)
  if (action === 'commitSync') return commitSync(openid, event)
  if (action === 'getRecentSyncs') return { ok: true, syncs: await queryToday('syncs', openid, Math.min(Number(event.limit) || 3, 20)) }
  if (action === 'getTodayStory') return getTodayStory(openid, event)
  if (action === 'getFriends') return { ok: true, friends: await getFriends(openid) }
  if (action === 'getIslandOverview') {
    const pet = await getLatestPet(openid)
    return {
      ok: true,
      pet: cleanPet(pet, Date.now()),
      otherPets: pet ? await listPublicPets(openid, 4) : [],
      friends: pet ? await getFriends(openid) : []
    }
  }
  if (action === 'enterScene') {
    const pet = await application.assertSceneAccess(openid, event)
    await db.collection('pets').doc(pet._id).update({ data: { currentAreaKey: event.areaKey, updatedAt: Date.now() } })
    return {
      ok: true,
      pet: cleanPet(Object.assign({}, pet, { currentAreaKey: event.areaKey }), Date.now()),
      meetPets: await listPublicPets(openid, 4),
      events: await queryToday('agent_events', openid, 8)
    }
  }
  if (action === 'runAgentTick') {
    const pet = await getLatestPet(openid)
    if (!pet) throw error('PET_NOT_FOUND')
    return Object.assign({ ok: true }, await runAgentForPet(pet))
  }
  throw error('UNKNOWN_ACTION')
}

exports.main = async event => {
  const timerEvent = event && (event.Type === 'Timer' || event.TriggerName === 'cyberpet-agent-tick')
  const action = timerEvent ? 'scheduledAgentTick' : event && event.action
  try {
    const wxContext = cloud.getWXContext()
    const openid = wxContext && wxContext.OPENID
    return await route(action, openid, event || {})
  } catch (value) {
    console.error('cloud action failed', { action, code: value.code, message: value.message })
    return {
      ok: false,
      error: value.code || 'CLOUD_ERROR',
      message: value.code ? value.message : '云服务暂时不可用，请稍后重试'
    }
  }
}

exports._test = { route, runAgentForPet, commitSync, setupCollections }
