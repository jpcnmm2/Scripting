import { cacheGet, cacheSet, cacheDel, type WidgetConfig } from "./config"
import { getSkyconLabel, getCaiyunIconFile } from "./theme"

// 运行时（主脚本与 widget 扩展）已提供 fetch / AbortSignal，但 Scripting 的类型声明里没有，
// 这里补一份最小声明，避免 diagnostics 恒报 "Cannot find name 'fetch'"。
declare const fetch: (
  input: string,
  init?: { headers?: Record<string, string>; signal?: any }
) => Promise<{
  ok: boolean
  status: number
  text(): Promise<string>
  json(): Promise<any>
}>
declare const AbortSignal: { timeout(ms: number): any }

export interface HourlyTempItem {
  datetime: string
  value: number
}

export interface HourlyRainItem {
  datetime: string
  value: number
}

export interface DailyTempItem {
  date: string
  max: number
  min: number
}

export interface DailySkyconItem {
  date: string
  value: string
}

export interface AstroItem {
  date: string
  sunrise: { time: string }
  sunset: { time: string }
}

export interface CaiyunAlertItem {
  title: string
  description?: string
  /** 彩云 H5 预警码：前两位类型（01-16），后两位等级（01蓝 02黄 03橙 04红） */
  code?: string
}

export interface CaiyunResponse {
  status?: string
  result?: {
    alert?: {
      content?: CaiyunAlertItem[]
    }
    realtime?: {
      temperature: number
      apparent_temperature?: number
      humidity?: number
      wind?: {
        speed?: number
        direction?: number
      }
      skycon: string
      precipitation?: {
        local?: {
          status?: string
          datasource?: string
          intensity?: number
        }
        nearest?: {
          status?: string
          distance?: number
          intensity?: number
        }
      }
      life_index?: {
        comfort?: {
          index: number
          desc: string
        }
      }
      air_quality?: {
        aqi?: {
          chn: number
          usa: number
        }
        description?: {
          chn: string
          usa?: string
        }
      }
    }
    minutely?: {
      probability?: number[]
      description?: string
    }
    hourly?: {
      temperature?: HourlyTempItem[]
      precipitation?: HourlyRainItem[]
      skycon?: DailySkyconItem[]
    }
    daily?: {
      temperature?: DailyTempItem[]
      skycon?: DailySkyconItem[]
      astro?: AstroItem[]
    }
    forecast_keypoint?: string
  }
}

export interface LunarInfo {
  infoLunarText: string
  holidayText: string
}

const LUNAR_DAY_NAMES = [
  "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
  "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
  "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
]

/** 农历日数字转中文（“十月30” → “十月三十”，幂等） */
export function normalizeLunarText(raw: string): string {
  const text = (raw || "").trim()
  if (!text) return text
  const m = text.match(/^(.+?月)(\d{1,2})$/)
  if (!m) return text
  const day = Number(m[2])
  if (!Number.isFinite(day) || day < 1 || day > 30) return text
  return m[1] + LUNAR_DAY_NAMES[day - 1]
}

function joinLunar(lunar: LunarInfo): string {
  const main = normalizeLunarText(lunar.infoLunarText)
  return [main, lunar.holidayText].filter(Boolean).join(" ")
}

export interface HitokotoData {
  hitokoto: string
  from: string
  from_who: string | null
}

export interface CalendarItemModel {
  id: string
  title: string
  timeText: string
  isSoon: boolean
  color: string
}

export interface LocationAreaModel {
  city: string
  district: string
  street: string
}

export interface HourlyDisplayItem {
  label: string
  temp: number
  ratio: number
  isRain: boolean
  symbol: string
  iconFile: string | null
}

export interface DailyDisplayItem {
  weekday: string
  symbol: string
  iconFile: string | null
  min: number
  max: number
}

export interface WidgetModel {
  isNight: boolean
  locationArea: LocationAreaModel | null
  dateTitle: string
  weekInfo: string
  weekDayText: string
  lunarText: string
  realtimeSymbol: string
  realtimeIconFile: string | null
  skycon: string
  weatherText: string
  currentTemp: number
  todayMin: number
  todayMax: number
  tempProgress: number
  aqiValue: number
  aqiDesc: string
  aqiColor: string
  apparentTemp: number
  humidity: number
  windLevel: number
  showYY: boolean
  events: CalendarItemModel[]
  hitokoto: HitokotoData | null
  hourly: HourlyDisplayItem[]
  daily: DailyDisplayItem[]
  bottomText: string
  alertShort?: string
  /** 彩云 H5 格式预警文案（如「大风黄色预警」） */
  alertLabel?: string
  /** 彩云 H5 预警图标文件名（如 yellow_05.png） */
  alertIconFile?: string
  isAlert: boolean
  updatedAt: string
  calendarError?: string
  errorMessage?: string
}

