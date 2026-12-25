import { LUNAR_INFO } from "./lunarTable"
import type { WidgetConfig } from "./config"

export type HolidayCategory = "legal" | "folk" | "intl" | "exclusive"

export interface HolidayItem {
  name: string
  /** 距今天数，0 = 今天 */
  diff: number
  /** 同一天时的排序权重 */
  priority: number
}

export type HolidayGroups = Record<HolidayCategory, HolidayItem[]>

const DAY_MS = 86400000
/** 1900-01-31 的天序号（农历 1900 年正月初一） */
const LUNAR_BASE = Math.floor(Date.UTC(1900, 0, 31) / DAY_MS)

/** 24 节气相对基准的分钟偏移（移植自 Countdown.js） */
const SOLAR_TERM_MINUTES = [
  0, 21208, 42467, 63836, 85337, 107014, 128867, 150921, 173149, 195551,
  218072, 240693, 263343, 285989, 308563, 331033, 353350, 375494, 397447,
  419210, 440795, 462224, 483532, 504758,
]

/** 公历 → 天序号（UTC，避免时区漂移） */
function dayIndex(y: number, m: number, d: number): number {
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS)
}

/** 第 n 个节气（1 起）→ 天序号 */
function solarTermDay(y: number, n: number): number {
  const ms =
    31556925974.7 * (y - 1900) +
    SOLAR_TERM_MINUTES[n - 1] * 60000 +
    Date.UTC(1900, 0, 6, 2, 5)
  // 原脚本按 UTC+8 取日期，这里统一到东八区
  return Math.floor((ms + 8 * 3600000) / DAY_MS)
}

function lunarLeapMonth(y: number): number {
  const idx = y - 1900
  if (idx < 0 || idx >= LUNAR_INFO.length) return 0
  return LUNAR_INFO[idx] & 0xf
}

function lunarMonthDays(y: number, m: number): number {
  const idx = y - 1900
  if (idx < 0 || idx >= LUNAR_INFO.length) return 30
  return LUNAR_INFO[idx] & (0x10000 >> m) ? 30 : 29
}

function lunarYearDays(y: number): number {
  const idx = y - 1900
  if (idx < 0 || idx >= LUNAR_INFO.length) return 365
  let sum = 348
  for (let i = 0x8000; i > 0x8; i >>= 1) {
    sum += LUNAR_INFO[idx] & i ? 1 : 0
  }
  return sum + (lunarLeapMonth(y) ? (LUNAR_INFO[idx] & 0x10000 ? 30 : 29) : 0)
}

let maxInitYear = 1900
const lunarYearStarts = new Map<number, number>([[1900, 0]])

function lunarYearStart(y: number): number {
  while (maxInitYear < y) {
    const cur = lunarYearStarts.get(maxInitYear) ?? 0
    lunarYearStarts.set(maxInitYear + 1, cur + lunarYearDays(maxInitYear))
    maxInitYear++
  }
  return lunarYearStarts.get(y) ?? 0
}

/** 农历 → 天序号 */
function lunarDayIndex(y: number, m: number, d: number): number {
  let offset = lunarYearStart(y)
  const leap = lunarLeapMonth(y)
  for (let i = 1; i < m; i++) {
    offset += lunarMonthDays(y, i)
    if (leap > 0 && i === leap) {
      offset += LUNAR_INFO[y - 1900] & 0x10000 ? 30 : 29
    }
  }
  return LUNAR_BASE + offset + d - 1
}

/** 第 n 个周日/周几（w: 0=周日）→ 天序号 */
function weekDayIndex(y: number, m: number, n: number, w: number): number {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  let delta = w - first
  if (delta < 0) delta += 7
  return dayIndex(y, m, 1) + delta + (n - 1) * 7
}

function parseMonthDay(value: string, y: number): number | null {
  const m = (value || "").trim().match(/^(\d{1,2})\/(\d{1,2})$/)
  if (!m) return null
  const month = Number(m[1])
  const day = Number(m[2])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const test = new Date(Date.UTC(y, month - 1, day))
  if (test.getUTCMonth() + 1 !== month || test.getUTCDate() !== day) return null
  return dayIndex(y, month, day)
}

type FestEntry = { name: string; day: number; duration: number; priority?: number }

/** 重点节日的排序权重（移植自 Egern Countdown.js） */
const SPECIAL_PRIORITY: Record<string, number> = {
  春节: 10,
  国庆节: 9,
  元旦: 7,
  清明节: 7,
  端午节: 7,
  中秋节: 7,
  除夕: 6,
  春假: 6,
  秋假: 6,
}

/** 类别基础权重 */
const BASE_PRIORITY: Record<HolidayCategory, number> = {
  legal: 3,
  folk: 2,
  intl: 1,
  exclusive: 2,
}

