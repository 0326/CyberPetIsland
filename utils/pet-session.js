'use strict'

const STORAGE_KEY = 'cyberpet.currentPet.v1'

function read() {
  try {
    return wx.getStorageSync(STORAGE_KEY) || null
  } catch (value) {
    return null
  }
}

function write(pet) {
  try {
    if (pet) wx.setStorageSync(STORAGE_KEY, pet)
    else wx.removeStorageSync(STORAGE_KEY)
  } catch (value) {
    // 内存中的宠物仍可继续使用；存储异常不应阻断页面流程。
  }
  return pet || null
}

module.exports = { STORAGE_KEY, read, write }