export function provideSymbol(cond: string, night = false): string {
  const symbols: Record<string, string> = {
    CLEAR_DAY: "sun.max.fill",
    CLEAR_NIGHT: "moon.stars.fill",
    PARTLY_CLOUDY_DAY: "cloud.sun.fill",
    PARTLY_CLOUDY_NIGHT: "cloud.moon.fill",
    CLOUDY: "cloud.fill",
    // 霾三档：弱→描边日照，中→实心日照，重→烟尘云
    LIGHT_HAZE: night ? "cloud.fog" : "sun.haze",
    MODERATE_HAZE: night ? "cloud.fog.fill" : "sun.haze.fill",
    HEAVY_HAZE: "smoke.fill",
    // 雨四档：毛毛雨→雨→大雨→暴雨（雷雨云，本机没有 cloud.monsoon）
    LIGHT_RAIN: "cloud.drizzle.fill",
    MODERATE_RAIN: "cloud.rain.fill",
    HEAVY_RAIN: "cloud.heavyrain.fill",
    STORM_RAIN: "cloud.bolt.rain.fill",
    // 雪四档：小雪用描边云，中雪实心，大雪风雪，暴雪雪花
    LIGHT_SNOW: "cloud.snow",
    MODERATE_SNOW: "cloud.snow.fill",
    HEAVY_SNOW: "wind.snow",
    STORM_SNOW: "snowflake",
    FOG: "cloud.fog.fill",
    DUST: night ? "cloud.fog" : "sun.dust",
    SAND: night ? "cloud.fog.fill" : "sun.dust.fill",
    WIND: "wind",
  }
  return symbols[cond] ?? "cloud.fill"
}

/**
 * 彩云雷达降水强度（mm/h）→ 雨量等级：
 * 0.0313 以下无有效降水；0.0313–0.25 小雨；0.25–0.35 中雨；
 * 0.35–0.48 大雨；0.48–1.0 暴雨；1.0 以上大暴雨。
 */
export function rainLevelText(intensity: number): string {
  if (!(intensity >= 0.0313)) return ""
  if (intensity < 0.25) return "小雨"
  if (intensity < 0.35) return "中雨"
  if (intensity < 0.48) return "大雨"
  if (intensity < 1) return "暴雨"
  return "大暴雨"
}

/**
 * 实时天气现象文字：雪天按 skycon 分级（强度值对雪不适用），
 * 雨/其它天气优先用雷达实测强度判定，比 skycon 的粗分更贴近此刻实况。
 */
export function buildWeatherText(skycon: string, intensity: number): string {
  const cat = (skycon || "").toUpperCase()
  const label = getSkyconLabel(skycon)
  // 雪的强度值不是液态当量，直接用 skycon 分级
  if (cat.includes("SNOW")) return label
  // 雨类：优先用雷达实测强度细分（实测 0 时回退 skycon）
  if (cat.includes("RAIN")) return rainLevelText(intensity) || label
  // 阴 / 多云时若实测正在降水，升级成强度文字；晴、霾、雾、沙尘不覆盖
  if (cat === "CLOUDY" || cat.includes("PARTLY_CLOUDY")) {
    return rainLevelText(intensity) || label
  }
  return label
}

/** 预警类型关键词（长的放前面，避免“雷雨大风”被拆成“大风”） */
const ALERT_KINDS = [
  "森林火险",
  "道路结冰",
  "雷雨大风",
  "强对流",
  "地质灾害",
  "沙尘暴",
  "雷电",
  "暴雨",
  "暴雪",
  "大风",
  "高温",
  "寒潮",
  "大雾",
  "霾",
  "台风",
  "霜冻",
  "冰雹",
  "干旱",
]

const ALERT_LEVELS: Array<[string, string]> = [
  ["蓝色", "蓝警"],
  ["黄色", "黄警"],
  ["橙色", "橙警"],
  ["红色", "红警"],
]

