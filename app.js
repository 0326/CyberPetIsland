// app.js
App({
  globalData: {
    statusBarHeight: 0,
    navBarHeight: 0,
    capsuleInfo: null,
    openid: null,
    // 当前用户的宠物（来自云数据库 pets 集合）
    pet: null
  },

  onLaunch() {
    // 云开发初始化（默认环境；如有多个环境请在云开发控制台确认默认环境）
    if (!wx.cloud) {
      console.error('基础库版本过低，请使用 2.2.3 或以上的基础库以使用云能力')
    } else {
      wx.cloud.init({ traceUser: true })
      // 启动即初始化：自动创建数据库集合（pets/syncs/stories/friends）
      wx.cloud.callFunction({ name: 'analyze-behavior', data: { action: 'setup' } })
        .then(r => {
          const res = r.result
          if (res && res.ok && res.openid) this.globalData.openid = res.openid
        })
        .catch(() => { /* 后续页面调用时会重试 */ })
    }

    try {
      const sysInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
      this.globalData.statusBarHeight = sysInfo.statusBarHeight || 20
      const capsule = wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect()
      this.globalData.capsuleInfo = capsule
      if (capsule) {
        this.globalData.navBarHeight = (capsule.top - sysInfo.statusBarHeight) * 2 + capsule.height
      } else {
        this.globalData.navBarHeight = 44
      }
    } catch (e) {
      this.globalData.statusBarHeight = 20
      this.globalData.navBarHeight = 44
    }
  }
})
