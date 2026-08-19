const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const subjectPath = path.join(__dirname, '..', 'utils', 'domain.js')
const domain = fs.existsSync(subjectPath) ? require(subjectPath) : {}

test('manual sync requires an explicit behavior selection', () => {
  assert.equal(typeof domain.canConfirmSync, 'function')
  assert.equal(domain.canConfirmSync({ aiResult: null, manualMode: true, manualSkillKey: '' }), false)
  assert.equal(domain.canConfirmSync({ aiResult: null, manualMode: true, manualSkillKey: 'run' }), true)
  assert.equal(domain.canConfirmSync({ aiResult: { behavior: '睡觉' }, manualMode: false, manualSkillKey: '' }), true)
})

test('current area honors the persisted last area when it remains unlocked', () => {
  assert.equal(typeof domain.pickCurrentArea, 'function')
  const areas = [
    { key: 'town', unlocked: true },
    { key: 'grass', unlocked: true },
    { key: 'bay', unlocked: true }
  ]
  assert.equal(domain.pickCurrentArea(areas, 'bay').key, 'bay')
  assert.equal(domain.pickCurrentArea(areas, 'forest').key, 'town')
})

test('a local event ID remains stable for retries but unique for a new upload', () => {
  assert.equal(typeof domain.createClientEventId, 'function')
  const first = domain.createClientEventId('CPI-ABC', 1234, 'video.mp4')
  const retry = domain.createClientEventId('CPI-ABC', 1234, 'video.mp4')
  const next = domain.createClientEventId('CPI-ABC', 1235, 'video.mp4')
  assert.equal(first, retry)
  assert.notEqual(first, next)
})

test('navigation metrics include both status bar and custom bar content', () => {
  assert.equal(typeof domain.navigationMetrics, 'function')
  assert.deepEqual(domain.navigationMetrics(24, { top: 28, height: 32 }), {
    statusBarHeight: 24,
    navContentHeight: 40,
    navBarHeight: 64
  })
  assert.deepEqual(domain.navigationMetrics(20, null), {
    statusBarHeight: 20,
    navContentHeight: 44,
    navBarHeight: 64
  })
})
