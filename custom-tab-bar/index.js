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
      this.setData({ bottomPx: this.calcBottom() })
      // Skyline 下 attached 时机早于页面入栈，延迟到页面就绪后再推断选中项
      setTimeout(() => this.syncSelected(), 0)
    }
  },
  methods: {
    // 根据当前页面栈顶推断选中 tab（切换到本页时刷新选中态）
    syncSelected() {
      const pages = getCurrentPages();
      const url = pages.length ? '/' + pages[pages.length - 1].route : '/pages/index/index'
      const idx = this.data.list.findIndex(t => t.pagePath === url)
      if (idx >= 0 && idx !== this.data.selected) this.setData({ selected: idx })
    },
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
      const dataset = e.currentTarget.dataset || {}
      let index = Number(dataset.index)
      if (!Number.isInteger(index)) {
        const point = e.detail && Number.isFinite(e.detail.x)
          ? e.detail.x
          : e.touches && e.touches[0] && e.touches[0].clientX
        const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
        const width = win.windowWidth || 375
        const left = 16 * (width / 750)
        const slotWidth = (width - (left * 2)) / this.data.list.length
        if (Number.isFinite(point) && slotWidth > 0) index = Math.floor((point - left) / slotWidth)
      }
      const item = this.data.list[index]
      const path = dataset.path || (item && item.pagePath)
      if (!path || !Number.isInteger(index)) return
      if (index === this.data.selected) return
      wx.switchTab({
        url: path,
        success: () => this.setData({ selected: index }),
        fail: value => console.error('switchTab failed', { path, message: value && value.errMsg })
      })
    }
  }
})
