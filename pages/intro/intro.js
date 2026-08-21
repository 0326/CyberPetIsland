// pages/intro/intro.js
const service = require('../../services/cloud.js')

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
  onShow() {
    // 欢迎页不是登录页。已有宠物身份时直接回到首页，避免编译或旧路径把老用户困在 onboarding。
    if (service.getCachedPet()) wx.switchTab({ url: '/pages/index/index' })
  },
  goCreate() {
    wx.navigateTo({ url: '/pages/create/create' });
  },
  goHome() {
    wx.switchTab({ url: '/pages/index/index' });
  }
});
