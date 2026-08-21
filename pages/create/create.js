// pages/create/create.js —— 创建真实宠物档案，生成云端数字分身
const constants = require('../../utils/constants.js')
const service = require('../../services/cloud.js')

Page({
  data: {
    navBarHeight: 0,
    // 照片槽位：必须携带唯一 id 作为 wx:key，避免 Skyline/glass-easel 列表 diff 错乱导致页面点击失效
    photos: [
      { id: 'slot-0', path: '' },
      { id: 'slot-1', path: '' },
      { id: 'slot-2', path: '' }
    ],
    // 仅用于还原设计稿首屏的本地示例图，不会参与上传或生成请求。
    photoExamples: [
      '/assets/illustrations/pet-sample-1.jpg',
      '/assets/illustrations/pet-sample-2.jpg',
      '/assets/illustrations/pet-sample-3.jpg'
    ],
    name: '豆包',
    speciesList: constants.speciesList,
    speciesIndex: 0,
    breedList: constants.breedCatalog['猫'],
    breedIndex: 7,
    birthday: '',
    today: '',
    ageText: '',
    genders: ['男孩', '女孩', '保密'],
    genderIndex: 0,
    // 基础性格由主人填写（真实用户输入）
    traitList: constants.personalityTraits,
    personality: { curious: 60, active: 60, social: 60, brave: 50 },
    publicProfile: true,
    preview: null,
    avatarPending: false,
    analyzing: false,
    analyzingProgress: 0,
    stepText: ''
  },

  onLoad() {
    this._alive = true
    const now = new Date()
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const demoBirthdayDate = new Date(now.getFullYear(), now.getMonth() - 15, now.getDate())
    const demoBirthday = `${demoBirthdayDate.getFullYear()}-${String(demoBirthdayDate.getMonth() + 1).padStart(2, '0')}-${String(demoBirthdayDate.getDate()).padStart(2, '0')}`
    this.setData({
      navBarHeight: getApp().globalData.navBarHeight,
      today,
      birthday: demoBirthday,
      ageText: constants.ageFromBirthday(demoBirthday)
    })
  },

  // 进度条定时器统一托管：页面隐藏/卸载时必须清理，避免 Skyline 下对不可见页面持续 setData 导致渲染异常
  startAnalyzingTimer() {
    this.stopAnalyzingTimer()
    this._analyzingTimer = setInterval(() => {
      if (!this._alive) {
        this.stopAnalyzingTimer()
        return
      }
      const progress = this.data.analyzingProgress
      // 到达 95% 后停住等待真实结果，不再做无意义的高频刷新
      if (progress >= 95) return
      this.setData({ analyzingProgress: Math.min(95, progress + 6) })
    }, 120)
  },

  stopAnalyzingTimer() {
    if (this._analyzingTimer) {
      clearInterval(this._analyzingTimer)
      this._analyzingTimer = null
    }
  },

  onShow() {
    // 从后台/其他页面返回时恢复进度动画（onHide 时已暂停）
    if (this.data.analyzing && !this._analyzingTimer) this.startAnalyzingTimer()
  },

  onHide() {
    this.stopAnalyzingTimer()
  },

  onUnload() {
    this._alive = false
    this.stopAnalyzingTimer()
  },

  addPhoto(e) {
    const requestedIdx = e.currentTarget.dataset.idx
    const idx = requestedIdx === undefined || requestedIdx === ''
      ? this.data.photos.findIndex(photo => !photo.path)
      : Number(requestedIdx)
    if (idx < 0) {
      wx.showToast({ title: '最多上传 3 张照片', icon: 'none' })
      return
    }
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: res => {
        const file = res.tempFiles[0]
        // 定点更新对应槽位的 path，避免整列表重渲染
        this.setData({ [`photos[${idx}].path`]: file.tempFilePath })
      }
    })
  },

  onName(e) { this.setData({ name: e.detail.value }) },
  pickSpecies(e) {
    const speciesIndex = Number(e.detail.value)
    const species = this.data.speciesList[speciesIndex]
    this.setData({
      speciesIndex,
      breedList: constants.breedCatalog[species] || [],
      breedIndex: -1
    })
  },
  pickBreed(e) { this.setData({ breedIndex: Number(e.detail.value) }) },
  pickBirthday(e) {
    const birthday = e.detail.value
    this.setData({ birthday, ageText: constants.ageFromBirthday(birthday) })
  },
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
    return this.data.photos.some(p => p.path) && this.data.name.trim()
  },

  // 生成数字分身：上传照片到云存储 → 写入 pets 集合
  generate() {
    if (this._generating) return
    if (!this.canGenerate()) {
      wx.showToast({ title: '请上传照片并填写名称', icon: 'none' })
      return
    }
    if (this.data.speciesIndex < 0) {
      wx.showToast({ title: '请选择物种', icon: 'none' })
      return
    }
    this._generating = true
    this.setData({ analyzing: true, analyzingProgress: 0, stepText: '上传宠物照片到云端' })
    this.startAnalyzingTimer()

    this.savePet()
      .then(pet => {
        this.stopAnalyzingTimer()
        this._generating = false
        if (!this._alive) return
        this.setData({
          analyzingProgress: 100,
          stepText: pet && pet.avatarPending ? '档案已创建，数字形象可稍后重试' : '数字分身已就绪'
        })
        setTimeout(() => {
          if (!this._alive) return
          this.setData({
            preview: Object.assign({}, pet, {
              ageText: constants.ageFromBirthday(pet && pet.birthday),
              avatarPending: !!(pet && pet.avatarPending)
            }),
            analyzing: false
          })
        }, 300)
      })
      .catch(err => {
        this.stopAnalyzingTimer()
        this._generating = false
        if (!this._alive) return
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

    const createdPet = await service.createPet({
      name: this.data.name.trim(),
      species: this.data.speciesList[this.data.speciesIndex],
      breed: this.data.breedIndex >= 0 ? this.data.breedList[this.data.breedIndex] : '',
      birthday: this.data.birthday,
      gender: this.data.genders[this.data.genderIndex],
      localPhotos: this.data.photos.map(p => p.path).filter(Boolean),
      personality,
      topTraits,
      publicProfile: this.data.publicProfile === true
    })
    // 兼容云函数写入成功但客户端拿到空响应的情况：以 pets 的最新记录作为回读结果。
    const pet = createdPet || await service.getMyPet()
    if (!pet || !pet.petId) {
      throw new Error('宠物档案已写入，但暂时无法读取，请到“我的”页查看')
    }
    if (this._alive) this.setData({ stepText: 'AI 正在生成专属数字形象', analyzingProgress: 86 })
    try {
      const generated = await service.generateAvatar(pet.petId)
      return generated || Object.assign({}, pet, { avatarPending: true })
    } catch (value) {
      // 档案已经安全创建；生图资源未开通时保留真实头像，仅自己可见。
      wx.showToast({ title: '数字形象稍后可重试生成', icon: 'none' })
      return Object.assign({}, pet, { avatarPending: true, avatarError: value.message || '' })
    }
  },

  goIsland() {
    wx.switchTab({ url: '/pages/index/index' })
  }
})
