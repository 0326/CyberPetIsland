  // pages/index/index.js —— 我的宠物首页（数据来自云数据库）
const service = require('../../services/cloud.js')
const constants = require('../../utils/constants.js')
const util = require('../../utils/util.js')
const cachedPet = service.getCachedPet()

Page({
  data: {
    navBarHeight: 0,
    hasPet: !!cachedPet,
    loading: !cachedPet,
    pet: cachedPet,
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
    this.setData({ loading: !this.data.pet })
    try {
      const pet = await service.getMyPet()
      if (!pet) {
        this.setData({ hasPet: false, pet: null, dynamicList: [] })
        // 欢迎页只属于尚未创建宠物的新用户；已有 pets 记录的用户冷启动直接留在首页。
        wx.reLaunch({ url: '/pages/intro/intro' })
        return
      }
      // 宠物主体一旦成功就立刻展示；动态接口失败只降级该模块。
      this.setData({ hasPet: true, pet, loading: false })
      // 今日动态来自 syncs 集合（真实同步记录）
      const syncs = await service.getRecentSyncs(3).catch(() => [])
      const dynamicList = syncs.map(s => ({
        time: util.formatTime(s.createdAt),
        icon: constants.skillIcon[s.skillKey] || '🎬',
        title: `${pet.name}「${s.behavior || '新行为'}」已同步`,
        sub: s.skillKey
          ? `解锁能力：${constants.skillName[s.skillKey]} Lv.${s.skillLevel || 1}`
          : '记忆 +1',
        thumb: s.thumbFileURL || ''
      }))
      this.setData({ dynamicList })
    } catch (e) {
      // 云端瞬时失败时保留已缓存宠物，不把用户错误降级成“未登录”。
      if (!this.data.pet) wx.showToast({ title: e.message || '数据加载失败', icon: 'none' })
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