function buildFestEntries(y: number, config: WidgetConfig): Record<HolidayCategory, FestEntry[]> {
  const qingmingOverride = parseMonthDay(config.holidayQingming || "", y)
  const qingmingDay = qingmingOverride ?? solarTermDay(y, 7)

  const legal: FestEntry[] = [
    { name: "元旦", day: dayIndex(y, 1, 1), duration: 1 },
    { name: "春节", day: lunarDayIndex(y, 1, 1), duration: 3 },
    { name: "清明节", day: qingmingDay, duration: 1 },
    { name: "劳动节", day: dayIndex(y, 5, 1), duration: 1 },
    { name: "端午节", day: lunarDayIndex(y, 5, 5), duration: 1 },
    { name: "中秋节", day: lunarDayIndex(y, 8, 15), duration: 1 },
    { name: "国庆节", day: dayIndex(y, 10, 1), duration: 3 },
  ]

  if (config.holidaySchoolBreaks) {
    const spring =
      parseMonthDay(config.holidaySpringBreak || "", y) ?? qingmingDay - 3
    if (Number.isFinite(spring)) legal.push({ name: "春假", day: spring, duration: 3 })

    const autumn = parseMonthDay(config.holidayAutumnBreak || "", y)
    if (autumn !== null) legal.push({ name: "秋假", day: autumn, duration: 3 })
  }

  const folk: FestEntry[] = [
    { name: "元宵节", day: lunarDayIndex(y, 1, 15), duration: 1 },
    { name: "龙抬头", day: lunarDayIndex(y, 2, 2), duration: 1 },
    { name: "七夕节", day: lunarDayIndex(y, 7, 7), duration: 1 },
    { name: "中元节", day: lunarDayIndex(y, 7, 15), duration: 1 },
    { name: "重阳节", day: lunarDayIndex(y, 9, 9), duration: 1 },
    { name: "寒衣节", day: lunarDayIndex(y, 10, 1), duration: 1 },
    { name: "腊八节", day: lunarDayIndex(y, 12, 8), duration: 1 },
    { name: "小年", day: lunarDayIndex(y, 12, 23), duration: 1 },
    { name: "除夕", day: lunarDayIndex(y, 12, lunarMonthDays(y, 12)), duration: 1 },
  ]

  const intl: FestEntry[] = [
    { name: "情人节", day: dayIndex(y, 2, 14), duration: 1 },
    { name: "妇女节", day: dayIndex(y, 3, 8), duration: 1 },
    { name: "母亲节", day: weekDayIndex(y, 5, 2, 0), duration: 1 },
    { name: "儿童节", day: dayIndex(y, 6, 1), duration: 1 },
    { name: "父亲节", day: weekDayIndex(y, 6, 3, 0), duration: 1 },
    { name: "万圣节", day: dayIndex(y, 10, 31), duration: 1 },
    { name: "感恩节", day: weekDayIndex(y, 11, 4, 4), duration: 1 },
    { name: "平安夜", day: dayIndex(y, 12, 24), duration: 1 },
    { name: "圣诞节", day: dayIndex(y, 12, 25), duration: 1 },
  ]

  const exclusive: FestEntry[] = []
  const custom: Array<[string, string]> = [
    [config.exclusive1Name, config.exclusive1Date],
    [config.exclusive2Name, config.exclusive2Date],
    [config.exclusive3Name, config.exclusive3Date],
  ]
  for (const [name, dateStr] of custom) {
    const trimmed = (name || "").trim()
    if (!trimmed) continue
    const day = parseMonthDay(dateStr || "", y)
    if (day === null) continue
    exclusive.push({ name: trimmed, day, duration: 1 })
  }

  return { legal, folk, intl, exclusive }
}

/** 构建四类节日的未来倒计时（按天数升序） */
export function buildHolidayGroups(config: WidgetConfig, now = new Date()): HolidayGroups {
  const todayDay = dayIndex(now.getFullYear(), now.getMonth() + 1, now.getDate())
  const categories: HolidayCategory[] = ["legal", "folk", "intl", "exclusive"]
  const seen: Record<HolidayCategory, Set<string>> = {
    legal: new Set(),
    folk: new Set(),
    intl: new Set(),
    exclusive: new Set(),
  }
  const groups: HolidayGroups = { legal: [], folk: [], intl: [], exclusive: [] }

  for (const y of [now.getFullYear(), now.getFullYear() + 1]) {
    const entries = buildFestEntries(y, config)
    for (const cat of categories) {
      for (const entry of entries[cat]) {
        if (seen[cat].has(entry.name)) continue
        const diff = entry.day - todayDay
        const priority = SPECIAL_PRIORITY[entry.name] ?? BASE_PRIORITY[cat]
        // 落在节日持续期内（含今天）按今天算，否则只保留未来
        if (diff > 0) {
          seen[cat].add(entry.name)
          groups[cat].push({ name: entry.name, diff, priority })
        } else if (diff > -entry.duration) {
          seen[cat].add(entry.name)
          groups[cat].push({ name: entry.name, diff: 0, priority })
        }
      }
    }
  }

  for (const cat of categories) {
    if (config.holidayPrioritySort) {
      groups[cat].sort((a, b) => a.diff - b.diff || b.priority - a.priority)
    } else {
      groups[cat].sort((a, b) => a.diff - b.diff)
    }
  }
  return groups
}

/** 今天是否节日 / 周末（用于背景变色） */
export function getHolidayThemeKind(
  config: WidgetConfig,
  now = new Date()
): "festival" | "weekend" | null {
  if (!config.holidayWeekendTheme) return null
  const groups = buildHolidayGroups(config, now)
  const isFestival = (["legal", "folk", "intl", "exclusive"] as const).some(cat =>
    groups[cat].some(item => item.diff === 0)
  )
  if (isFestival) return "festival"
  const day = now.getDay()
  return day === 0 || day === 6 ? "weekend" : null
}

/** 倒计时文案：今天 / N天后 */
export function formatHolidayDiff(diff: number): string {
  return diff <= 0 ? "今天" : `${diff}天`
}
