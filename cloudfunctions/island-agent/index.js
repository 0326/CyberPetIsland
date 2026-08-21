'use strict'

const cloud = require('wx-server-sdk')
const domain = require('./domain')
const { createApplication } = require('./application')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV, timeout: 150000 })

const db = cloud.database()
const _ = db.command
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

function docId(prefix, value) {
  const reversed = String(value).split('').reverse().join('')
  return `${prefix}-${domain.stableHash(value)}-${domain.stableHash(reversed)}`.slice(0, 64)
}

async function getDocument(collection, id, transaction) {
  try {
    const result = await (transaction || db).collection(collection).doc(id).get()
    return result && result.data ? result.data : null
  } catch (value) {
    if (isNotFound(value)) return null
    throw value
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

const application = createApplication({ repo: { getPetByPetId }, ai: {}, now: Date.now })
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



async function getRecentSyncs(openid, limit) {
  return { ok: true, syncs: await queryToday('syncs', openid, Math.min(Number(limit) || 3, 20)) }
}

async function route(action, openid, event) {
  const timerEvent = event && (event.Type === 'Timer' || event.TriggerName === 'cyberpet-agent-tick')
  if (timerEvent || action === 'scheduledAgentTick') {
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
  if (action === 'commitSync') return commitSync(openid, event)
  if (action === 'getRecentSyncs') return getRecentSyncs(openid, event.limit)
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

async function setupCollections() {
  for (const name of ['pets', 'syncs', 'stories', 'friends', 'agent_events', 'analyses', 'ai_usage']) {
    try { await db.createCollection(name) } catch (value) { if (!isNotFound(value) && !/already exists|DATABASE_COLLECTION_EXIST|集合已存在|-502002/i.test(`${value && value.code || ''} ${value && value.message || ''}`)) throw value }
  }
  return true
}

exports.main = async event => {
  try {
    const wxContext = cloud.getWXContext()
    const openid = wxContext && wxContext.OPENID
    return await route(event && event.action, openid, event || {})
  } catch (value) {
    console.error('island-agent action failed', { action: event && event.action, code: value.code, message: value.message })
    return { ok: false, error: value.code || 'CLOUD_ERROR', message: value.code ? value.message : '云服务暂时不可用，请稍后重试' }
  }
}

exports._test = { route, runAgentForPet, commitSync, setupCollections }

