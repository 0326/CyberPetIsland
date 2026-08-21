// pages/story/story.js —— 今日故事（来自云端 stories 集合，AI 生成）
const service = require('../../services/cloud.js')
const cachedPet = service.getCachedPet()

Page({
  data: {
    navBarHeight: 0,
    pet: cachedPet,
    story: null,
    todayItems: [],
    quote: '',
    loading: true,
    loadError: ''
  },

  onLoad() {
    this.setData({ navBarHeight: getApp().globalData.navBarHeight })
  },

  onShow() {
    this.refresh()
  },

  async refresh() {
    this.setData({ loading: true, loadError: '' })
    try {
      const pet = await service.getMyPet()
      let story = null
      try {
        story = pet ? await service.getTodayStory(pet.petId) : null
      } catch (e) {
        this.setData({ loadError: '今日故事暂时没有连接成功，可以先去同步或探索' })
      }
      this.setData({
        pet,
        story,
        todayItems: story && story.items ? story.items : [],
        quote: story ? story.quote : '',
        loading: false
      })
    } catch (e) {
      this.setData({ loading: false, pet: this.data.pet || service.getCachedPet() })
      if (!this.data.pet) wx.showToast({ title: e.message || '加载失败', icon: 'none' })
    }
  },

  onPullDownRefresh() {
    this.refresh()
    setTimeout(() => wx.stopPullDownRefresh(), 800)
  },

  goSync() {
    wx.navigateTo({ url: '/pages/sync/sync' })
  },
  goIsland() {
    wx.switchTab({ url: '/pages/island/island' })
  }
})
