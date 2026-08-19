// pages/challenge/challenge.js —— 现实挑战：由云端技能数据动态生成
const service = require('../../services/cloud.js')
const constants = require('../../utils/constants.js')

Page({
  data: {
    navBarHeight: 0,
    pet: null,
    // 待解锁的能力与目标区域
    skill: null,
    targetArea: '',
    skillLevel: 0
  },

  onLoad() {
    this.setData({ navBarHeight: getApp().globalData.navBarHeight })
  },

  onShow() {
    this.refresh()
  },

  async refresh() {
    try {
      const pet = await service.getMyPet()
      if (!pet) {
        this.setData({ pet: null })
        return
      }
      const target = constants.lockedSkill(pet)
      if (target) {
        const area = constants.areaOfSkill(target.key)
        this.setData({
          pet,
          skill: target,
          targetArea: area ? area.name : '新区域',
          skillLevel: target.level || 0
        })
      } else {
        // 全部能力已解锁
        this.setData({ pet, skill: null })
      }
    } catch (e) {
      wx.showToast({ title: e.message || '加载失败', icon: 'none' })
    }
  },

  start() {
    const skill = this.data.skill
    if (!skill) return
    wx.showModal({
      title: '发起现实挑战',
      content: `带${this.data.pet.name}在现实中安全地完成一次「${skill.name}」，拍下视频并同步到岛屿，即可解锁${this.data.targetArea}`,
      confirmText: '开始记录',
      success: res => {
        if (res.confirm) {
          wx.navigateTo({ url: '/pages/sync/sync' })
        }
      }
    })
  }
})