/**
 * 预警标题压缩，总长始终 ≤6 字：
 * - 四字类型（雷雨大风/道路结冰）→ 配 2 字级别：`道路结冰黄警`
 * - 两字类型（大风/雷电）→ 配 4 字级别：`大风黄色预警`
 */
export function shortenAlertTitle(title: string): string | null {
  const text = (title || "").trim()
  if (!text) return null
  const level = ALERT_LEVELS.find(([word]) => text.includes(word))
  if (!level) return null
  const kind = ALERT_KINDS.find(word => text.includes(word)) ?? "气象"
  const suffix = kind.length >= 4 ? level[1] : `${level[0]}预警`
  return `${kind}${suffix}`
}

/** 彩云 H5 预警：类型编号（前两位）→ 中文名 */
const ALERT_TYPE_NAMES: Record<string, string> = {
  "01": "台风",
  "02": "暴雨",
  "03": "暴雪",
  "04": "寒潮",
  "05": "大风",
  "06": "沙尘暴",
  "07": "高温",
  "08": "干旱",
  "09": "雷电",
  "10": "冰雹",
  "11": "霜冻",
  "12": "大雾",
  "13": "霾",
  "14": "道路结冰",
  "15": "森林火灾",
  "16": "雷雨大风",
}

/** 彩云 H5 预警：等级编号（后两位）→ 颜色与中文 */
const ALERT_LEVEL_INFO: Record<string, { color: string; title: string }> = {
  "01": { color: "blue", title: "蓝色" },
  "02": { color: "yellow", title: "黄色" },
  "03": { color: "orange", title: "橙色" },
  "04": { color: "red", title: "红色" },
}

/** 类型中文名 → H5 编号（无 code 时从标题回退解析） */
const ALERT_TYPE_CODES: Record<string, string> = {
  台风: "01",
  暴雨: "02",
  暴雪: "03",
  寒潮: "04",
  大风: "05",
  沙尘暴: "06",
  高温: "07",
  干旱: "08",
  雷电: "09",
  冰雹: "10",
  霜冻: "11",
  大雾: "12",
  霾: "13",
  道路结冰: "14",
  森林火灾: "15",
  森林火险: "15",
  雷雨大风: "16",
}

/** 等级中文词 → 等级编号 */
const ALERT_LEVEL_CODES: Record<string, string> = {
  蓝色: "01",
  黄色: "02",
  橙色: "03",
  红色: "04",
}

/** 把预警解析为彩云 H5 显示格式：完整文案 + 等级配色图标文件 */
export function parseAlertDisplay(alert: CaiyunAlertItem): { label: string; iconFile: string | null } | null {
  const code = (alert.code || "").trim()
  let typeCode = ""
  let levelCode = ""
  if (/^\d{4}$/.test(code)) {
    typeCode = code.slice(0, 2)
    levelCode = code.slice(2)
  }
  const title = (alert.title || "").trim()
  // code 不完整时从标题回退提取等级与类型
  if (!ALERT_LEVEL_INFO[levelCode]) {
    const levelWord = Object.keys(ALERT_LEVEL_CODES).find(w => title.includes(w))
    levelCode = levelWord ? ALERT_LEVEL_CODES[levelWord] : ""
  }
  if (!ALERT_TYPE_NAMES[typeCode]) {
    const kind = ALERT_KINDS.find(w => title.includes(w))
    typeCode = kind ? ALERT_TYPE_CODES[kind] ?? "" : ""
  }
  const level = ALERT_LEVEL_INFO[levelCode]
  const typeName = ALERT_TYPE_NAMES[typeCode]
  if (!level || !typeName) return null
  return {
    label: `${typeName}${level.title}预警`,
    iconFile: `${level.color}_${typeCode}.png`,
  }
}

/** 彩云 H5 风级换算阈值（km/h 上限）→ 蒲福风级 0–17 */
const WIND_LEVEL_MAX = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118, 134, 150, 167, 184, 202, 221]

export function windLevelFromSpeed(speedKmh: number): number {
  const speed = Number(speedKmh) || 0
  if (speed <= 0) return 0
  const idx = WIND_LEVEL_MAX.findIndex(max => speed <= max)
  return idx >= 0 ? idx : WIND_LEVEL_MAX.length
}

