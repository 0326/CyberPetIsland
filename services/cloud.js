// services/cloud.js —— 云开发数据层（云数据库 / 云存储 / 云函数封装）
const db = wx.cloud.database()
const _ = db.command
const CLOUD_FUNC = 'analyze-behavior'

// 调用云函数
function callCloud(action, data) {
  return wx.cloud
    .callFunction({ name: CLOUD_FUNC, data: Object.assign({ action }, data || {}) })
    .then(r => r.result)
}

// 获取当前用户 openid（首次调用会触发云函数 setup，自动创建数据库集合）
let openidPromise = null
function ensureOpenid() {
  const app = getApp()
  if (app.globalData.openid) return Promise.resolve(app.globalData.openid)
  if (!openidPromise) {
    openidPromise = callCloud('setup').then(res => {
      if (!res || !res.ok || !res.openid) {
        openidPromise = null
        throw new Error(res && res.error ? res.error : '无法获取用户身份')
      }
      app.globalData.openid = res.openid
      return res.openid
    }).catch(err => {
      openidPromise = null
      throw friendlyError(err)
    })
  }
  return openidPromise
}

// 将底层错误转为可读提示
function friendlyError(err) {
  const msg = (err && (err.errMsg || err.message)) || ''
  if (msg.indexOf('not found') >= 0 || msg.indexOf('no such function') >= 0 || msg.indexOf('FUNCTION_NOT_FOUND') >= 0) {
    return new Error('云函数未部署：请在开发者工具中右键 cloudfunctions/analyze-behavior，选择「上传并部署：云端安装依赖」')
  }
  if (msg.indexOf('env') >= 0 && msg.indexOf('invalid') >= 0) {
    return new Error('云环境无效：请先在开发者工具中开通云开发')
  }
  return new Error(msg ? '云服务暂不可用：' + msg : '云服务暂不可用')
}

// 上传媒体到云存储
function uploadMedia(filePath, folder) {
  const ext = (filePath.match(/\.\w+$/) || ['.jpg'])[0]
  const cloudPath = `${folder}/${Date.now()}-${Math.floor(Math.random() * 100000)}${ext}`
  return wx.cloud.uploadFile({ cloudPath, filePath }).then(r => r.fileID)
}

/* ---------- 宠物（pets 集合） ---------- */

function getMyPet() {
  return ensureOpenid()
    .then(openid => db.collection('pets').where({ _openid: openid }).orderBy('createdAt', 'desc').limit(1).get())
    .then(res => {
      const pet = res.data.length ? res.data[0] : null
      getApp().globalData.pet = pet
      return pet
    })
}

// 创建宠物档案：本地照片上传云存储后写入 pets
function createPet(info) {
  const photos = info.localPhotos || []
  return Promise.all(photos.map(p => uploadMedia(p, 'pets'))).then(fileIDs => {
    const doc = Object.assign({}, info, {
      photos: fileIDs,
      avatar: fileIDs.length ? fileIDs[0] : '',
      memories: 0,
      createdAt: Date.now()
    })
    delete doc.localPhotos
    return db.collection('pets').add({ data: doc }).then(r => {
      const pet = Object.assign({ _id: r._id }, doc)
      getApp().globalData.pet = pet
      return pet
    })
  })
}

function updatePet(petId, update) {
  return db.collection('pets').doc(petId).update({ data: update })
}

/* ---------- 现实行为同步（syncs 集合） ---------- */

function addSync(record) {
  return db.collection('syncs').add({ data: Object.assign({ createdAt: Date.now() }, record) })
}

function getRecentSyncs(limit) {
  return ensureOpenid()
    .then(openid => db.collection('syncs').where({ _openid: openid }).orderBy('createdAt', 'desc').limit(limit || 3).get())
    .then(res => res.data)
}

/* ---------- 今日故事（stories 集合） ---------- */

function addStory(story) {
  return db.collection('stories').add({ data: Object.assign({ createdAt: Date.now() }, story) })
}

function getMyStories(limit) {
  return ensureOpenid()
    .then(openid => db.collection('stories').where({ _openid: openid }).orderBy('createdAt', 'desc').limit(limit || 10).get())
    .then(res => res.data)
}

/* ---------- 宠友关系（friends 集合） ---------- */

function getMyFriends() {
  return ensureOpenid()
    .then(openid => db.collection('friends').where({ _openid: openid }).orderBy('intimacy', 'desc').limit(20).get())
    .then(res => res.data)
}

function getFriendByPetId(friendPetId) {
  return ensureOpenid()
    .then(openid => db.collection('friends').where({ _openid: openid, friendPetId }).limit(1).get())
    .then(res => (res.data.length ? res.data[0] : null))
}

// Pet Agent 自主相遇：首次遇见建立「刚认识」，再次同行亲密度成长
const constants = require('../utils/constants.js')

function meetFriend(pet, otherPet, areaName) {
  return getFriendByPetId(otherPet.petId).then(existed => {
    if (existed) {
      const intimacy = Math.min(100, (existed.intimacy || 0) + 5)
      const memory = { emoji: '🐾', name: areaName + '同行' }
      return db.collection('friends').doc(existed._id).update({
        data: {
          intimacy,
          relation: constants.relationOf(intimacy),
          sharedMemories: _.push([memory]),
          lastArea: areaName,
          updatedAt: Date.now()
        }
      }).then(() => Object.assign({}, existed, { intimacy, relation: constants.relationOf(intimacy) }))
    }
    const doc = {
      petId: pet.petId,
      friendPetId: otherPet.petId,
      friendPetName: otherPet.name,
      friendAvatar: otherPet.avatar || '',
      friendSpecies: otherPet.species || '其他',
      relation: '刚认识',
      intimacy: 5,
      sharedMemories: [{ emoji: '🐾', name: areaName + '初遇' }],
      lastArea: areaName,
      firstMetAt: Date.now(),
      updatedAt: Date.now()
    }
    return db.collection('friends').add({ data: doc }).then(r => Object.assign({ _id: r._id }, doc))
  })
}

/* ---------- 其他用户的宠物（自主社交对象，来自真实用户） ---------- */
// 跨用户读取走云函数（管理员权限），无需修改集合权限
function getOtherPets(limit) {
  return ensureOpenid()
    .then(() => callCloud('getOtherPets', { limit: limit || 2 }))
    .then(res => {
      if (!res || !res.ok) throw new Error(res && res.error ? res.error : '获取其他宠物失败')
      return res.pets || []
    })
    .catch(err => {
      throw friendlyError(err)
    })
}

module.exports = {
  callCloud,
  ensureOpenid,
  uploadMedia,
  getMyPet,
  createPet,
  updatePet,
  addSync,
  getRecentSyncs,
  addStory,
  getMyStories,
  getMyFriends,
  getFriendByPetId,
  meetFriend,
  getOtherPets
}
