// pages/sync/sync.js —— 上传现实行为视频/照片，云函数 AI 识别并解锁数字能力
const service = require('../../services/cloud.js')
const constants = require('../../utils/constants.js')
const util = require('../../utils/util.js')

Page({
  data: {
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
    stepText: '',
    // 云函数 AI 识别结果 {behavior, confidence, skillKey}
    aiResult: null,
    // AI 不可用时的手动确认模式
    manualMode: false,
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
    service.getMyPet().then(pet => {
      this.setData({ pet })
      if (!pet) {
        wx.showToast({ title: '请先创建宠物档案', icon: 'none' })
      }
    }).catch(() => {})
  },

  pickTab(e) {
    const idx = Number(e.currentTarget.dataset.idx)
    this.setData({ tabIndex: idx, mediaPath: '', thumbPath: '', aiResult: null, manualMode: false, resultSkill: null })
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
        this.setData({
          mediaPath: f.tempFilePath,
          thumbPath: isPhoto ? f.tempFilePath : (f.thumbTempFilePath || ''),
          videoDuration: isPhoto ? '' : (f.duration ? this.formatDur(f.duration) : ''),
          aiResult: null,
          manualMode: false,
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
    this.setData({ analyzing: true, analyzingProgress: 0, stepText: '上传到云存储', aiResult: null, manualMode: false, resultSkill: null })
    const timer = setInterval(() => {
      this.setData({ analyzingProgress: Math.min(95, this.data.analyzingProgress + 5) })
    }, 150)

    try {
      this.setData({ stepText: '上传到云存储' })
      const thumbFileID = this.data.thumbPath ? await service.uploadMedia(this.data.thumbPath, 'syncs') : ''
      const mediaFileID = await service.uploadMedia(this.data.mediaPath, 'syncs')
      this._uploaded = { mediaFileID, thumbFileID }

      this.setData({ stepText: 'AI 正在识别宠物行为', analyzingProgress: 70 })
      const res = await service.callCloud('analyze', {
        mediaFileID: thumbFileID || mediaFileID,
        petName: this.data.pet.name,
        species: this.data.pet.species
      })
      clearInterval(timer)
      this.setData({ analyzing: false })

      if (res && res.ok) {
        this.setData({ aiResult: res })
        this.applyResult(res.skillKey)
      } else {
        // AI 暂不可用 → 由主人手动确认现实行为（真实用户输入）
        wx.showModal({
          title: 'AI 识别暂不可用',
          content: '可能是云开发 AI 未开通。你可以手动确认这次现实行为，效果相同。',
          showCancel: false
        })
        this.setData({ manualMode: true })
      }
    } catch (e) {
      clearInterval(timer)
      this.setData({ analyzing: false })
      wx.showToast({ title: (e.message || e.errMsg || '分析失败').slice(0, 40), icon: 'none' })
    }
  },

  pickManual(e) {
    this.applyResult(e.currentTarget.dataset.key)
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
    const analyzed = this.data.aiResult || this.data.manualMode
    if (!analyzed) {
      this.startAnalysis()
    } else {
      this.confirmSync()
    }
  },

  async confirmSync() {
    const pet = this.data.pet
    if (!pet || this.data.syncing) return
    this.setData({ syncing: true })
    const skillKey = this.data.resultSkill && this.data.resultSkill.key

    try {
      // 1. 更新宠物技能与状态（云端 pets）
      const skills = pet.skills.map(s => {
        if (skillKey && s.key === skillKey) {
          return Object.assign({}, s, { level: (s.level || 0) + 1, locked: false })
        }
        return s
      })
      const newLevel = skillKey ? (pet.skills.find(s => s.key === skillKey).level || 0) + 1 : 0
      await service.updatePet(pet._id, {
        skills,
        memories: (pet.memories || 0) + 1,
        digitalLifeDays: (pet.digitalLifeDays || 1) + 1,
        'status.energy': Math.min(100, (pet.status.energy || 80) + 5),
        'status.mood': Math.min(100, (pet.status.mood || 75) + 3)
      })

      // 2. 写入同步记录（云端 syncs）
      const behavior = this.data.aiResult
        ? this.data.aiResult.behavior
        : (skillKey ? constants.skillName[skillKey] : '日常生活')
      await service.addSync({
        petId: pet.petId,
        behavior,
        skillKey,
        skillLevel: newLevel,
        mediaFileID: (this._uploaded && this._uploaded.mediaFileID) || '',
        thumbFileID: (this._uploaded && this._uploaded.thumbFileID) || ''
      })

      // 3. 生成今日故事（云端 stories，AI 优先，失败用真实数据拼装）
      const areaName = this.data.targetArea || '宠物镇'
      const skillName = this.data.resultSkill ? this.data.resultSkill.name : '新行为'
      let items = []
      let quote = ''
      try {
        const res = await service.callCloud('genStory', {
          petName: pet.name,
          skillName,
          areaName
        })
        if (res && res.ok && res.story) {
          items = res.story.items || []
          quote = res.story.quote || ''
        }
      } catch (e) { /* AI 不可用，走模板 */ }
      if (!items.length) {
        items = [{
          time: util.formatTime(Date.now()),
          title: skillKey ? `解锁「${skillName}」` : '记录新的生活',
          desc: `${pet.name}在${areaName}有了新的经历。`,
          tag: `新地点 · ${areaName}`
        }]
        quote = skillKey ? `掌握「${skillName}」的感觉真棒！` : '又是充实的一天。'
      }
      await service.addStory({ petId: pet.petId, petName: pet.name, items, quote })

      wx.showToast({ title: '已同步到赛博宠物岛', icon: 'success' })
      setTimeout(() => wx.switchTab({ url: '/pages/story/story' }), 800)
    } catch (e) {
      this.setData({ syncing: false })
      wx.showToast({ title: (e.message || '同步失败').slice(0, 40), icon: 'none' })
    }
  }
})
