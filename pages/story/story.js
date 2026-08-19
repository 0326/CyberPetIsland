// pages/story/story.js —— 今日故事（来自云端 stories 集合，AI 生成）
const service = require('../../services/cloud.js')

Page({
  data: {
    navBarHeight: 0,
    pet: null,
    story: null,
    todayItems: [],
    quote: '',
    loading: true
  },

  onShow() {
    this.refresh()
  },

  async refresh() {
    this.setData({ loading: true })
    try {
      const pet = await service.getMyPet()
      let story = null
      try {
        const list = await service.getMyStories(1)
        story = list.length ? list[0] : null
      } catch (e) { /* stories 拉取失败 */ }
      this.setData({
        navBarHeight: getApp().globalData.navBarHeight,
        pet,
        story,
        todayItems: story && story.items ? story.items : [],
        quote: story ? story.quote : '',
        loading: false
      })
    } catch (e) {
      this.setData({ loading: false })
      wx.showToast({ title: e.message || '加载失败', icon: 'none' })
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
