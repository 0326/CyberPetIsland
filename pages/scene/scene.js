// pages/scene/scene.js —— 区域场景：Pet Agent 自主探索，真实遇见其他用户的宠物并沉淀关系
const service = require('../../services/cloud.js')
const constants = require('../../utils/constants.js')

Page({
  data: {
    navBarHeight: 0,
    pet: null,
    areaKey: 'town',
    areaName: '宠物镇',
    weather: '',
    speciesEmoji: constants.speciesEmoji,
    // 在此场景遇见的宠友（friends 集合真实记录）
    meetPets: [],
    // 事件记录（stories 集合最近一条）
    events: [],
    eventIndex: 0
  },

  async onLoad(opts) {
    const areaKey = opts.area || 'town'
    const areaName = decodeURIComponent(opts.name || '宠物镇')
    this.setData({ navBarHeight: getApp().globalData.navBarHeight, areaKey, areaName, weather: `${areaName} · 晴天 ☀` })
    this.refresh()
  },

  async refresh() {
    try {
      const ownPet = await service.getMyPet()
      if (!ownPet) {
        wx.showToast({ title: '请先创建宠物档案', icon: 'none' })
        return
      }
      const result = await service.enterScene(ownPet.petId, this.data.areaKey)
      const pet = result.pet
      if (!pet) {
        wx.showToast({ title: '请先创建宠物档案', icon: 'none' })
        return
      }

      const meetPets = (result.meetPets || []).map(item => Object.assign({ relation: '岛上邻居', intimacy: 0 }, item))
      const events = result.events || []

      this.setData({ pet, meetPets, events })
    } catch (e) {
      wx.showToast({ title: e.message || '加载失败', icon: 'none' })
      if (e.code === 'AREA_LOCKED') setTimeout(() => wx.navigateBack(), 800)
    }
  },

  prevEvent() {
    if (this.data.eventIndex > 0) this.setData({ eventIndex: this.data.eventIndex - 1 })
  },
  nextEvent() {
    if (this.data.eventIndex < this.data.events.length - 1) {
      this.setData({ eventIndex: this.data.eventIndex + 1 })
    }
  },

  goChallenge() {
    wx.navigateTo({ url: '/pages/challenge/challenge' })
  },
  goFriends() {
    wx.navigateTo({ url: '/pages/friends/friends' })
  }
})
