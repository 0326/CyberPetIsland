Component({
  data: {
    selected: 0,
    color: '#7A8AA8',
    selectedColor: '#2C7BFF',
    // 悬浮 bar 距屏幕底部的距离（px），已包含底部安全区
    bottomPx: 8,
    list: [
      { pagePath: '/pages/index/index', text: '首页', icon: '/assets/icons/home.png', iconActive: '/assets/icons/home-active.png' },
      { pagePath: '/pages/island/island', text: '岛屿', icon: '/assets/icons/island.png', iconActive: '/assets/icons/island-active.png' },
      { pagePath: '/pages/story/story', text: '故事', icon: '/assets/icons/story.png', iconActive: '/assets/icons/story-active.png' },
      { pagePath: '/pages/profile/profile', text: '我的', icon: '/assets/icons/profile.png', iconActive: '/assets/icons/profile-active.png' }
    ]
  },
  lifetimes: {
    attached() {
      const pages = getCurrentPages();
      const url = pages.length ? '/' + pages[pages.length - 1].route : '/pages/index/index'
      const idx = this.data.list.findIndex(t => t.pagePath === url)
      if (idx >= 0) this.setData({ selected: idx })
      this.setData({ bottomPx: this.calcBottom() })
    }
  },
  methods: {
    // 16rpx 基础间隙 + 底部安全区（避免与全面屏 Home Indicator 重叠）
    calcBottom() {
      try {
        const app = getApp()
        const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
        const windowWidth = win.windowWidth || app.globalData.windowWidth || 375
        let safeBottom = app.globalData.safeAreaBottom || 0
        const safeArea = win.safeArea
        if (safeArea && Number.isFinite(safeArea.bottom) && Number.isFinite(win.screenHeight)) {
          safeBottom = Math.max(0, win.screenHeight - safeArea.bottom)
        }
        return Math.round(16 * (windowWidth / 750) + safeBottom)
      } catch (e) {
        return 8
      }
    },
    switchTab(e) {
      const idx = e.currentTarget.dataset.idx
      const item = this.data.list[idx]
      if (idx === this.data.selected) return
      wx.switchTab({ url: item.pagePath })
      this.setData({ selected: idx })
    }
  }
})
