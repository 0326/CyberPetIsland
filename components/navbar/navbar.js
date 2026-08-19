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
    capsuleRight: 0,
    capsuleWidth: 0
  },
  lifetimes: {
    attached() {
      this.setData({
        statusBarHeight: app.globalData.statusBarHeight,
        navBarHeight: app.globalData.navBarHeight,
        navContentHeight: app.globalData.navContentHeight,
        capsuleRight: app.globalData.capsuleInfo ? app.globalData.capsuleInfo.right : 0,
        capsuleWidth: app.globalData.capsuleInfo ? app.globalData.capsuleInfo.width : 0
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
