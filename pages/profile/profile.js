// pages/profile/profile.js —— 数字生命档案（全部来自云端 pets 文档）
const service = require('../../services/cloud.js')
const constants = require('../../utils/constants.js')
const cachedPet = service.getCachedPet()

function profileView(pet) {
  if (!pet) return { pet: null, traits: [], skills: [], explore: [], memories: 0, islandMemories: 0 }
  const traits = constants.personalityTraits.map(item => {
    const value = pet.personality && pet.personality[item.key] || 0
    return { key: item.key, label: item.label, value, barStyle: `width:${value}%;` }
  })
  const areaProgress = key => {
    const skill = (pet.skills || []).find(item => item.key === key)
    return skill && !skill.locked ? Math.min(100, 20 + skill.level * 20) : 0
  }
  const explore = [
    { name: '宠物镇', percent: Math.min(100, 20 + (pet.islandMemories || 0) * 5) },
    { name: '自由草原', percent: areaProgress('run') },
    { name: '蓝湾', percent: areaProgress('swim') }
  ].filter(item => item.percent > 0).map(item => Object.assign({}, item, { barStyle: `width:${item.percent}%;` }))
  return {
    pet,
    traits,
    skills: pet.skills || [],
    explore,
    memories: pet.memories || 0,
    islandMemories: pet.islandMemories || 0
  }
}

Page({
  data: Object.assign({
    navBarHeight: 0,
    loading: !cachedPet,
    updatingVisibility: false,
    generatingAvatar: false
  }, profileView(cachedPet)),

  onLoad() {
    this.setData({ navBarHeight: getApp().globalData.navBarHeight })
  },

  onShow() {
    this.refresh()
  },

  async refresh() {
    this.setData({ loading: !this.data.pet })
    try {
      const pet = await service.getMyPet()
      if (!pet) {
        this.setData(Object.assign(profileView(null), { loading: false }))
        return
      }
      this.setData(Object.assign(profileView(pet), { loading: false }))
    } catch (e) {
      this.setData({ loading: false })
      if (!this.data.pet) wx.showToast({ title: e.message || '加载失败', icon: 'none' })
    }
  },

  goFriends() {
    wx.navigateTo({ url: '/pages/friends/friends' })
  },
  async onPublicProfile(e) {
    const pet = this.data.pet
    if (!pet || this.data.updatingVisibility) return
    const next = !!e.detail.value
    this.setData({ updatingVisibility: true, 'pet.publicProfile': next })
    try {
      const updated = await service.updatePetVisibility(pet.petId, next)
      this.setData({ pet: updated, updatingVisibility: false })
      wx.showToast({ title: next ? '数字分身已参与社交' : '已关闭社交公开', icon: 'none' })
    } catch (value) {
      this.setData({ updatingVisibility: false, 'pet.publicProfile': !next })
      wx.showToast({ title: value.message || '设置失败', icon: 'none' })
    }
  },
  async regenerateAvatar() {
    const pet = this.data.pet
    if (!pet || this.data.generatingAvatar) return
    this.setData({ generatingAvatar: true })
    wx.showLoading({ title: '生成数字分身' })
    try {
      const updated = await service.generateAvatar(pet.petId)
      this.setData({ pet: updated, generatingAvatar: false })
      wx.hideLoading()
      wx.showToast({ title: '数字分身已生成', icon: 'success' })
    } catch (value) {
      this.setData({ generatingAvatar: false })
      wx.hideLoading()
      wx.showToast({ title: value.message || '生成失败，请稍后重试', icon: 'none' })
    }
  },
  goCreate() {
    wx.navigateTo({ url: '/pages/create/create' })
  }
})
