'use strict'

const petSession = require('../utils/pet-session.js')

const CLOUD_FUNCTIONS = {
  profile: 'pet-profile',
  avatar: 'avatar-generation',
  behavior: 'behavior-analysis',
  island: 'island-agent',
  story: 'story-service'
}
const DEFAULT_DIGITAL_AVATAR = '/assets/illustrations/cyber-cat.png'

function rememberPet(pet) {
  const app = typeof getApp === 'function' ? getApp() : null
  if (app && app.globalData) app.globalData.pet = pet || null
  return petSession.write(pet)
}

function getCachedPet() {
  const app = typeof getApp === 'function' ? getApp() : null
  return app && app.globalData && app.globalData.pet || petSession.read()
}

const ERROR_MESSAGES = {
  UNAUTHENTICATED: '用户身份校验失败，请重新进入小程序',
  NAME_REQUIRED: '请填写宠物名称',
  INVALID_SPECIES: '请选择支持的宠物物种',
  PHOTO_REQUIRED: '请至少上传一张宠物照片',
  INVALID_PET_ID: '宠物身份信息无效，请重新进入',
  EVENT_ID_REQUIRED: '同步记录无效，请重新选择媒体',
  PET_NOT_FOUND: '请先创建宠物档案',
  AREA_LOCKED: '现实能力尚未解锁，先完成对应挑战吧',
  MEDIA_NOT_OWNED: '媒体文件校验失败，请重新上传',
  INVALID_MEDIA: '媒体格式无效，请重新选择',
  ANALYSIS_REQUIRED: '请先完成行为识别',
  INVALID_ANALYSIS: '识别结果已失效，请重新分析',
  ANALYSIS_EXPIRED: '识别结果已过期，请重新分析',
  MANUAL_SKILL_REQUIRED: '请选择本次现实行为',
  RATE_LIMITED: '操作太频繁，请稍后再试',
  AI_PARSE_FAILED: 'AI 暂时没有识别出来，请手动确认行为',
  MEDIA_UNAVAILABLE: '宠物照片暂时无法读取，请稍后重试',
  AVATAR_GENERATION_FAILED: '数字形象生成失败，档案已保留，可稍后重试',
  AVATAR_DOWNLOAD_FAILED: '数字形象生成结果暂时无法保存，可稍后重试',
  UNKNOWN_ACTION: '云服务操作无效，请重新进入小程序'
}

function serviceError(result) {
  const code = result && result.error || 'CLOUD_ERROR'
  const value = new Error(ERROR_MESSAGES[code] || result && result.message || '云服务暂不可用，请稍后重试')
  value.code = code
  return value
}

function friendlyError(value) {
  if (value && value.code) return value
  if (value && value.isTimeout) return value
  const message = value && (value.errMsg || value.message) || ''
  if (/not found|no such function|FUNCTION_NOT_FOUND/i.test(message)) {
    return new Error('云函数未部署：请上传并部署对应业务云函数（云端安装依赖）')
  }
  if (/invalid.*env|env.*invalid/i.test(message)) return new Error('云环境无效，请先开通并选择云开发环境')
  return new Error(message ? `云服务暂不可用：${message}` : '云服务暂不可用，请稍后重试')
}

function functionForAction(action) {
  if (action === 'generateAvatar') return CLOUD_FUNCTIONS.avatar
  if (action === 'analyze') return CLOUD_FUNCTIONS.behavior
  if (['commitSync', 'getRecentSyncs', 'getFriends', 'getIslandOverview', 'enterScene', 'runAgentTick'].includes(action)) return CLOUD_FUNCTIONS.island
  if (action === 'getTodayStory') return CLOUD_FUNCTIONS.story
  return CLOUD_FUNCTIONS.profile
}

// 客户端等待上限（毫秒）：云函数可能仍在云端继续执行，但页面绝不无限等待。
const DEFAULT_TIMEOUT = 15000
const REQUEST_TIMEOUTS = {
  generateAvatar: 60000
}

function withTimeout(task, timeout, message) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const value = new Error(message)
      value.isTimeout = true
      reject(value)
    }, timeout)
    task.then(value => {
      clearTimeout(timer)
      resolve(value)
    }, value => {
      clearTimeout(timer)
      reject(value)
    })
  })
}

