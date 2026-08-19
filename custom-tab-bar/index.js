Component({
  data: {
    selected: 0,
    color: '#7A8AA8',
    selectedColor: '#2C7BFF',
    list: [
      { pagePath: '/pages/index/index', text: '首页', icon: '🏠', iconActive: '🏠' },
      { pagePath: '/pages/island/island', text: '岛屿', icon: '🏝️', iconActive: '🏝️' },
      { pagePath: '/pages/story/story', text: '故事', icon: '📖', iconActive: '📖' },
      { pagePath: '/pages/profile/profile', text: '我的', icon: '👤', iconActive: '👤' }
    ]
  },
  lifetimes: {
    attached() {
      const pages = getCurrentPages();
      const url = pages.length ? '/' + pages[pages.length - 1].route : '/pages/index/index';
      const idx = this.data.list.findIndex(t => t.pagePath === url);
      if (idx >= 0) this.setData({ selected: idx });
    }
  },
  methods: {
    switchTab(e) {
      const idx = e.currentTarget.dataset.idx;
      const item = this.data.list[idx];
      if (idx === this.data.selected) return;
      wx.switchTab({ url: item.pagePath });
      this.setData({ selected: idx });
    }
  }
});
