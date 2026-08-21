const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const subjectPath = path.join(__dirname, '..', 'cloudfunctions', 'behavior-analysis', 'domain.js')
const domain = fs.existsSync(subjectPath) ? require(subjectPath) : {}

test('parses JSON even when the model wraps it in a markdown fence', () => {
  assert.equal(typeof domain.parseModelJSON, 'function')
  assert.deepEqual(
    domain.parseModelJSON('```json\n{"behavior":"游泳","confidence":94}\n```'),
    { behavior: '游泳', confidence: 94 }
  )
})

test('normalizes only supported behavior results and clamps confidence', () => {
  assert.equal(typeof domain.normalizeBehaviorResult, 'function')
  assert.deepEqual(domain.normalizeBehaviorResult({ behavior: '飞盘', confidence: 120 }), {
    behavior: '飞盘',
    confidence: 100,
    skillKey: 'frisbee'
  })
  assert.throws(() => domain.normalizeBehaviorResult({ behavior: '攻击', confidence: 80 }), /INVALID_BEHAVIOR/)
})

test('validates paid AI inputs before a model call', () => {
  assert.equal(typeof domain.validateAnalyzeInput, 'function')
  assert.deepEqual(domain.validateAnalyzeInput({
    mediaFileID: 'cloud://env.123/syncs/openid/file.jpg',
    petId: 'CPI-ABC123',
    mediaType: 'image'
  }), {
    mediaFileID: 'cloud://env.123/syncs/openid/file.jpg',
    petId: 'CPI-ABC123',
    mediaType: 'image'
  })
  assert.throws(() => domain.validateAnalyzeInput({ mediaFileID: 'https://evil.test/a.jpg', petId: 'x' }), /INVALID_MEDIA/)
})

test('computes a Shanghai calendar-day range and digital life days', () => {
  assert.equal(typeof domain.dayRange, 'function')
  assert.equal(typeof domain.digitalLifeDays, 'function')
  const now = Date.parse('2026-08-20T16:30:00.000Z') // 2026-08-21 00:30 in Shanghai
  assert.deepEqual(domain.dayRange(now), {
    start: Date.parse('2026-08-20T16:00:00.000Z'),
    end: Date.parse('2026-08-21T16:00:00.000Z')
  })
  assert.equal(domain.digitalLifeDays(Date.parse('2026-08-19T15:59:00.000Z'), now), 3)
})

test('server area access cannot be bypassed by a route parameter', () => {
  assert.equal(typeof domain.canAccessArea, 'function')
  const skills = [{ key: 'run', level: 1, locked: false }, { key: 'swim', level: 0, locked: true }]
  assert.equal(domain.canAccessArea(skills, 'town'), true)
  assert.equal(domain.canAccessArea(skills, 'grass'), true)
  assert.equal(domain.canAccessArea(skills, 'bay'), false)
  assert.equal(domain.canAccessArea(skills, 'unknown'), false)
})

test('agent event IDs are stable per pet and time slot and change across slots', () => {
  assert.equal(typeof domain.agentEventId, 'function')
  const first = domain.agentEventId('CPI-ABC123', 'bay', Date.parse('2026-08-20T01:00:00Z'))
  const retry = domain.agentEventId('CPI-ABC123', 'bay', Date.parse('2026-08-20T02:59:59Z'))
  const next = domain.agentEventId('CPI-ABC123', 'bay', Date.parse('2026-08-20T07:00:00Z'))
  assert.equal(first, retry)
  assert.notEqual(first, next)
})

test('sync progression is idempotent for the same event ID', () => {
  assert.equal(typeof domain.planSyncProgress, 'function')
  const pet = {
    skills: [{ key: 'swim', name: '游泳', level: 0, locked: true }],
    memories: 0,
    appliedEventIds: []
  }
  const first = domain.planSyncProgress(pet, { eventId: 'sync-1', skillKey: 'swim' })
  assert.equal(first.duplicate, false)
  assert.equal(first.pet.skills[0].level, 1)
  assert.equal(first.pet.memories, 1)
  const retry = domain.planSyncProgress(first.pet, { eventId: 'sync-1', skillKey: 'swim' })
  assert.equal(retry.duplicate, true)
  assert.equal(retry.pet.skills[0].level, 1)
  assert.equal(retry.pet.memories, 1)
})

test('pet IDs are collision-resistant display IDs, not four random digits', () => {
  assert.equal(typeof domain.createPetId, 'function')
  const id = domain.createPetId('openid-abc', 1787155200000, 'a1b2c3d4')
  assert.match(id, /^CPI-[A-Z0-9]{10,}$/)
})

test('a cached story becomes stale when a newer event arrives', () => {
  const cached = { sourceEventCount: 1, sourceLatestEventAt: 100 }
  assert.equal(domain.isStoryFresh(cached, [{ createdAt: 100 }]), true)
  assert.equal(domain.isStoryFresh(cached, [{ createdAt: 200 }, { createdAt: 100 }]), false)
  assert.equal(domain.isStoryFresh(null, []), false)
})
