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
  { key: 'town', name: '宠物镇', desc: '新手小镇，欢迎每一位数字宠物', requiredSkill: null, pos: { left: 50, top: 45 }, emoji: '🏡' },
  { key: 'grass', name: '自由草原', desc: '开阔草原，可体验追逐与跑酷', requiredSkill: 'run', pos: { left: 15, top: 58 }, emoji: '🐾' },
  { key: 'bay', name: '蓝湾', desc: '阳光海湾，需要水中能力进入', requiredSkill: 'swim', pos: { left: 62, top: 80 }, emoji: '💦' },
  { key: 'forest', name: '森林秘境', desc: '尚未解锁', requiredSkill: 'frisbee', pos: { left: 60, top: 55 }, emoji: '🌳', locked: true },
  { key: 'cloud', name: '云顶山谷', desc: '尚未解锁', requiredSkill: 'jump', pos: { left: 30, top: 30 }, emoji: '⛰️', locked: true }
]

const speciesEmoji = { '猫': '🐱', '狗': '🐕', '兔': '🐇', '鸟': '🐦', '其他': '🐾' }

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
  relationOf,
  exploreAreas,
  areaOfSkill,
  lockedSkill,
  hasSkill
}
