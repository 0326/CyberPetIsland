// pages/friends/friends.js —— 宠友关系（friends 集合真实记录，由宠物自主遇见形成）
const service = require('../../services/cloud.js')
const constants = require('../../utils/constants.js')
const cachedPet = service.getCachedPet()

// 关系网四周展示位
const SLOTS = ['node-tl', 'node-tr', 'node-bl', 'node-br']

Page({
  data: {
    navBarHeight: 0,
    pet: cachedPet,
    loading: !cachedPet,
    loadError: '',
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
    this.setData({ loading: !this.data.pet, loadError: '' })
    try {
      const pet = await service.getMyPet()
      if (!pet) {
        this.setData({ pet: null, friends: [], nodes: [], best: null, loading: false })
        return
      }
      this.setData({ pet, loading: false })
      const friends = await service.getMyFriends().catch(() => {
        this.setData({ loadError: '关系动态暂未连接，宠物身份仍可正常使用' })
        return []
      })
      const nodes = friends.slice(0, 4).map((f, i) => ({
        slot: SLOTS[i],
        name: f.friendPetName,
        avatar: f.friendAvatar,
        emoji: constants.speciesEmoji[f.friendSpecies] || '🐾',
        relation: f.relation,
        intimacy: f.intimacy
      }))
      this.setData({ pet, friends, nodes, best: friends.length ? friends[0] : null, loading: false })
    } catch (e) {
      this.setData({
        loading: false,
        loadError: this.data.pet ? '关系动态暂未连接，宠物身份仍可正常使用' : (e.message || '加载失败')
      })
    }
  },

  goIsland() {
    wx.switchTab({ url: '/pages/island/island' })
  },
  goStory() {
    wx.switchTab({ url: '/pages/story/story' })
  },
  goCreate() {
    wx.navigateTo({ url: '/pages/create/create' })
  }
})
