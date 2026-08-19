// pages/friends/friends.js —— 宠友关系（friends 集合真实记录，由宠物自主遇见形成）
const service = require('../../services/cloud.js')
const constants = require('../../utils/constants.js')

// 关系网四周展示位
const SLOTS = ['node-tl', 'node-tr', 'node-bl', 'node-br']

Page({
  data: {
    navBarHeight: 0,
    pet: null,
    friends: [],
    nodes: [],
    best: null,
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
      const pet = await service.getMyPet()
      const friends = await service.getMyFriends()
      const nodes = friends.slice(0, 4).map((f, i) => ({
        slot: SLOTS[i],
        name: f.friendPetName,
        avatar: f.friendAvatar,
        emoji: constants.speciesEmoji[f.friendSpecies] || '🐾',
        relation: f.relation,
        intimacy: f.intimacy
      }))
      this.setData({ pet, friends, nodes, best: friends.length ? friends[0] : null })
    } catch (e) {
      wx.showToast({ title: e.message || '加载失败', icon: 'none' })
    }
  },

  goIsland() {
    wx.switchTab({ url: '/pages/island/island' })
  },
  goStory() {
    wx.switchTab({ url: '/pages/story/story' })
  }
})
