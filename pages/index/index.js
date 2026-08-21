  // pages/index/index.js —— 我的宠物首页（数据来自云数据库）
const service = require('../../services/cloud.js')
const constants = require('../../utils/constants.js')
const util = require('../../utils/util.js')

Page({
  data: {
    navBarHeight: 0,
    hasPet: false,
    loading: true,
    pet: null,
    speciesEmoji: constants.speciesEmoji,
    dynamicList: []
  },

  onLoad() {
    this.setData({ navBarHeight: getApp().globalData.navBarHeight })
  },

  onShow() {
    this.refresh()
  },

  async refresh() {
    this.setData({ loading: true })
    try {
      const pet = await service.getMyPet()
      if (!pet) {
        this.setData({ hasPet: false, pet: null, dynamicList: [] })
        return
      }
      // 今日动态来自 syncs 集合（真实同步记录）
      const syncs = await service.getRecentSyncs(3)
      const dynamicList = syncs.map(s => ({
        time: util.formatTime(s.createdAt),
        icon: constants.skillIcon[s.skillKey] || '🎬',
        title: `${pet.name}「${s.behavior || '新行为'}」已同步`,
        sub: s.skillKey
          ? `解锁能力：${constants.skillName[s.skillKey]} Lv.${s.skillLevel || 1}`
          : '记忆 +1',
        thumb: s.thumbFileURL || ''
      }))
      this.setData({ hasPet: true, pet, dynamicList })
    } catch (e) {
      wx.showToast({ title: e.message || '数据加载失败', icon: 'none' })
    } finally {
      // 无论成功失败，loading 必须结束，保证页面始终可交互
      this.setData({ loading: false })
    }
  },

  goSync() {
    wx.navigateTo({ url: '/pages/sync/sync' })
  },
  goStory() {
    wx.switchTab({ url: '/pages/story/story' })
  },
  goProfile() {
    wx.switchTab({ url: '/pages/profile/profile' })
  },
  goCreate() {
    wx.navigateTo({ url: '/pages/create/create' })
  },
  goSkill(e) {
    const skill = e.currentTarget.dataset.skill
    if (skill.locked) {
      wx.navigateTo({ url: '/pages/challenge/challenge' })
    } else {
      wx.showToast({ title: `${skill.name} Lv.${skill.level}`, icon: 'none' })
    }
  }
})
