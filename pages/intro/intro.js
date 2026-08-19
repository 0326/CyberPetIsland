// pages/intro/intro.js
Page({
  data: {
    statusBarHeight: 0,
    navBarHeight: 0
  },
  onLoad() {
    const app = getApp();
    this.setData({
      statusBarHeight: app.globalData.statusBarHeight,
      navBarHeight: app.globalData.navBarHeight
    });
  },
  goCreate() {
    wx.navigateTo({ url: '/pages/create/create' });
  },
  goHome() {
    wx.switchTab({ url: '/pages/index/index' });
  }
});
