'use strict'

function canConfirmSync(state) {
  if (state && state.aiResult && state.aiResult.behavior) return true
  return !!(state && state.manualMode && state.manualSkillKey)
}

function pickCurrentArea(areas, lastAreaKey) {
  const list = Array.isArray(areas) ? areas : []
  const persisted = list.find(area => area.key === lastAreaKey && area.unlocked)
  if (persisted) return persisted
  return list.find(area => area.key === 'town' && area.unlocked) || list.find(area => area.unlocked) || null
}

function stableHash(value) {
  let hash = 2166136261
  const source = String(value)
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36)
}

function createClientEventId(petId, timestamp, mediaName) {
  return `sync-${stableHash(`${petId}|${timestamp}|${mediaName}`)}-${Number(timestamp).toString(36)}`
}

function navigationMetrics(statusBarHeight, capsule) {
  const status = Number(statusBarHeight) || 20
  const content = capsule && Number.isFinite(Number(capsule.top)) && Number.isFinite(Number(capsule.height))
    ? Math.max(40, (Number(capsule.top) - status) * 2 + Number(capsule.height))
    : 44
  return { statusBarHeight: status, navContentHeight: content, navBarHeight: status + content }
}

module.exports = {
  canConfirmSync,
  pickCurrentArea,
  createClientEventId,
  navigationMetrics
}
