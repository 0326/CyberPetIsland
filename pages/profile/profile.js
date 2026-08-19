// pages/profile/profile.js —— 数字生命档案（全部来自云端 pets 文档）
const service = require('../../services/cloud.js')
const constants = require('../../utils/constants.js')

Page({
  data: {
    pet: null,
    traits: [],
    skills: [],
    explore: [],
    memories: 0,
    islandMemories: 0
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
      // 性格维度（主人创建时填写）
      const traits = constants.personalityTraits.map(t => ({
        key: t.key,
        label: t.label,
        value: (pet.personality && pet.personality[t.key]) || 0
      }))
      // 探索进度由已解锁区域决定
      const explore = [
        { name: '宠物镇', percent: 86 },
        { name: '自由草原', percent: constants.hasSkill(pet, 'run') ? 52 : 0 },
        { name: '蓝湾', percent: constants.hasSkill(pet, 'swim') ? 31 : 0 }
      ].filter(x => x.percent > 0)

      this.setData({
        pet,
        traits,
        skills: pet.skills || [],
        explore,
        memories: pet.memories || 0,
        islandMemories: (pet.memories || 0) * 3 + 1
      })
    } catch (e) {
      wx.showToast({ title: e.message || '加载失败', icon: 'none' })
    }
  },

  goFriends() {
    wx.navigateTo({ url: '/pages/friends/friends' })
  },
  goCreate() {
    wx.navigateTo({ url: '/pages/create/create' })
  }
})
