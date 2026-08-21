const test = require('node:test')
const assert = require('node:assert/strict')

test('pet session persists, reads and clears the latest pet safely', () => {
  const storage = new Map()
  global.wx = {
    getStorageSync(key) { return storage.get(key) },
    setStorageSync(key, value) { storage.set(key, value) },
    removeStorageSync(key) { storage.delete(key) }
  }

  const session = require('../utils/pet-session.js')
  const pet = { petId: 'pet-1', name: '豆包' }

  assert.equal(session.read(), null)
  assert.deepEqual(session.write(pet), pet)
  assert.deepEqual(session.read(), pet)
  assert.equal(session.write(null), null)
  assert.equal(session.read(), null)

  delete global.wx
})

test('pet session tolerates storage failures', () => {
  global.wx = {
    getStorageSync() { throw new Error('unavailable') },
    setStorageSync() { throw new Error('unavailable') },
    removeStorageSync() { throw new Error('unavailable') }
  }

  const session = require('../utils/pet-session.js')
  assert.equal(session.read(), null)
  assert.deepEqual(session.write({ petId: 'pet-2' }), { petId: 'pet-2' })
  assert.equal(session.write(null), null)

  delete global.wx
})
