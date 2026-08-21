// pages/island/island.js —— 岛屿地图（区域解锁状态来自云端宠物技能，宠友/其他宠物来自真实用户）
const service = require('../../services/cloud.js')
const constants = require('../../utils/constants.js')
const domain = require('../../utils/domain.js')

// 其他宠物在地图上的展示位
const OTHER_SPOTS = [
  { left: 22, top: 66 },
  { left: 76, top: 68 }
]

const cachedPet = service.getCachedPet()

function areaView(area) {
  const pinClass = !area.unlocked
    ? 'cloud-pin'
    : area.key === 'town' ? 'town-pin'
      : area.key === 'grass' ? 'grass-pin'
        : area.key === 'bay' ? 'bay-pin' : ''
  return Object.assign({}, area, {
    pinClass,
    areaClass: area.key === 'town' ? 'center-pin' : '',
    pinStyle: `left:${area.pos.left}%;top:${area.pos.top}%;`
  })
}

function islandView(pet, overview) {
  const areas = constants.exploreAreas(pet && pet.skills).map(areaView)
  const currentArea = pet ? domain.pickCurrentArea(areas, pet.currentAreaKey) : null
  const others = overview && overview.otherPets || []
  const friends = overview && overview.friends || []
  return {
    pet: pet || null,
    areas,
    currentArea,
    petStyle: currentArea ? `left:${currentArea.pos.left + 2}%;top:${currentArea.pos.top - 10}%;` : '',
    otherPets: others.map((item, index) => {
      const spot = OTHER_SPOTS[index % OTHER_SPOTS.length]
      return {
        name: item.name,
        avatar: item.avatar || '',
        emoji: constants.speciesEmoji[item.species] || '🐾',
        spotStyle: `left:${spot.left}%;top:${spot.top}%;`
      }
    }),
    inviter: friends.length ? {
      name: friends[0].friendPetName,
      avatar: friends[0].friendAvatar,
      area: friends[0].lastArea || '宠物镇',
      relation: friends[0].relation
    } : null
  }
}

Page({
  data: Object.assign({
    navBarHeight: 0,
    loading: !cachedPet,
    loadError: '',
    speciesEmoji: constants.speciesEmoji,
    petStyle: ''
  }, islandView(cachedPet, null)),

  onLoad() {
    this.setData({ navBarHeight: getApp().globalData.navBarHeight })
  },

  onShow() {
    this.refresh()
  },

  async refresh() {
    this.setData({ loading: !this.data.pet, loadError: '' })
    try {
      const overview = await service.getIslandOverview()
      const pet = overview.pet
      if (!pet) {
        this.setData(Object.assign(islandView(null, null), { loading: false }))
        return
      }
      this.setData(Object.assign(islandView(pet, overview), { loading: false }))
    } catch (e) {
      // 岛屿社交接口不可用时仍展示自己的宠物和基础地图。
      const pet = await service.getMyPet().catch(() => this.data.pet)
      this.setData(Object.assign(islandView(pet, null), {
        loading: false,
        loadError: pet ? '岛屿动态暂未连接，已展示基础地图' : ''
      }))
      if (!pet) wx.showToast({ title: e.message || '加载失败', icon: 'none' })
    }
  },

  tapArea(e) {
    const key = e.currentTarget.dataset.key
    const area = this.data.areas.find(a => a.key === key)
    if (!area || !area.unlocked) {
      // 未解锁 → 引导去现实挑战
      wx.navigateTo({ url: '/pages/challenge/challenge' })
      return
    }
    wx.navigateTo({ url: `/pages/scene/scene?area=${area.key}&name=${encodeURIComponent(area.name)}` })
  },

  goInvite() {
    wx.navigateTo({ url: '/pages/friends/friends' })
  }
})
