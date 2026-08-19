'use strict'

const CLOUD_FUNC = 'analyze-behavior'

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
  AI_PARSE_FAILED: 'AI 暂时没有识别出来，请手动确认行为'
}

function serviceError(result) {
  const code = result && result.error || 'CLOUD_ERROR'
  const value = new Error(ERROR_MESSAGES[code] || result && result.message || '云服务暂不可用，请稍后重试')
  value.code = code
  return value
}

function friendlyError(value) {
  if (value && value.code) return value
  const message = value && (value.errMsg || value.message) || ''
  if (/not found|no such function|FUNCTION_NOT_FOUND/i.test(message)) {
    return new Error('云函数未部署：请上传并部署 cloudfunctions/analyze-behavior（云端安装依赖）')
  }
  if (/invalid.*env|env.*invalid/i.test(message)) return new Error('云环境无效，请先开通并选择云开发环境')
  return new Error(message ? `云服务暂不可用：${message}` : '云服务暂不可用，请稍后重试')
}

function callCloud(action, data) {
  return wx.cloud.callFunction({
    name: CLOUD_FUNC,
    data: Object.assign({ action }, data || {})
  }).then(response => {
    const result = response && response.result
    if (!result || result.ok !== true) throw serviceError(result)
    return result
  }).catch(value => {
    throw friendlyError(value)
  })
}

let readyPromise = null
function ensureReady() {
  if (!readyPromise) {
    readyPromise = callCloud('setup').catch(value => {
      readyPromise = null
      throw value
    })
  }
  return readyPromise
}

function extensionOf(filePath) {
  const match = typeof filePath === 'string' && filePath.match(/\.(jpg|jpeg|png|webp|mp4|mov)(?:\?.*)?$/i)
  return match ? `.${match[1].toLowerCase()}` : '.jpg'
}

async function uploadMedia(filePath, folder) {
  const prepared = await callCloud('prepareUpload', { folder, extension: extensionOf(filePath) })
  const result = await wx.cloud.uploadFile({ cloudPath: prepared.cloudPath, filePath })
  return result.fileID
}

function deleteMedia(fileIDs) {
  const list = (fileIDs || []).filter(Boolean)
  if (!list.length) return Promise.resolve({ ok: true, deleted: 0 })
  return callCloud('deleteMedia', { fileIDs: list }).catch(() => ({ ok: false, deleted: 0 }))
}

async function resolveFileURLs(fileIDs) {
  const unique = [...new Set((fileIDs || []).filter(value => typeof value === 'string' && value.startsWith('cloud://')))]
  if (!unique.length) return {}
  try {
    const response = await wx.cloud.getTempFileURL({ fileList: unique })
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
  copy.avatarFileID = pet.avatar || ''
  copy.digitalAvatarFileID = pet.digitalAvatar || ''
  copy.avatar = urls[pet.avatar] || pet.avatar || ''
  copy.digitalAvatar = urls[pet.digitalAvatar] || pet.digitalAvatar || ''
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
  await ensureReady()
  const result = await callCloud('getMyPet')
  const pet = await decoratePet(result.pet)
  getApp().globalData.pet = pet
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
    const result = await callCloud('createPet', payload)
    const pet = await decoratePet(result.pet)
    getApp().globalData.pet = pet
    return pet
  } catch (value) {
    await deleteMedia(uploaded)
    throw value
  }
}

async function updatePetVisibility(petId, publicProfile) {
  const result = await callCloud('updatePetVisibility', { petId, publicProfile: publicProfile === true })
  const pet = await decoratePet(result.pet)
  if (pet) getApp().globalData.pet = pet
  return pet
}

function analyzeBehavior(payload) {
  return callCloud('analyze', payload)
}

async function generateAvatar(petId) {
  const result = await callCloud('generateAvatar', { petId })
  const pet = await decoratePet(result.pet)
  if (pet) getApp().globalData.pet = pet
  return pet
}

async function commitSync(payload) {
  const result = await callCloud('commitSync', payload)
  const pet = await decoratePet(result.pet)
  if (pet) getApp().globalData.pet = pet
  return Object.assign({}, result, { pet })
}

function getRecentSyncs(limit) {
  return callCloud('getRecentSyncs', { limit: limit || 3 }).then(result => decorateSyncs(result.syncs || []))
}

function getTodayStory(petId) {
  return callCloud('getTodayStory', { petId }).then(result => result.story || null)
}

function getMyStories(limit) {
  return getMyPet().then(pet => {
    if (!pet) return []
    return getTodayStory(pet.petId).then(story => story ? [story].slice(0, limit || 1) : [])
  })
}

async function getMyFriends() {
  const result = await callCloud('getFriends')
  const friends = result.friends || []
  const urls = await resolveFileURLs(friends.map(item => item.friendAvatar))
  return friends.map(item => Object.assign({}, item, {
    friendAvatarFileID: item.friendAvatar || '',
    friendAvatar: urls[item.friendAvatar] || item.friendAvatar || ''
  }))
}

async function getIslandOverview() {
  const result = await callCloud('getIslandOverview')
  const pet = await decoratePet(result.pet)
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
  return callCloud('enterScene', { petId, areaKey })
}

function runAgentTick() {
  return callCloud('runAgentTick')
}

module.exports = {
  callCloud,
  ensureReady,
  uploadMedia,
  deleteMedia,
  resolveFileURLs,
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
