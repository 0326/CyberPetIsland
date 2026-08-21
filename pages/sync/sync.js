// pages/sync/sync.js —— 上传现实行为视频/照片，云函数 AI 识别并解锁数字能力
const service = require('../../services/cloud.js')
const constants = require('../../utils/constants.js')
const domain = require('../../utils/domain.js')

Page({
  data: {
    navBarHeight: 0,
    tabIndex: 0,
    tabs: [
      { key: 'shoot', label: '拍视频' },
      { key: 'upload', label: '上传视频' },
      { key: 'photo', label: '上传照片' }
    ],
    mediaPath: '',
    thumbPath: '',
    videoDuration: '',
    pet: null,
    speciesEmoji: constants.speciesEmoji,
    analyzing: false,
    analyzingProgress: 0,
    progressStyle: 'width:0%;',
    stepText: '',
    // 云函数 AI 识别结果 {behavior, confidence, skillKey}
    aiResult: null,
    // AI 不可用时的手动确认模式
    manualMode: false,
    manualSkillKey: '',
    manualOptions: [
      { key: 'run', name: '奔跑' },
      { key: 'swim', name: '游泳' },
      { key: 'frisbee', name: '接球/飞盘' },
      { key: 'jump', name: '跳跃' }
    ],
    // 最终确认解锁的能力
    resultSkill: null,
    targetArea: '',
    syncing: false
  },

  onLoad() {
    this.setData({ navBarHeight: getApp().globalData.navBarHeight })
    service.getMyPet().then(pet => {
      this.setData({ pet })
      if (!pet) {
        wx.showToast({ title: '请先创建宠物档案', icon: 'none' })
      }
    }).catch(() => {})
  },

  pickTab(e) {
    const idx = Number(e.currentTarget.dataset.idx)
    this.cleanupUpload()
    this.setData({ tabIndex: idx, mediaPath: '', thumbPath: '', aiResult: null, manualMode: false, manualSkillKey: '', resultSkill: null })
    this.pickMedia()
  },

  pickMedia() {
    const isPhoto = this.data.tabIndex === 2
    wx.chooseMedia({
      count: 1,
      mediaType: isPhoto ? ['image'] : ['video'],
      maxDuration: 30,
      sourceType: ['album', 'camera'],
      success: res => {
        const f = res.tempFiles[0]
        const selectedAt = Date.now()
        this.setData({
          mediaPath: f.tempFilePath,
          thumbPath: isPhoto ? f.tempFilePath : (f.thumbTempFilePath || ''),
          videoDuration: isPhoto ? '' : (f.duration ? this.formatDur(f.duration) : ''),
          aiResult: null,
          manualMode: false,
          manualSkillKey: '',
          eventId: domain.createClientEventId(this.data.pet && this.data.pet.petId || 'pet', selectedAt, f.tempFilePath),
          resultSkill: null
        })
      }
    })
  },

  formatDur(sec) {
    const m = Math.floor(sec / 60)
    const s = Math.floor(sec % 60)
    return `${m < 10 ? '0' + m : m}:${s < 10 ? '0' + s : s}`
  },

  // 开始 AI 分析：上传云存储 → 云函数识别
  async startAnalysis() {
    if (!this.data.mediaPath) {
      wx.showToast({ title: '请先选择视频或照片', icon: 'none' })
      return
    }
    if (!this.data.pet) {
      wx.showToast({ title: '请先创建宠物档案', icon: 'none' })
      return
    }
    this.setData({ analyzing: true, analyzingProgress: 0, progressStyle: 'width:0%;', stepText: '上传到云存储', aiResult: null, manualMode: false, manualSkillKey: '', resultSkill: null })
    const timer = setInterval(() => {
      const next = Math.min(95, this.data.analyzingProgress + 5)
      this.setData({ analyzingProgress: next, progressStyle: `width:${next}%;` })
    }, 150)

    try {
      this.setData({ stepText: '上传到云存储' })
      let mediaFileID = this._uploaded && this._uploaded.mediaFileID
      if (!mediaFileID) {
        mediaFileID = await service.uploadMedia(this.data.mediaPath, 'syncs')
        this._uploaded = { mediaFileID, thumbFileID: '' }
      }
      const needsThumb = this.data.thumbPath && this.data.thumbPath !== this.data.mediaPath
      let thumbFileID = this._uploaded && this._uploaded.thumbFileID || ''
      if (needsThumb && !thumbFileID) thumbFileID = await service.uploadMedia(this.data.thumbPath, 'syncs')
      this._uploaded = { mediaFileID, thumbFileID }

      this.setData({ stepText: 'AI 正在识别宠物行为', analyzingProgress: 70, progressStyle: 'width:70%;' })
      const res = await service.analyzeBehavior({
        mediaFileID,
        petId: this.data.pet.petId,
        mediaType: this.data.videoDuration ? 'video' : 'image'
      })
      clearInterval(timer)
      this.setData({ analyzing: false })

      if (res) {
        this.setData({ aiResult: res })
        this.applyResult(res.skillKey)
      }
    } catch (e) {
      clearInterval(timer)
      this.setData({ analyzing: false })
      // 媒体已上传后，识别模型或其临时集合异常都只降级为主人确认，不阻断同步。
      if (this._uploaded && this._uploaded.mediaFileID) {
        wx.showModal({
          title: 'AI 识别暂不可用',
          content: '媒体已经安全上传。请由主人明确选择这次现实行为，再完成同步。',
          showCancel: false
        })
        this.setData({ manualMode: true, aiResult: null, resultSkill: null })
      } else {
        wx.showToast({ title: (e.message || e.errMsg || '分析失败').slice(0, 40), icon: 'none' })
      }
    }
  },

  pickManual(e) {
    const key = e.currentTarget.dataset.key
    this.setData({ manualSkillKey: key })
    this.applyResult(key)
  },

  // 将识别/确认的能力应用到结果卡片
  applyResult(skillKey) {
    if (!skillKey) {
      // 行为不属于四大能力（进食/睡觉等）→ 记为生活记录
      this.setData({ resultSkill: null, targetArea: '' })
      return
    }
    const area = constants.areaOfSkill(skillKey)
    const cur = this.data.pet.skills.find(s => s.key === skillKey)
    this.setData({
      resultSkill: { key: skillKey, name: constants.skillName[skillKey], nextLevel: (cur ? cur.level : 0) + 1 },
      targetArea: area ? area.name : ''
    })
  },

  // 主按钮：未分析 → 开始分析；已出结果 → 确认同步
  onMainAction() {
    if (this.data.analyzing || this.data.syncing) return
    const analyzed = domain.canConfirmSync(this.data)
    if (!analyzed) {
      if (this.data.manualMode) wx.showToast({ title: '请先选择这次现实行为', icon: 'none' })
      else this.startAnalysis()
    } else {
      this.confirmSync()
    }
  },

  async confirmSync() {
    const pet = this.data.pet
    if (!pet || this.data.syncing) return
    this.setData({ syncing: true })
    try {
      const result = await service.commitSync({
        eventId: this.data.eventId,
        petId: pet.petId,
        analysisId: this.data.aiResult && this.data.aiResult.analysisId || '',
        manual: this.data.manualMode,
        manualSkillKey: this.data.manualSkillKey,
        mediaFileID: (this._uploaded && this._uploaded.mediaFileID) || '',
        thumbFileID: (this._uploaded && this._uploaded.thumbFileID) || ''
      })
      this._committed = true
      this._uploaded = null
      if (result.pet) this.setData({ pet: result.pet })
      wx.showToast({ title: result.duplicate ? '这次记录已同步' : '已同步到赛博宠物岛', icon: 'success' })
      setTimeout(() => wx.switchTab({ url: '/pages/story/story' }), 800)
    } catch (e) {
      this.setData({ syncing: false })
      wx.showToast({ title: (e.message || '同步失败').slice(0, 40), icon: 'none' })
    }
  },

  cleanupUpload() {
    if (this._committed || !this._uploaded) return
    const files = [this._uploaded.mediaFileID, this._uploaded.thumbFileID].filter(Boolean)
    this._uploaded = null
    service.deleteMedia(files)
  },

  onUnload() {
    this.cleanupUpload()
  }
})