export function getAqiColor(aqi: number): string {
  if (aqi <= 50) return "#00E400"
  if (aqi <= 100) return "#F8C50A"
  if (aqi <= 150) return "#FF7E00"
  if (aqi <= 200) return "#FF0000"
  if (aqi <= 300) return "#BA0033"
  return "#7E0023"
}

function formatMonthDayKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function getWeekOfYear(date: Date): number {
  const beginDate = new Date(date.getFullYear(), 0, 1)
  const days = Math.floor((date.getTime() - beginDate.getTime()) / (24 * 60 * 60 * 1000))
  return Math.ceil((days + 1 + beginDate.getDay()) / 7)
}

function getLocalChineseLunar(date: Date): LunarInfo {
  try {
    const df = new DateFormatter()
    df.calendar = "chinese"
    df.locale = "zh_CN"
    df.dateFormat = "MMMd"
    const raw = df.string(date).trim()
    return {
      infoLunarText: normalizeLunarText(raw) || "农历",
      holidayText: "",
    }
  } catch {
    return { infoLunarText: "", holidayText: "" }
  }
}

export async function getLocationString(config: WidgetConfig): Promise<string | null> {
  const cached = cacheGet<string>("mylocation", 120)
  if (config.lockLocation) {
    const locked = config.lockLocationData.trim() || cacheGet<string>("mylocation")
    if (locked) return locked
  }
  if (cached) return cached

  try {
    const loc = await Location.requestCurrent()
    if (loc) {
      const str = `${loc.longitude},${loc.latitude}`
      cacheSet("mylocation", str)
      return str
    }
  } catch (e) {
    console.error("获取定位失败:", e)
  }

  return cacheGet<string>("mylocation")
}

export async function getLocationArea(
  locationStr: string,
  config: WidgetConfig
): Promise<LocationAreaModel | null> {
  if (!config.isShowLocation) return null

  const cached = cacheGet<LocationAreaModel>("areaCache", 120)
  if (cached) return cached

  const parts = locationStr.split(",")
  if (parts.length !== 2) return cacheGet<LocationAreaModel>("areaCache")

  const lon = parts[0].trim()
  const lat = parts[1].trim()

  try {
    const url = `https://api.map.baidu.com/reverse_geocoding/v3/?ak=${encodeURIComponent(
      config.baiduApiKey
    )}&output=json&coordtype=wgs84ll&location=${encodeURIComponent(lat)},${encodeURIComponent(lon)}`
    const resp = await fetch(url, { signal: AbortSignal.timeout(8000) })
    if (resp.ok) {
      const json = await resp.json()
      const comp = json?.result?.addressComponent
      if (comp) {
        const area: LocationAreaModel = {
          city: comp.city || "",
          district: comp.district || comp.city || "",
          street: comp.street || comp.town || "",
        }
        cacheSet("areaCache", area)
        return area
      }
    }
  } catch (e) {
    console.error("百度逆地理编码失败，尝试系统地理编码:", e)
  }

  try {
    const placemarks = await Location.reverseGeocode({
      latitude: Number(lat),
      longitude: Number(lon),
      locale: "zh_CN",
    })
    const first = placemarks?.[0]
    if (first) {
      const area: LocationAreaModel = {
        city: first.locality || first.administrativeArea || "",
        district: first.subLocality || first.locality || "",
        street: first.thoroughfare || first.name || "",
      }
      cacheSet("areaCache", area)
      return area
    }
  } catch (e) {
    console.error("系统逆地理编码失败:", e)
  }

  return cacheGet<LocationAreaModel>("areaCache")
}

export async function getCaiyunData(
  locationStr: string,
  config: WidgetConfig
): Promise<CaiyunResponse | null> {
  const cached = cacheGet<CaiyunResponse>("CaiyunCache", 120)
  if (cached?.result) return cached

  try {
    const url = `https://api.caiyunapp.com/v2.5/${encodeURIComponent(
      config.caiyunApiKey
    )}/${encodeURIComponent(locationStr)}/weather.json?alert=true&dailysteps=7&lang=zh_CN`
    const resp = await fetch(url, { signal: AbortSignal.timeout(10000) })
    if (resp.ok) {
      const data = (await resp.json()) as CaiyunResponse
      if (data?.result) {
        cacheSet("CaiyunCache", data)
        return data
      }
    }
  } catch (e) {
    console.error("彩云天气请求失败:", e)
  }

  return cacheGet<CaiyunResponse>("CaiyunCache")
}