function callCloud(action, data, functionName) {
  return withTimeout(
    wx.cloud.callFunction({
      name: functionName || functionForAction(action),
      data: Object.assign({ action }, data || {})
    }),
    REQUEST_TIMEOUTS[action] || DEFAULT_TIMEOUT,
    '云服务响应超时，请稍后重试'
  ).then(response => {
    const result = response && response.result
    if (!result || result.ok !== true) throw serviceError(result)
    return result
  }).catch(value => {
    throw friendlyError(value)
  })
}

function extensionOf(filePath) {
  const match = typeof filePath === 'string' && filePath.match(/\.(jpg|jpeg|png|webp|mp4|mov)(?:\?.*)?$/i)
  return match ? `.${match[1].toLowerCase()}` : '.jpg'
}

async function uploadMedia(filePath, folder) {
  const prepared = await callCloud('prepareUpload', { folder, extension: extensionOf(filePath) }, CLOUD_FUNCTIONS.profile)
  const result = await withTimeout(
    wx.cloud.uploadFile({ cloudPath: prepared.cloudPath, filePath }),
    120000,
    '媒体上传超时，请检查网络后重试'
  )
  return result.fileID
}

function deleteMedia(fileIDs) {
  const list = (fileIDs || []).filter(Boolean)
  if (!list.length) return Promise.resolve({ ok: true, deleted: 0 })
  return callCloud('deleteMedia', { fileIDs: list }, CLOUD_FUNCTIONS.profile).catch(() => ({ ok: false, deleted: 0 }))
}

async function resolveFileURLs(fileIDs) {
  const unique = [...new Set((fileIDs || []).filter(value => typeof value === 'string' && value.startsWith('cloud://')))]
  if (!unique.length) return {}
  try {
    const response = await withTimeout(wx.cloud.getTempFileURL({ fileList: unique }), 10000, '获取临时链接超时')
    return (response.fileList || []).reduce((map, item) => {
      if (item.status === 0 && item.tempFileURL) map[item.fileID] = item.tempFileURL
      return map
    }, {})
  } catch (value) {
    return {}
  }
}

async function decoratePet(pet) {
  if (!pet) return null
  const copy = Object.assign({}, pet)
  const photos = (pet.photos || []).filter(Boolean)
  const urls = await resolveFileURLs([pet.avatar, pet.digitalAvatar].concat(photos))
  const firstPhoto = photos[0] || ''
  copy.avatarFileID = pet.avatar || ''
  copy.digitalAvatarFileID = pet.digitalAvatar || ''
  copy.avatar = urls[pet.avatar] || pet.avatar || urls[firstPhoto] || firstPhoto || ''
  copy.digitalAvatar = urls[pet.digitalAvatar] || pet.digitalAvatar || DEFAULT_DIGITAL_AVATAR
  copy.photoFileIDs = photos
  copy.photos = photos.map(fileID => urls[fileID] || fileID)
  return copy
}

async function decorateSyncs(syncs) {
  const list = syncs || []
  const urls = await resolveFileURLs(list.map(item => item.thumbFileID))
  return list.map(item => Object.assign({}, item, {
    thumbFileURL: urls[item.thumbFileID] || item.thumbFileID || ''
  }))
}

async function getMyPet() {
  const result = await callCloud('getMyPet', null, CLOUD_FUNCTIONS.profile)
  const pet = await decoratePet(result.pet)
  rememberPet(pet)
  return pet
}

