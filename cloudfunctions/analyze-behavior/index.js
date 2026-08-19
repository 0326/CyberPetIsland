// 云函数：analyze-behavior
// 数据库集合（pets/syncs/stories/friends）在本函数内自动创建，无需手动建表
// 1) setup         初始化集合并返回调用者 openid
// 2) getOtherPets  跨用户读取其他宠物（管理员权限，小程序端受安全规则限制读不到别人的数据）
// 3) analyze       调用云开发 AI（多模态）识别现实宠物行为
// 4) genStory      调用云开发 AI 生成今日故事
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command
const COLLECTIONS = ['pets', 'syncs', 'stories', 'friends']

// 现实行为 → 数字能力
const BEHAVIOR_SKILL = {
  '奔跑': 'run',
  '游泳': 'swim',
  '接球': 'frisbee',
  '飞盘': 'frisbee',
  '跳跃': 'jump'
}

// 实例级缓存：热启动时不重复建表
let collectionsReady = false
async function ensureCollections() {
  if (collectionsReady) return
  for (const name of COLLECTIONS) {
    try {
      await db.createCollection(name)
    } catch (e) {
      /* 集合已存在，忽略 */
    }
  }
  collectionsReady = true
}

// 兼容不同版本 AI SDK 的返回结构
function collectText(res) {
  if (!res) return ''
  if (res.textList && typeof res.textList.join === 'function') return res.textList.join('')
  if (res.data && res.data.choices && res.data.choices[0]) {
    return (res.data.choices[0].message && res.data.choices[0].message.content) || ''
  }
  if (typeof res.content === 'string') return res.content
  if (typeof res === 'string') return res
  return ''
}

async function callAI(messages, vision) {
  const ai = cloud.extend && cloud.extend.AI
  if (!ai || !ai.createModel) {
    throw new Error('云开发 AI 不可用：请在云开发控制台开通 AI 能力，并使用最新版 wx-server-sdk')
  }
  const model = ai.createModel('hunyuan-open')
  const res = await model.streamText({
    data: {
      model: vision ? 'hunyuan-vision' : 'hunyuan-lite',
      messages
    }
  })
  return collectText(res)
}

function parseJSON(text) {
  if (!text) return null
  const m = text.match(/\{[\s\S]*\}/)
  if (!m) return null
  try {
    return JSON.parse(m[0])
  } catch (e) {
    return null
  }
}

// 随机打乱（模拟 Pet Agent 自主偶遇）
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = list[i]; list[i] = list[j]; list[j] = t
  }
  return list
}

exports.main = async event => {
  const action = event.action
  try {
    // 任何 action 进入前都确保集合存在（自动建表）
    await ensureCollections()

    /* ---------- 初始化集合 + 返回 openid ---------- */
    if (action === 'setup') {
      const wxContext = cloud.getWXContext()
      return { ok: true, openid: wxContext.OPENID, collections: COLLECTIONS }
    }

    /* ---------- 跨用户读取其他宠物（社交：自主遇见） ---------- */
    if (action === 'getOtherPets') {
      const wxContext = cloud.getWXContext()
      const limit = Math.min(Number(event.limit) || 2, 10)
      const res = await db.collection('pets')
        .where({ _openid: _.neq(wxContext.OPENID) })
        .limit(limit)
        .get()
      // 只返回社交展示所需字段（隐私最小化）
      const pets = shuffle((res.data || []).map(p => ({
        petId: p.petId,
        name: p.name,
        avatar: p.avatar || '',
        species: p.species || '其他'
      })))
      return { ok: true, pets }
    }

    /* ---------- AI 识别现实行为 ---------- */
    if (action === 'analyze') {
      const { mediaFileID, petName, species } = event
      let url = ''
      if (mediaFileID) {
        const r = await cloud.getTempFileURL({ fileList: [mediaFileID] })
        url = r.fileList && r.fileList[0] ? r.fileList[0].tempFileURL : ''
      }
      const content = [{
        type: 'text',
        text: `这是宠物「${petName || ''}」（${species || '宠物'}）的照片。请判断它正在做什么，` +
          '候选行为：奔跑、游泳、接球、飞盘、跳跃、进食、睡觉、玩耍。' +
          '只返回 JSON，格式：{"behavior":"行为","confidence":0到100的整数}'
      }]
      if (url) content.push({ type: 'image_url', image_url: { url } })
      const text = await callAI([{ role: 'user', content }], true)
      const parsed = parseJSON(text)
      if (!parsed || !parsed.behavior) {
        return { ok: false, error: 'AI_PARSE_FAILED', raw: (text || '').slice(0, 200) }
      }
      return {
        ok: true,
        behavior: parsed.behavior,
        confidence: Number(parsed.confidence) || 0,
        skillKey: BEHAVIOR_SKILL[parsed.behavior] || null
      }
    }

    /* ---------- AI 生成今日故事 ---------- */
    if (action === 'genStory') {
      const { petName, skillName, areaName, friendName } = event
      const prompt = `宠物「${petName}」今天在赛博宠物岛的${areaName}因为新技能「${skillName}」有了新的经历` +
        (friendName ? `，和宠友「${friendName}」一起探索` : '') +
        '。请为它的主人生成今日故事。只返回 JSON，格式：' +
        '{"items":[{"time":"HH:MM","title":"标题","desc":"一两句描述","tag":"标签"}]（2到3条），"quote":"宠物第一人称的一句感受"}'
      const text = await callAI([{ role: 'user', content: prompt }], false)
      const parsed = parseJSON(text)
      if (!parsed || !Array.isArray(parsed.items) || !parsed.items.length) {
        return { ok: false, error: 'AI_PARSE_FAILED' }
      }
      return { ok: true, story: parsed }
    }

    return { ok: false, error: 'UNKNOWN_ACTION' }
  } catch (e) {
    return { ok: false, error: 'CLOUD_ERROR', message: e.message }
  }
}
