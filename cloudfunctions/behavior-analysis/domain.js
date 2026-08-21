'use strict'

const BEHAVIOR_SKILL = Object.freeze({
  '奔跑': 'run',
  '游泳': 'swim',
  '接球': 'frisbee',
  '飞盘': 'frisbee',
  '跳跃': 'jump',
  '进食': null,
  '睡觉': null,
  '玩耍': null
})

const AREA_SKILL = Object.freeze({
  town: null,
  grass: 'run',
  bay: 'swim',
  forest: 'frisbee',
  cloud: 'jump'
})

const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

function fail(code) {
  const error = new Error(code)
  error.code = code
  throw error
}

function parseModelJSON(text) {
  if (typeof text !== 'string' || !text.trim()) return null
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    return JSON.parse(cleaned)
  } catch (error) {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start < 0 || end <= start) return null
    try {
      return JSON.parse(cleaned.slice(start, end + 1))
    } catch (nestedError) {
      return null
    }
  }
}

function normalizeBehaviorResult(input) {
  const behavior = input && typeof input.behavior === 'string' ? input.behavior.trim() : ''
  if (!Object.prototype.hasOwnProperty.call(BEHAVIOR_SKILL, behavior)) fail('INVALID_BEHAVIOR')
  const raw = Number(input.confidence)
  const confidence = Number.isFinite(raw) ? Math.max(0, Math.min(100, Math.round(raw))) : 0
  return { behavior, confidence, skillKey: BEHAVIOR_SKILL[behavior] }
}

function validateAnalyzeInput(input) {
  const mediaFileID = input && typeof input.mediaFileID === 'string' ? input.mediaFileID.trim() : ''
  const petId = input && typeof input.petId === 'string' ? input.petId.trim() : ''
  const mediaType = input && input.mediaType === 'video' ? 'video' : 'image'
  if (!/^cloud:\/\/[A-Za-z0-9._/-]{8,512}$/.test(mediaFileID)) fail('INVALID_MEDIA')
  if (!/^[A-Za-z0-9-]{1,64}$/.test(petId)) fail('INVALID_PET_ID')
  return { mediaFileID, petId, mediaType }
}

function shanghaiDayIndex(timestamp) {
  const value = Number(timestamp)
  if (!Number.isFinite(value)) fail('INVALID_TIMESTAMP')
  return Math.floor((value + SHANGHAI_OFFSET_MS) / DAY_MS)
}

function dayRange(timestamp) {
  const index = shanghaiDayIndex(timestamp)
  const start = index * DAY_MS - SHANGHAI_OFFSET_MS
  return { start, end: start + DAY_MS }
}

function digitalLifeDays(createdAt, now) {
  return Math.max(1, shanghaiDayIndex(now) - shanghaiDayIndex(createdAt) + 1)
}

function canAccessArea(skills, areaKey) {
  if (!Object.prototype.hasOwnProperty.call(AREA_SKILL, areaKey)) return false
  const requiredSkill = AREA_SKILL[areaKey]
  if (!requiredSkill) return true
  const skill = (skills || []).find(item => item && item.key === requiredSkill)
  return !!skill && skill.locked !== true && Number(skill.level) >= 1
}

function stableHash(value) {
  let hash = 2166136261
  const source = String(value)
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36).toUpperCase()
}

function agentEventId(petId, areaKey, timestamp) {
  const slot = Math.floor(Number(timestamp) / (6 * 60 * 60 * 1000))
  return `AGENT-${stableHash(`${petId}|${areaKey}|${slot}`)}-${slot.toString(36).toUpperCase()}`
}

function planSyncProgress(pet, input) {
  const eventId = input && String(input.eventId || '').trim()
  const skillKey = input && input.skillKey
  if (!eventId || eventId.length > 96) fail('INVALID_EVENT_ID')
  const appliedEventIds = Array.isArray(pet.appliedEventIds) ? pet.appliedEventIds.slice() : []
  const copy = Object.assign({}, pet, {
    skills: (pet.skills || []).map(skill => Object.assign({}, skill)),
    appliedEventIds
  })
  if (appliedEventIds.includes(eventId)) return { duplicate: true, pet: copy }
  if (skillKey) {
    const skill = copy.skills.find(item => item.key === skillKey)
    if (!skill) fail('INVALID_SKILL')
    skill.level = Math.max(0, Number(skill.level) || 0) + 1
    skill.locked = false
  }
  copy.memories = Math.max(0, Number(copy.memories) || 0) + 1
  copy.appliedEventIds = appliedEventIds.concat(eventId).slice(-50)
  return { duplicate: false, pet: copy }
}

function createPetId(openid, timestamp, entropy) {
  const timePart = Number(timestamp).toString(36).toUpperCase().slice(-6)
  const hashPart = stableHash(`${openid}|${timestamp}|${entropy}`).padStart(7, '0')
  return `CPI-${timePart}${hashPart}`
}

function isStoryFresh(story, events) {
  if (!story) return false
  const list = Array.isArray(events) ? events : []
  const latest = list.reduce((value, item) => Math.max(value, Number(item && item.createdAt) || 0), 0)
  return Number(story.sourceEventCount) === list.length && Number(story.sourceLatestEventAt || 0) === latest
}

module.exports = {
  BEHAVIOR_SKILL,
  AREA_SKILL,
  parseModelJSON,
  normalizeBehaviorResult,
  validateAnalyzeInput,
  dayRange,
  digitalLifeDays,
  canAccessArea,
  agentEventId,
  planSyncProgress,
  createPetId,
  isStoryFresh,
  stableHash
}

