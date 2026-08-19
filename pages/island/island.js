// pages/island/island.js —— 岛屿地图（区域解锁状态来自云端宠物技能，宠友/其他宠物来自真实用户）
const service = require('../../services/cloud.js')
const constants = require('../../utils/constants.js')
const domain = require('../../utils/domain.js')

// 其他宠物在地图上的展示位
const OTHER_SPOTS = [
  { left: 22, top: 66 },
  { left: 76, top: 68 }
]

Page({
  data: {
    navBarHeight: 0,
    pet: null,
    areas: [],
    currentArea: null,
    otherPets: [],
    inviter: null,
    speciesEmoji: constants.speciesEmoji
  },

  onLoad() {
    this.setData({ navBarHeight: getApp().globalData.navBarHeight })
  },

  onShow() {
    this.refresh()
  },

  async refresh() {
    try {
      const overview = await service.getIslandOverview()
      const pet = overview.pet
      if (!pet) {
        this.setData({ pet: null, areas: constants.exploreAreas([]), currentArea: null, otherPets: [], inviter: null })
        return
      }
      const areas = constants.exploreAreas(pet.skills)
      // 我的宠物所在区域：最近解锁的能力区域，否则宠物镇
      const current = domain.pickCurrentArea(areas, pet.currentAreaKey)

      // 地图上的其他宠物（其他真实用户的数字宠物）
      let otherPets = []
      try {
        const others = overview.otherPets || []
        otherPets = others.map((o, i) => ({
          name: o.name,
          avatar: o.avatar || '',
          emoji: constants.speciesEmoji[o.species] || '🐾',
          spot: OTHER_SPOTS[i % OTHER_SPOTS.length]
        }))
      } catch (e) { /* 无其他宠物数据 */ }

      // 邀请条：来自关系最深的宠友
      let inviter = null
      try {
        const friends = overview.friends || []
        if (friends.length) {
          inviter = {
            name: friends[0].friendPetName,
            avatar: friends[0].friendAvatar,
            area: friends[0].lastArea || '宠物镇',
            relation: friends[0].relation
          }
        }
      } catch (e) { /* 无好友数据 */ }

      this.setData({ pet, areas, currentArea: current, otherPets, inviter })
    } catch (e) {
      wx.showToast({ title: e.message || '加载失败', icon: 'none' })
    }
  },

  tapArea(e) {
    const key = e.currentTarget.dataset.key
    const area = this.data.areas.find(a => a.key === key)
    if (!area || !area.unlocked) {
      // 未解锁 → 引导去现实挑战
      wx.navigateTo({ url: '/pages/challenge/challenge' })
      return
    }
    wx.navigateTo({ url: `/pages/scene/scene?area=${area.key}&name=${encodeURIComponent(area.name)}` })
  },

  goInvite() {
    wx.navigateTo({ url: '/pages/friends/friends' })
  }
})
