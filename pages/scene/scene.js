// pages/scene/scene.js —— 区域场景：Pet Agent 自主探索，真实遇见其他用户的宠物并沉淀关系
const service = require('../../services/cloud.js')
const constants = require('../../utils/constants.js')

Page({
  data: {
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
    this.setData({ areaKey, areaName, weather: `${areaName} · 晴天 ☀` })
    this.refresh()
  },

  async refresh() {
    try {
      const pet = await service.getMyPet()
      if (!pet) {
        wx.showToast({ title: '请先创建宠物档案', icon: 'none' })
        return
      }

      // Pet Agent 自主遇见其他真实用户的宠物，写入 friends 关系
      const others = await service.getOtherPets(2)
      const meetPets = []
      for (const o of others) {
        try {
          const f = await service.meetFriend(pet, o, this.data.areaName)
          meetPets.push({
            name: f.friendPetName,
            avatar: f.friendAvatar,
            relation: f.relation,
            intimacy: f.intimacy
          })
        } catch (e) { /* 单个好友写入失败不影响整体 */ }
      }

      // 事件记录：取云端最近一条今日故事
      const stories = await service.getMyStories(1)
      const events = stories.length && stories[0].items ? stories[0].items : []

      this.setData({ pet, meetPets, events })
    } catch (e) {
      wx.showToast({ title: e.message || '加载失败', icon: 'none' })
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
