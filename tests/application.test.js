const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const subjectPath = path.join(__dirname, '..', 'cloudfunctions', 'analyze-behavior', 'application.js')
const subject = fs.existsSync(subjectPath) ? require(subjectPath) : {}

function makeApp(overrides) {
  assert.equal(typeof subject.createApplication, 'function')
  const calls = []
  const repo = Object.assign({
    getPetByPetId: async (openid, petId) => ({ _id: 'pet-doc', _openid: openid, petId, name: '豆包', species: '猫', skills: [] }),
    createPet: async doc => { calls.push(['createPet', doc]); return Object.assign({ _id: 'pet-doc' }, doc) },
    saveAnalysis: async doc => { calls.push(['saveAnalysis', doc]); return 'analysis-1' },
    reserveAIUsage: async () => true
  }, overrides && overrides.repo)
  const ai = Object.assign({
    analyze: async () => ({ behavior: '游泳', confidence: 94 }),
    story: async () => ({ items: [], quote: '' })
  }, overrides && overrides.ai)
  return {
    calls,
    app: subject.createApplication({
      repo,
      ai,
      now: () => 1787155200000,
      entropy: () => 'a1b2c3d4'
    })
  }
}

test('createPet ignores client ownership and Pet ID fields', async () => {
  const { app, calls } = makeApp()
  const result = await app.createPet('owner-1', {
    petId: 'CPI-FORGED',
    _openid: 'attacker',
    name: ' 豆包 ',
    species: '猫',
    photos: ['cloud://env.123/users/owner-1/pets/a.jpg'],
    publicProfile: false,
    personality: { curious: 70 },
    skills: [{ key: 'swim', level: 99, locked: false }]
  })
  assert.equal(result.ok, true)
  assert.equal(result.pet._openid, undefined)
  const saved = calls[0][1]
  assert.equal(saved._openid, 'owner-1')
  assert.notEqual(saved.petId, 'CPI-FORGED')
  assert.equal(saved.name, '豆包')
  assert.deepEqual(saved.skills.map(item => item.level), [0, 0, 0, 0])
})

test('profile visibility can only update a pet resolved for the caller', async () => {
  const updates = []
  const { app } = makeApp({ repo: {
    updatePet: async (id, patch) => { updates.push([id, patch]); return Object.assign({ _id: id, _openid: 'owner-1', petId: 'CPI-ABC' }, patch) }
  } })
  const result = await app.updateVisibility('owner-1', { petId: 'CPI-ABC', publicProfile: true })
  assert.equal(result.pet.publicProfile, true)
  assert.equal(result.pet._openid, undefined)
  assert.deepEqual(updates[0], ['pet-doc', { publicProfile: true, updatedAt: 1787155200000 }])
})

test('createPet rejects a photo outside the caller upload prefix', async () => {
  const { app } = makeApp()
  await assert.rejects(() => app.createPet('owner-1', {
    name: '豆包',
    species: '猫',
    photos: ['cloud://env.123/users/owner-2/pets/a.jpg']
  }), /MEDIA_NOT_OWNED/)
})

test('analyze verifies the pet and media owner before calling AI', async () => {
  let aiCalls = 0
  const { app } = makeApp({ ai: { analyze: async () => { aiCalls += 1; return { behavior: '游泳', confidence: 94 } } } })
  await assert.rejects(() => app.analyze('owner-1', {
    petId: 'CPI-ABC',
    mediaFileID: 'cloud://env.123/users/owner-2/syncs/a.jpg',
    mediaType: 'image'
  }), /MEDIA_NOT_OWNED/)
  assert.equal(aiCalls, 0)
})

test('analyze persists the normalized result and returns an analysis ID', async () => {
  const { app, calls } = makeApp()
  const result = await app.analyze('owner-1', {
    petId: 'CPI-ABC',
    mediaFileID: 'cloud://env.123/users/owner-1/syncs/a.jpg',
    mediaType: 'image'
  })
  assert.equal(result.ok, true)
  assert.equal(result.analysisId, 'analysis-1')
  assert.equal(result.skillKey, 'swim')
  assert.equal(calls.at(-1)[0], 'saveAnalysis')
})

test('enterScene enforces skill access instead of trusting route data', async () => {
  const { app } = makeApp({
    repo: {
      getPetByPetId: async openid => ({ _id: 'pet-doc', _openid: openid, petId: 'CPI-ABC', skills: [{ key: 'swim', level: 0, locked: true }] })
    }
  })
  await assert.rejects(() => app.assertSceneAccess('owner-1', { petId: 'CPI-ABC', areaKey: 'bay' }), /AREA_LOCKED/)
})

test('manual commit requires an explicit supported skill', async () => {
  const { app } = makeApp()
  assert.throws(() => app.normalizeCommitInput({ eventId: 'sync-1', petId: 'CPI-ABC', manual: true }), /MANUAL_SKILL_REQUIRED/)
  assert.equal(app.normalizeCommitInput({ eventId: 'sync-1', petId: 'CPI-ABC', manual: true, manualSkillKey: 'run' }).skillKey, 'run')
})
