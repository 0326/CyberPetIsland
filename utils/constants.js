// utils/constants.js —— 业务常量与纯函数（不含任何假数据）
const personalityTraits = [
  { key: 'curious', label: '好奇' },
  { key: 'active', label: '活跃' },
  { key: 'social', label: '社交' },
  { key: 'brave', label: '勇敢' }
]

const skillIcon = { run: '🏃', swim: '🏊', frisbee: '🪃', jump: '🦘' }
const skillName = { run: '奔跑', swim: '游泳', frisbee: '飞盘', jump: '跳跃' }

// 岛屿区域（pos 为地图坐标百分比）
const areaCatalog = [
  { key: 'town', name: '宠物镇', desc: '新手小镇，欢迎每一位数字宠物', requiredSkill: null, pos: { left: 48, top: 50 }, emoji: '🏡' },
  { key: 'grass', name: '自由草原', desc: '开阔草原，可体验追逐与跑酷', requiredSkill: 'run', pos: { left: 22, top: 67 }, emoji: '🐾' },
  { key: 'bay', name: '蓝湾', desc: '阳光海湾，需要水中能力进入', requiredSkill: 'swim', pos: { left: 70, top: 78 }, emoji: '💦' },
  { key: 'forest', name: '森林秘境', desc: '尚未解锁', requiredSkill: 'frisbee', pos: { left: 68, top: 35 }, emoji: '🌳', locked: true },
  { key: 'cloud', name: '云顶山谷', desc: '尚未解锁', requiredSkill: 'jump', pos: { left: 50, top: 16 }, emoji: '⛰️', locked: true }
]

const speciesEmoji = { '猫': '🐱', '狗': '🐕', '兔': '🐇', '鸟': '🐦', '其他': '🐾' }

// 创建档案时支持的物种与常用品种
const speciesList = ['猫', '狗']
const breedCatalog = {
  '猫': [
    '中华田园猫', '英国短毛猫', '蓝猫', '蓝白', '金渐层', '银渐层',
    '美国短毛猫', '布偶猫', '暹罗猫', '加菲猫', '波斯猫', '缅因猫', '无毛猫', '其他'
  ],
  '狗': [
    '中华田园犬', '金毛', '拉布拉多', '泰迪', '比熊', '柯基', '博美',
    '柴犬', '边牧', '萨摩耶', '哈士奇', '阿拉斯加', '雪纳瑞', '法斗', '约克夏', '马尔济斯', '其他'
  ]
}

// 由生日推算年龄描述：<1 岁按月，>=1 岁按“X 岁 Y 个月”
function ageFromBirthday(birthday) {
  if (typeof birthday !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) return ''
  const start = new Date(birthday.replace(/-/g, '/'))
  const now = new Date()
  if (isNaN(start.getTime()) || start > now) return ''
  let months = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth())
  if (now.getDate() < start.getDate()) months -= 1
  if (months < 0) months = 0
  const years = Math.floor(months / 12)
  const rest = months % 12
  if (years <= 0) return rest <= 0 ? '刚出生' : `${rest} 个月`
  if (rest === 0) return `${years} 岁`
  return `${years} 岁 ${rest} 个月`
}

// 关系等级：由共同经历的亲密度决定
function relationOf(intimacy) {
  if (intimacy <= 20) return '刚认识'
  if (intimacy <= 50) return '认识'
  if (intimacy <= 75) return '好友'
  return '挚友'
}

function exploreAreas(skills) {
  return areaCatalog.map(area => {
    let unlocked = !area.requiredSkill
    if (area.requiredSkill) {
      const s = (skills || []).find(x => x.key === area.requiredSkill)
      unlocked = !!s && !s.locked && s.level >= 1
    }
    return Object.assign({}, area, { unlocked })
  })
}

function areaOfSkill(skillKey) {
  return areaCatalog.find(a => a.requiredSkill === skillKey) || null
}

// 第一个未解锁的现实能力（用于生成现实挑战）
function lockedSkill(pet) {
  return ((pet && pet.skills) || []).find(s => s.locked) || null
}

function hasSkill(pet, key) {
  const s = ((pet && pet.skills) || []).find(x => x.key === key)
  return !!s && !s.locked && s.level >= 1
}

module.exports = {
  personalityTraits,
  skillIcon,
  skillName,
  areaCatalog,
  speciesEmoji,
  speciesList,
  breedCatalog,
  ageFromBirthday,
  relationOf,
  exploreAreas,
  areaOfSkill,
  lockedSkill,
  hasSkill
}
