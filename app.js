// app.js
const domain = require('./utils/domain.js')
const petSession = require('./utils/pet-session.js')

App({
  globalData: {
    statusBarHeight: 0,
    navBarHeight: 0,
    navContentHeight: 0,
    capsuleInfo: null,
    windowWidth: 375,
    // 底部安全区高度（px），全面屏 Home Indicator 区域
    safeAreaBottom: 0,
    // 当前用户的宠物（来自云数据库 pets 集合）
    pet: null
  },

  onLaunch() {
    // 先恢复最近一次确认过的宠物，避免每个 Tab 在云请求返回前误显示“未创建”。
    this.globalData.pet = petSession.read()

    // 云开发初始化（默认环境；如有多个环境请在云开发控制台确认默认环境）
    if (!wx.cloud) {
      console.error('基础库版本过低，请使用 2.2.3 或以上的基础库以使用云能力')
    } else {
      wx.cloud.init({ traceUser: true })
    }

    try {
      const sysInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
      const statusBarHeight = sysInfo.statusBarHeight || 20
      const capsule = wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect()
      this.globalData.capsuleInfo = capsule
      this.globalData.windowWidth = sysInfo.windowWidth || 375
      const safeArea = sysInfo.safeArea
      if (safeArea && Number.isFinite(safeArea.bottom) && Number.isFinite(sysInfo.screenHeight)) {
        this.globalData.safeAreaBottom = Math.max(0, sysInfo.screenHeight - safeArea.bottom)
      }
      Object.assign(this.globalData, domain.navigationMetrics(statusBarHeight, capsule))
    } catch (e) {
      Object.assign(this.globalData, domain.navigationMetrics(20, null))
    }
  }
})
