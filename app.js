// app.js
const domain = require('./utils/domain.js')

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
    // 云开发初始化（默认环境；如有多个环境请在云开发控制台确认默认环境）
    if (!wx.cloud) {
      console.error('基础库版本过低，请使用 2.2.3 或以上的基础库以使用云能力')
    } else {
      wx.cloud.init({ traceUser: true })
      // 启动即检查服务端集合；身份只在云函数中通过 OPENID 获取，不返回客户端。
      wx.cloud.callFunction({ name: 'analyze-behavior', data: { action: 'setup' } })
        .then(() => {})
        .catch(() => { /* 后续页面调用时会重试 */ })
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
