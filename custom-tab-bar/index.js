Component({
  data: {
    selected: 0,
    color: '#7A8AA8',
    selectedColor: '#2C7BFF',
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
    }
  },
  methods: {
    switchTab(e) {
      const idx = e.currentTarget.dataset.idx
      const item = this.data.list[idx]
      if (idx === this.data.selected) return
      wx.switchTab({ url: item.pagePath })
      this.setData({ selected: idx })
    }
  }
})