async function createPet(info) {
  const localPhotos = (info.localPhotos || []).filter(Boolean)
  const uploaded = []
  try {
    for (const localPath of localPhotos) uploaded.push(await uploadMedia(localPath, 'pets'))
    const payload = Object.assign({}, info, { photos: uploaded })
    delete payload.localPhotos
    delete payload.petId
    delete payload.skills
    delete payload.status
    delete payload.memories
    delete payload.digitalLifeDays
    const result = await callCloud('createPet', payload, CLOUD_FUNCTIONS.profile)
    const pet = await decoratePet(result.pet)
    rememberPet(pet)
    return pet
  } catch (value) {
    // 云函数可能已经写入 pets，但响应在网络超时后才丢失；先用上传文件反查，避免删除仍被档案引用的照片。
    try {
      const recovered = await getMyPet()
      const matchesRequest = recovered && recovered.name === info.name && recovered.species === info.species
        && (recovered.photoFileIDs || []).some(fileID => uploaded.includes(fileID))
      if (matchesRequest) return recovered
    } catch (recoveryError) {
      // 保留原始错误，下面继续清理本次未被 pets 引用的上传文件。
    }
    await deleteMedia(uploaded)
    throw value
  }
}

async function updatePetVisibility(petId, publicProfile) {
  const result = await callCloud('updatePetVisibility', { petId, publicProfile: publicProfile === true }, CLOUD_FUNCTIONS.profile)
  const pet = await decoratePet(result.pet)
  if (pet) rememberPet(pet)
  return pet
}

function analyzeBehavior(payload) {
  return callCloud('analyze', payload, CLOUD_FUNCTIONS.behavior)
}

async function generateAvatar(petId) {
  const result = await callCloud('generateAvatar', { petId }, CLOUD_FUNCTIONS.avatar)
  const pet = await decoratePet(result.pet)
  if (pet) rememberPet(pet)
  return pet
}

async function commitSync(payload) {
  const result = await callCloud('commitSync', payload, CLOUD_FUNCTIONS.island)
  const pet = await decoratePet(result.pet)
  if (pet) rememberPet(pet)
  return Object.assign({}, result, { pet })
}

function getRecentSyncs(limit) {
  return callCloud('getRecentSyncs', { limit: limit || 3 }, CLOUD_FUNCTIONS.island).then(result => decorateSyncs(result.syncs || []))
}

function getTodayStory(petId) {
  return callCloud('getTodayStory', { petId }, CLOUD_FUNCTIONS.story).then(result => result.story || null)
}

function getMyStories(limit) {
  return getMyPet().then(pet => {
    if (!pet) return []
    return getTodayStory(pet.petId).then(story => story ? [story].slice(0, limit || 1) : [])
  })
}

async function getMyFriends() {
  const result = await callCloud('getFriends', null, CLOUD_FUNCTIONS.island)
  const friends = result.friends || []
  const urls = await resolveFileURLs(friends.map(item => item.friendAvatar))
  return friends.map(item => Object.assign({}, item, {
    friendAvatarFileID: item.friendAvatar || '',
    friendAvatar: urls[item.friendAvatar] || item.friendAvatar || ''
  }))
}

async function getIslandOverview() {
  const result = await callCloud('getIslandOverview', null, CLOUD_FUNCTIONS.island)
  const pet = await decoratePet(result.pet)
  if (pet) rememberPet(pet)
  const others = result.otherPets || []
  const friends = result.friends || []
  const urls = await resolveFileURLs(others.map(item => item.avatar).concat(friends.map(item => item.friendAvatar)))
  return Object.assign({}, result, {
    pet,
    otherPets: others.map(item => Object.assign({}, item, {
      avatarFileID: item.avatar || '',
      avatar: urls[item.avatar] || item.avatar || ''
    })),
    friends: friends.map(item => Object.assign({}, item, {
      friendAvatarFileID: item.friendAvatar || '',
      friendAvatar: urls[item.friendAvatar] || item.friendAvatar || ''
    }))
  })
}

function enterScene(petId, areaKey) {
  return callCloud('enterScene', { petId, areaKey }, CLOUD_FUNCTIONS.island)
}

function runAgentTick() {
  return callCloud('runAgentTick', null, CLOUD_FUNCTIONS.island)
}

module.exports = {
  callCloud,
  uploadMedia,
  deleteMedia,
  resolveFileURLs,
  getCachedPet,
  getMyPet,
  createPet,
  updatePetVisibility,
  generateAvatar,
  analyzeBehavior,
  commitSync,
  getRecentSyncs,
  getTodayStory,
  getMyStories,
  getMyFriends,
  getIslandOverview,
  enterScene,
  runAgentTick
}