interface CachedLunar extends LunarInfo {
  dateKey: string
}

/** 清理旧版按天保存的 lunar_YYYY-MM-DD 缓存键（只保留新的单 key「lunar」） */
function cleanupLegacyLunarCache(date: Date): void {
  for (let i = 0; i < 370; i++) {
    const d = new Date(date.getTime() - i * 24 * 60 * 60 * 1000)
    cacheDel(`lunar_${formatMonthDayKey(d)}`)
  }
}

export async function getLunarInfo(date: Date): Promise<LunarInfo> {
  const todayKey = formatMonthDayKey(date)
  // 固定单 key，用 dateKey 判断是否为同一天（不再按天生成缓存 key 堆积分片）
  const cached = cacheGet<CachedLunar>("lunar")
  if (cached?.dateKey === todayKey && cached.infoLunarText) return cached

  // 先尝试抓取万年历网页中对应的农历与节假日字段，失败则回退到系统中国农历 DateFormatter
  try {
    const dayIndex = date.getDate() - 1
    const resp = await fetch("https://wannianrili.51240.com/", {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
      },
      signal: AbortSignal.timeout(5000),
    })
    if (resp.ok) {
      const html = await resp.text()
      const nongliMatch = html.match(
        new RegExp(`id=["']wnrl_k_you_id_${dayIndex}["'][\s\S]*?wnrl_k_you_id_wnrl_nongli[^>]*>([^<]+)<`)
      )
      const bzlMatches = [...html.matchAll(/class=["'][^"']*wnrl_td_bzl[^"']*["'][^>]*>([^<]*)</g)]
      const infoLunarText = nongliMatch?.[1]?.trim() ?? ""
      let holidayText = bzlMatches[dayIndex]?.[1]?.trim() ?? ""
      if (infoLunarText && holidayText && infoLunarText.includes(holidayText)) {
        holidayText = ""
      }
      if (infoLunarText) {
        const result: LunarInfo = { infoLunarText, holidayText }
        cleanupLegacyLunarCache(date)
        cacheSet("lunar", { dateKey: todayKey, ...result })
        return result
      }
    }
  } catch (e) {
    console.warn("万年历网页解析失败，改用本地农历计算:", e)
  }

  const localLunar = getLocalChineseLunar(date)
  if (localLunar.infoLunarText) {
    cleanupLegacyLunarCache(date)
    cacheSet("lunar", { dateKey: todayKey, ...localLunar })
  }
  return localLunar
}

export async function getHitokoto(): Promise<HitokotoData | null> {
  const cached = cacheGet<HitokotoData>("yiyan", 300)
  try {
    const resp = await fetch("https://v1.hitokoto.cn/?c=i&encode=json&max_length=40", {
      signal: AbortSignal.timeout(6000),
    })
    if (resp.ok) {
      const data = (await resp.json()) as HitokotoData
      if (data?.hitokoto) {
        cacheSet("yiyan", data)
        return data
      }
    }
  } catch (e) {
    console.error("一言获取失败:", e)
  }
  return cached ?? cacheGet<HitokotoData>("yiyan")
}

function parseIgnoredCalendars(ignoreCal: string): string[] {
  return ignoreCal
    .split(/[,，]/)
    .map(s => s.trim())
    .filter(Boolean)
}

function startOfDayTimestamp(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

let calendarReadError: string | null = null

export function getCalendarReadError(): string | null {
  return calendarReadError
}

export async function getUpcomingEvents(
  now: Date,
  config: WidgetConfig
): Promise<CalendarItemModel[]> {
  if (config.showYY || config.numberOfEvents <= 0) {
    calendarReadError = null
    return []
  }

  try {
    const endDate = new Date(now.getTime() + config.targetDate * 24 * 60 * 60 * 1000)
    const allEvents = await CalendarEvent.getAll(now, endDate)
    const ignored = parseIgnoredCalendars(config.ignoreCal)

    const todayStart = startOfDayTimestamp(now)
    const dfShortTime = new DateFormatter()
    dfShortTime.locale = "zh_CN"
    dfShortTime.dateFormat = "HH:mm"

    const dfLong = new DateFormatter()
    dfLong.locale = "zh_CN"
    dfLong.dateFormat = "d日HH:mm"

    const dfWeek = new DateFormatter()
    dfWeek.locale = "zh_CN"
    dfWeek.dateFormat = "EEE"

    const dfDay = new DateFormatter()
    dfDay.locale = "zh_CN"
    dfDay.dateFormat = "MMMd日"

    const futureEvents = allEvents
      .filter(ev => {
        if (ev.endDate.getTime() <= now.getTime()) return false
        if (ev.title?.startsWith("Canceled:")) return false
        const calTitle = ev.calendar?.title ?? ""
        if (ignored.includes(calTitle)) return false
        return true
      })
      .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
      .slice(0, config.numberOfEvents)

    calendarReadError = null
    return futureEvents.map((ev, index) => {
      const eventStartDay = startOfDayTimestamp(ev.startDate)
      const timeLeft = Math.round((eventStartDay - todayStart) / (1000 * 60 * 60 * 24))

      let timeText = ""
      let isSoon = false

      if (timeLeft === 0) {
        isSoon = true
        timeText = ev.isAllDay ? "今天全天" : `今天 ${dfShortTime.string(ev.startDate)}`
      } else if (timeLeft < 0) {
        isSoon = true
        timeText = `${dfLong.string(ev.startDate)}-${dfLong.string(ev.endDate)}`
      } else if (timeLeft === 1) {
        isSoon = true
        timeText = ev.isAllDay ? "明天全天" : `明天 ${dfShortTime.string(ev.startDate)}`
      } else {
        const eee = dfWeek.string(ev.startDate)
        const ddd = dfDay.string(ev.startDate)
        const detailTimes = `${dfShortTime.string(ev.startDate)}-${dfShortTime.string(ev.endDate)}`
        timeText = ev.isAllDay
          ? `${eee} ${ddd} · ${timeLeft}天后`
          : `${eee} ${ddd} ${detailTimes} · ${timeLeft}天后`
      }

      const calColor = (ev.calendar?.color as string) || "#38BDF8"

      return {
        id: ev.identifier || `${index}-${ev.title}`,
        title: ev.title || "(无标题日程)",
        timeText,
        isSoon,
        color: calColor,
      }
    })
  } catch (e) {
    calendarReadError = String((e as any)?.message || e)
    console.error("读取日历日程失败:", e)
    return []
  }
}

function parseAstroDate(isoDateStr: string, hhmm: string): Date {
  // 彩云返回的 date 如 "2026-12-04T00:00+08:00"
  const replaced = isoDateStr.replace("00:00", hhmm)
  const parsed = new Date(replaced)
  if (!Number.isNaN(parsed.getTime())) return parsed
  const [h, m] = hhmm.split(":").map(Number)
  const d = new Date()
  d.setHours(h || 6, m || 0, 0, 0)
  return d
}

export async function buildWidgetModel(config: WidgetConfig): Promise<WidgetModel> {
  const now = new Date()
  const dfWeek = new DateFormatter()
  dfWeek.locale = "zh_CN"
  dfWeek.dateFormat = "EEE"

  const dfDate = new DateFormatter()
  dfDate.locale = "zh_CN"
  dfDate.dateFormat = "MMMd日"

  const dfHourly = new DateFormatter()
  dfHourly.locale = "zh_CN"
  dfHourly.dateFormat = "E"

  const dfUpdated = new DateFormatter()
  dfUpdated.locale = "zh_CN"
  dfUpdated.dateFormat = "HH:mm"

  const weekNum = getWeekOfYear(now)
  const dateTitle = dfDate.string(now)
  const weekDayText = dfWeek.string(now)
  const weekInfo = `第${weekNum}周 ${weekDayText}`

  const locationStr = await getLocationString(config)
  if (!locationStr) {
    return {
      isNight: now.getHours() >= 19 || now.getHours() < 6,
      locationArea: null,
      dateTitle,
      weekInfo,
      weekDayText,
      lunarText: normalizeLunarText(getLocalChineseLunar(now).infoLunarText),
      realtimeSymbol: "location.slash.fill",
      realtimeIconFile: null,
      skycon: "",
      weatherText: "",
      currentTemp: 0,
      todayMin: 0,
      todayMax: 0,
      tempProgress: 0.5,
      aqiValue: 0,
      aqiDesc: "--",
      aqiColor: "#64748B",
      apparentTemp: 0,
      humidity: 0,
      windLevel: 0,
      showYY: config.showYY || config.numberOfEvents <= 0,
      events: [],
      hitokoto: null,
      hourly: [],
      daily: [],
      bottomText: "未能获取定位，请在主脚本中授权定位或设置锁定坐标",
      isAlert: true,
      updatedAt: dfUpdated.string(now),
      calendarError: calendarReadError ?? undefined,
      errorMessage: "定位失败",
    }
  }

  const showYY = config.showYY || config.numberOfEvents <= 0

  const [caiyun, locationArea, lunar, events, hitokoto] = await Promise.all([
    getCaiyunData(locationStr, config),
    getLocationArea(locationStr, config),
    getLunarInfo(now),
    showYY ? Promise.resolve([]) : getUpcomingEvents(now, config),
    showYY ? getHitokoto() : Promise.resolve(null),
  ])

  const result = caiyun?.result
  if (!result || !result.realtime || !result.daily) {
    return {
      isNight: now.getHours() >= 19 || now.getHours() < 6,
      locationArea,
      dateTitle,
      weekInfo,
      weekDayText,
      lunarText: joinLunar(lunar),
      realtimeSymbol: "exclamationmark.triangle.fill",
      realtimeIconFile: null,
      skycon: "",
      weatherText: "",
      currentTemp: 0,
      todayMin: 0,
      todayMax: 0,
      tempProgress: 0.5,
      aqiValue: 0,
      aqiDesc: "--",
      aqiColor: "#64748B",
      apparentTemp: 0,
      humidity: 0,
      windLevel: 0,
      showYY,
      events,
      hitokoto,
      hourly: [],
      daily: [],
      bottomText: "未加载到天气数据，请检查彩云天气 API Key 或网络",
      isAlert: true,
      updatedAt: dfUpdated.string(now),
      calendarError: showYY ? undefined : (calendarReadError ?? undefined),
      errorMessage: "未加载到天气数据",
    }
  }

  const astro0 = result.daily.astro?.[0]
  let isNight = now.getHours() >= 19 || now.getHours() < 6
  if (astro0) {
    const sunrise = parseAstroDate(astro0.date, astro0.sunrise.time)
    const sunset = parseAstroDate(astro0.date, astro0.sunset.time)
    isNight = now.getTime() > sunset.getTime() || now.getTime() < sunrise.getTime()
  }

  const dailyTemp = result.daily.temperature ?? []
  const todayMin = Math.round(dailyTemp[0]?.min ?? result.realtime.temperature)
  const todayMax = Math.round(dailyTemp[0]?.max ?? result.realtime.temperature)
  const currentTemp = Math.round(result.realtime.temperature)

  let tempProgress = 0.5
  if (todayMax > todayMin) {
    tempProgress = Math.max(0.08, Math.min(1, (currentTemp - todayMin) / (todayMax - todayMin)))
  }

  const chnAqi = result.realtime.air_quality?.aqi?.chn ?? 0
  const usaAqi = result.realtime.air_quality?.aqi?.usa ?? chnAqi
  const aqiValue = config.aqiStandard === "usa" ? usaAqi : chnAqi
  const rawAqiDesc = result.realtime.air_quality?.description?.chn ?? "良"
  const aqiDesc = rawAqiDesc.length > 2 ? rawAqiDesc.slice(0, 2) : rawAqiDesc
  const aqiColor = getAqiColor(aqiValue)

  const apparentTemp = Math.round(result.realtime.apparent_temperature ?? result.realtime.temperature)
  const humidity = Math.round((result.realtime.humidity ?? 0) * 100)
  const windLevel = windLevelFromSpeed(result.realtime.wind?.speed ?? 0)

  const hourlyTemps = result.hourly?.temperature ?? []
  const hourlyRain = result.hourly?.precipitation ?? []
  const hourlySky = result.hourly?.skycon ?? []
  const hourly: HourlyDisplayItem[] = []
  const stepCount = 6

  // 逐小时首列整点：先把当前时间四舍五入到最近整点（≥30 分进位），再取其下一个整点
  // 例：07:12 → 四舍五入 07:00 → 下个整点 08:00；07:45 → 四舍五入 08:00 → 下个整点 09:00
  const roundedNow = new Date(now.getTime())
  roundedNow.setMinutes(0, 0, 0)
  if (now.getMinutes() >= 30) roundedNow.setHours(roundedNow.getHours() + 1)
  const firstHour = new Date(roundedNow.getTime())
  firstHour.setHours(firstHour.getHours() + 1)
  const pad2 = (n: number) => String(n).padStart(2, "0")
  const firstHourKey = `${firstHour.getFullYear()}-${pad2(firstHour.getMonth() + 1)}-${pad2(firstHour.getDate())}T${pad2(firstHour.getHours())}`
  // 按 datetime 定位起始索引，不依赖彩云 hourly 数组的起始偏移
  const foundStart = hourlyTemps.findIndex(t => t.datetime.slice(0, 13) >= firstHourKey)
  const startIdx = foundStart >= 0 ? foundStart : hourlyTemps.length

  for (let i = 0; i < stepCount; i++) {
    const idx = startIdx + i
    const tItem = hourlyTemps[idx]
    if (!tItem) break
    const temp = Math.round(tItem.value)
    const rainVal = hourlyRain[idx]?.value ?? 0
    const rawHour = tItem.datetime.slice(11, 13)
    const hourNum = rawHour.startsWith("0") ? rawHour.slice(1) : rawHour
    const label = `${hourNum}时`
    const hourValue = Number(rawHour)
    const isNightHour = hourValue >= 19 || hourValue < 6
    const skycon = hourlySky[idx]?.value ?? result.realtime.skycon
    const symbol = provideSymbol(skycon, isNightHour)
    const iconFile = getCaiyunIconFile(skycon, isNightHour)

    let ratio = 0.2
    if (temp <= todayMin) {
      ratio = 0.2
    } else if (temp >= todayMax) {
      ratio = 1
    } else if (todayMax > todayMin) {
      ratio = 0.2 + ((temp - todayMin) * 0.8) / (todayMax - todayMin)
    }

    hourly.push({
      label,
      temp,
      ratio,
      isRain: rainVal >= 0.06,
      symbol,
      iconFile,
    })
  }

  const skycons = result.daily.skycon ?? []
  const daily: DailyDisplayItem[] = []
  for (let i = 1; i <= 3; i++) {
    const dTemp = dailyTemp[i]
    const dSky = skycons[i]
    if (!dTemp || !dSky) break
    const wDate = new Date(now.getTime() + i * 24 * 60 * 60 * 1000)
    daily.push({
      weekday: dfHourly.string(wDate),
      symbol: provideSymbol(dSky.value, false),
      iconFile: getCaiyunIconFile(dSky.value, false),
      min: Math.round(dTemp.min),
      max: Math.round(dTemp.max),
    })
  }

  const alertInfo = result.alert?.content?.[0]
  const realtimeSkycon = result.realtime.skycon ?? ""
  const rainIntensity = Number(result.realtime.precipitation?.local?.intensity) || 0
  const weatherText = buildWeatherText(realtimeSkycon, rainIntensity)
  const alertDisplay = alertInfo ? parseAlertDisplay(alertInfo) : null
  const alertShort = alertInfo ? shortenAlertTitle(alertInfo.title || "") ?? undefined : undefined
  const alertLabel = alertDisplay?.label ?? alertShort
  const alertIconFile = alertDisplay?.iconFile ?? undefined
  // 底部常态化展示降水变化，不再占用预警文案
  const rainText =
    result.minutely?.description?.trim() ||
    result.forecast_keypoint?.trim() ||
    result.realtime.life_index?.comfort?.desc?.trim() ||
    ""
  const bottomText = rainText || "暂无降水信息"
  const isAlert = Boolean(alertInfo)

  return {
    isNight,
    locationArea,
    dateTitle,
    weekInfo,
    weekDayText,
    lunarText: joinLunar(lunar),
    realtimeSymbol: provideSymbol(result.realtime.skycon, isNight),
    realtimeIconFile: getCaiyunIconFile(result.realtime.skycon, isNight),
    skycon: result.realtime.skycon ?? "",
    weatherText,
    currentTemp,
    todayMin,
    todayMax,
    tempProgress,
    aqiValue,
    aqiDesc,
    aqiColor,
    apparentTemp,
    humidity,
    windLevel,
    showYY,
    events,
    hitokoto,
    hourly,
    daily,
    bottomText,
    alertShort,
    alertLabel,
    alertIconFile,
    isAlert,
    updatedAt: dfUpdated.string(now),
    calendarError: showYY ? undefined : (calendarReadError ?? undefined),
  }
}
