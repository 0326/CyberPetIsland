// pages/create/create.js —— 创建真实宠物档案，生成云端数字分身
const constants = require('../../utils/constants.js')
const service = require('../../services/cloud.js')

Page({
  data: {
    navBarHeight: 0,
    photos: ['', '', ''],
    name: '',
    speciesList: ['猫', '狗', '兔', '鸟', '其他'],
    speciesIndex: -1,
    breedList: ['布偶猫', '英短', '金毛', '柯基', '比熊', '其他'],
    breedIndex: -1,
    ageRanges: ['< 3 个月', '3-6 个月', '6-12 个月', '1-3 岁', '3-6 岁', '> 6 岁'],
    ageRangeIndex: 0,
    genders: ['男孩', '女孩', '保密'],
    genderIndex: 0,
    // 基础性格由主人填写（真实用户输入）
    traitList: constants.personalityTraits,
    personality: { curious: 60, active: 60, social: 60, brave: 50 },
    publicProfile: false,
    preview: null,
    analyzing: false,
    analyzingProgress: 0,
    stepText: ''
  },

  onLoad() {
    this.setData({ navBarHeight: getApp().globalData.navBarHeight })
  },

  addPhoto(e) {
    const idx = e.currentTarget.dataset.idx
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: res => {
        const file = res.tempFiles[0]
        const photos = this.data.photos.slice()
        photos[idx] = file.tempFilePath
        this.setData({ photos })
      }
    })
  },

  onName(e) { this.setData({ name: e.detail.value }) },
  pickSpecies(e) { this.setData({ speciesIndex: Number(e.detail.value) }) },
  pickBreed(e) { this.setData({ breedIndex: Number(e.detail.value) }) },
  pickAge(e) { this.setData({ ageRangeIndex: Number(e.detail.value) }) },
  pickGender(e) { this.setData({ genderIndex: Number(e.detail.value) }) },

  onTrait(e) {
    const key = e.currentTarget.dataset.key
    const personality = Object.assign({}, this.data.personality)
    personality[key] = Number(e.detail.value)
    this.setData({ personality })
  },

  onPublicProfile(e) {
    this.setData({ publicProfile: !!e.detail.value })
  },

  canGenerate() {
    return this.data.photos.some(p => p) && this.data.name.trim()
  },

  // 生成数字分身：上传照片到云存储 → 写入 pets 集合
  generate() {
    if (!this.canGenerate()) {
      wx.showToast({ title: '请上传照片并填写名称', icon: 'none' })
      return
    }
    if (this.data.speciesIndex < 0) {
      wx.showToast({ title: '请选择物种', icon: 'none' })
      return
    }
    this.setData({ analyzing: true, analyzingProgress: 0, stepText: '上传宠物照片到云端' })
    const timer = setInterval(() => {
      this.setData({ analyzingProgress: Math.min(95, this.data.analyzingProgress + 6) })
    }, 120)

    this.savePet()
      .then(pet => {
        clearInterval(timer)
        this.setData({ analyzingProgress: 100, stepText: '数字分身已就绪' })
        setTimeout(() => this.setData({ preview: pet, analyzing: false }), 300)
      })
      .catch(err => {
        clearInterval(timer)
        this.setData({ analyzing: false })
        wx.showToast({ title: err.message || '生成失败，请检查云环境', icon: 'none' })
      })
  },

  async savePet() {
    const { personality } = this.data
    // 性格维度来自主人填写，取前三项作为显性性格
    const topTraits = constants.personalityTraits
      .map(t => ({ key: t.key, label: t.label, score: personality[t.key] }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)

    const pet = await service.createPet({
      name: this.data.name.trim(),
      species: this.data.speciesList[this.data.speciesIndex],
      breed: this.data.breedIndex >= 0 ? this.data.breedList[this.data.breedIndex] : '',
      ageRange: this.data.ageRanges[this.data.ageRangeIndex],
      gender: this.data.genders[this.data.genderIndex],
      localPhotos: this.data.photos.filter(Boolean),
      personality,
      topTraits,
      publicProfile: this.data.publicProfile === true
    })
    this.setData({ stepText: 'AI 正在生成专属数字形象', analyzingProgress: 86 })
    try {
      return await service.generateAvatar(pet.petId)
    } catch (value) {
      // 档案已经安全创建；生图资源未开通时保留真实头像，仅自己可见。
      wx.showToast({ title: '数字形象稍后可重试生成', icon: 'none' })
      return pet
    }
  },

  goIsland() {
    wx.switchTab({ url: '/pages/index/index' })
  }
})
