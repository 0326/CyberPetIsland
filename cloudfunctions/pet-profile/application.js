'use strict'

const domain = require('./domain')

const PET_SPECIES = new Set(['猫', '狗'])
const SKILLS = Object.freeze([
  { key: 'run', name: '奔跑', level: 0, locked: true },
  { key: 'swim', name: '游泳', level: 0, locked: true },
  { key: 'frisbee', name: '飞盘', level: 0, locked: true },
  { key: 'jump', name: '跳跃', level: 0, locked: true }
])
const SKILL_KEYS = new Set(SKILLS.map(item => item.key))

function codedError(code) {
  const error = new Error(code)
  error.code = code
  return error
}

function text(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

function numberInRange(value, fallback, min, max) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return fallback
  return Math.max(min, Math.min(max, Math.round(numeric)))
}

function ownsFile(openid, fileID) {
  return typeof fileID === 'string' && fileID.includes(`/users/${openid}/`)
}

function normalizePersonality(value) {
  const input = value && typeof value === 'object' ? value : {}
  return {
    curious: numberInRange(input.curious, 60, 0, 100),
    active: numberInRange(input.active, 60, 0, 100),
    social: numberInRange(input.social, 60, 0, 100),
    brave: numberInRange(input.brave, 50, 0, 100)
  }
}

function visibleTraits(personality) {
  const labels = { curious: '好奇', active: '活跃', social: '社交', brave: '勇敢' }
  return Object.keys(labels)
    .map(key => ({ key, label: labels[key], score: personality[key] }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
}

function createApplication(dependencies) {
  const repo = dependencies.repo
  const ai = dependencies.ai
  const now = dependencies.now || Date.now
  const entropy = dependencies.entropy || (() => Math.random().toString(36).slice(2))

  async function createPet(openid, input) {
    if (!openid) throw codedError('UNAUTHENTICATED')
    const name = text(input && input.name, 20)
    const species = text(input && input.species, 10)
    const photos = Array.isArray(input && input.photos) ? input.photos.filter(Boolean).slice(0, 3) : []
    if (!name) throw codedError('NAME_REQUIRED')
    if (!PET_SPECIES.has(species)) throw codedError('INVALID_SPECIES')
    if (!photos.length) throw codedError('PHOTO_REQUIRED')
    if (photos.some(fileID => !ownsFile(openid, fileID))) throw codedError('MEDIA_NOT_OWNED')
    const createdAt = now()
    const personality = normalizePersonality(input.personality)
    const birthdayRaw = text(input && input.birthday, 10)
    const birthday = /^\d{4}-\d{2}-\d{2}$/.test(birthdayRaw) ? birthdayRaw : ''
    const doc = {
      _openid: openid,
      petId: domain.createPetId(openid, createdAt, entropy()),
      name,
      species,
      breed: text(input.breed, 30),
      birthday,
      gender: text(input.gender, 10),
      photos,
      avatar: photos[0],
      digitalAvatar: '',
      publicProfile: input.publicProfile === true,
      personality,
      topTraits: visibleTraits(personality),
      skills: SKILLS.map(item => Object.assign({}, item)),
      status: { energy: 80, mood: 75, exploration: 70 },
      currentAreaKey: 'town',
      memories: 0,
      islandMemories: 0,
      appliedEventIds: [],
      createdAt,
      updatedAt: createdAt
    }
    const pet = await repo.createPet(doc)
    const clientPet = Object.assign({}, pet, { digitalLifeDays: 1 })
    delete clientPet._openid
    delete clientPet._id
    delete clientPet.appliedEventIds
    return { ok: true, pet: clientPet }
  }

  async function analyze(openid, input) {
    const validated = domain.validateAnalyzeInput(input)
    if (!ownsFile(openid, validated.mediaFileID)) throw codedError('MEDIA_NOT_OWNED')
    const pet = await repo.getPetByPetId(openid, validated.petId)
    if (!pet) throw codedError('PET_NOT_FOUND')
    await repo.reserveAIUsage(openid, 'analyze', now())
    const raw = await ai.analyze({
      mediaFileID: validated.mediaFileID,
      mediaType: validated.mediaType,
      pet: { petId: pet.petId, name: pet.name, species: pet.species }
    })
    const normalized = domain.normalizeBehaviorResult(raw)
    const createdAt = now()
    const analysisId = await repo.saveAnalysis({
      _openid: openid,
      petId: pet.petId,
      mediaFileID: validated.mediaFileID,
      mediaType: validated.mediaType,
      result: normalized,
      createdAt,
      expiresAt: createdAt + 24 * 60 * 60 * 1000
    })
    return Object.assign({ ok: true, analysisId }, normalized)
  }

  async function assertSceneAccess(openid, input) {
    const petId = text(input && input.petId, 64)
    const areaKey = text(input && input.areaKey, 20)
    const pet = await repo.getPetByPetId(openid, petId)
    if (!pet) throw codedError('PET_NOT_FOUND')
    if (!domain.canAccessArea(pet.skills, areaKey)) throw codedError('AREA_LOCKED')
    return pet
  }

  async function updateVisibility(openid, input) {
    const petId = text(input && input.petId, 64)
    const pet = await repo.getPetByPetId(openid, petId)
    if (!pet) throw codedError('PET_NOT_FOUND')
    const patch = { publicProfile: input && input.publicProfile === true, updatedAt: now() }
    const updated = await repo.updatePet(pet._id, patch)
    const clientPet = Object.assign({}, pet, updated || patch)
    delete clientPet._openid
    delete clientPet._id
    delete clientPet.appliedEventIds
    return { ok: true, pet: clientPet }
  }

  function normalizeCommitInput(input) {
    const eventId = text(input && input.eventId, 96)
    const petId = text(input && input.petId, 64)
    if (!eventId) throw codedError('EVENT_ID_REQUIRED')
    if (!petId) throw codedError('PET_ID_REQUIRED')
    let skillKey = null
    if (input.manual) {
      skillKey = text(input.manualSkillKey, 20)
      if (!SKILL_KEYS.has(skillKey)) throw codedError('MANUAL_SKILL_REQUIRED')
    }
    return {
      eventId,
      petId,
      analysisId: text(input.analysisId, 96),
      manual: input.manual === true,
      skillKey,
      mediaFileID: text(input.mediaFileID, 512),
      thumbFileID: text(input.thumbFileID, 512)
    }
  }

  return {
    createPet,
    analyze,
    assertSceneAccess,
    updateVisibility,
    normalizeCommitInput
  }
}

module.exports = {
  createApplication,
  ownsFile,
  normalizePersonality,
  SKILLS
}

