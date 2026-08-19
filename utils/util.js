// utils/util.js

function formatNumber(n) {
  return Number(n).toString().padStart(2, '0')
}

function formatTime(date) {
  const d = date instanceof Date ? date : new Date(date)
  return `${formatNumber(d.getHours())}:${formatNumber(d.getMinutes())}`
}

function relativeDay(date) {
  const d = date instanceof Date ? date : new Date(date)
  const today = new Date()
  const sameDay = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate()
  if (sameDay) return '今天'
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

// 系统为宠物生成唯一 Pet ID
function genPetId() {
  const rand = Math.floor(1000 + Math.random() * 9000)
  return `CPI-${rand}`
}

module.exports = {
  formatNumber,
  formatTime,
  relativeDay,
  genPetId
}
