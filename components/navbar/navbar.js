// components/navbar/navbar.js
const app = getApp();
Component({
  properties: {
    title: { type: String, value: '' },
    transparent: { type: Boolean, value: false },
    showBack: { type: Boolean, value: true },
    iconColor: { type: String, value: '#1A2244' }
  },
  data: {
    statusBarHeight: 0,
    navBarHeight: 0,
    navContentHeight: 0,
    // 右侧胶囊占位：胶囊宽度 + 胶囊右侧到屏幕边缘的距离，保证标题居中且不与胶囊重叠
    capsuleSpace: 94
  },
  lifetimes: {
    attached() {
      const g = app.globalData;
      const capsule = g.capsuleInfo;
      let capsuleSpace = 94;
      if (capsule && Number.isFinite(Number(capsule.width)) && Number.isFinite(Number(capsule.right)) && g.windowWidth) {
        capsuleSpace = Math.max(0, capsule.width + (g.windowWidth - capsule.right));
      }
      this.setData({
        statusBarHeight: g.statusBarHeight,
        navBarHeight: g.navBarHeight,
        navContentHeight: g.navContentHeight,
        capsuleSpace
      });
    }
  },
  methods: {
    goBack() {
      const pages = getCurrentPages();
      if (pages.length > 1) {
        wx.navigateBack({ delta: 1 });
      } else {
        wx.switchTab({ url: '/pages/index/index' });
      }
    }
  }
});
