import type { Color, LinearGradient } from "scripting"

/** 天空渐变三段色：顶部（天顶）→ 中部 → 底部（近地平线） */
type SkyRamp = [string, string, string]

const DAY_SKY: Record<string, SkyRamp> = {
  CLEAR: ["#2A78BC", "#57A5DC", "#8CCBEF"],
  PARTLY_CLOUDY: ["#35759E", "#5E9CC1", "#93BEDB"],
  CLOUDY: ["#4A5C6E", "#6E8092", "#93A3B3"],
  LIGHT_RAIN: ["#344F65", "#4F6F88", "#7895AB"],
  MODERATE_RAIN: ["#2B4457", "#456176", "#6A8598"],
  HEAVY_RAIN: ["#22384A", "#3A566A", "#5A7689"],
  STORM_RAIN: ["#1B2A38", "#2F4454", "#4C6272"],
  LIGHT_SNOW: ["#4E6478", "#7994A9", "#A7C0D2"],
  MODERATE_SNOW: ["#4A6074", "#7A94A8", "#B0C6D6"],
  HEAVY_SNOW: ["#46596B", "#7690A4", "#AFC4D3"],
  STORM_SNOW: ["#3E5162", "#6C879C", "#A5BCCE"],
  LIGHT_HAZE: ["#5E594C", "#837B68", "#A79E8A"],
  MODERATE_HAZE: ["#565144", "#7A7261", "#9C9382"],
  HEAVY_HAZE: ["#4B463A", "#6E6757", "#8F8779"],
  FOG: ["#55606B", "#7B8792", "#A3AEB8"],
  DUST: ["#5F4C39", "#8A7157", "#B09371"],
  SAND: ["#5A4836", "#86704F", "#AC9268"],
  WIND: ["#3D5872", "#5E7F9B", "#86A5BE"],
}

const NIGHT_SKY: Record<string, SkyRamp> = {
  CLEAR: ["#070D20", "#121A3A", "#272454"],
  PARTLY_CLOUDY: ["#0B1226", "#1B2740", "#33405C"],
  CLOUDY: ["#151B26", "#28313F", "#3F4A59"],
  LIGHT_RAIN: ["#111C28", "#20303F", "#354A5B"],
  MODERATE_RAIN: ["#0E1721", "#1C2B39", "#304654"],
  HEAVY_RAIN: ["#0B131B", "#192633", "#2B4050"],
  STORM_RAIN: ["#070C12", "#131E29", "#25384A"],
  LIGHT_SNOW: ["#1A2634", "#31465A", "#54697C"],
  MODERATE_SNOW: ["#1C2A38", "#35495C", "#5C7182"],
  HEAVY_SNOW: ["#1E2B39", "#38495B", "#607381"],
  STORM_SNOW: ["#17242F", "#2F4050", "#556675"],
  LIGHT_HAZE: ["#1B1B1F", "#2C2C33", "#42424A"],
  MODERATE_HAZE: ["#191A1D", "#2A2B2F", "#3E3F45"],
  HEAVY_HAZE: ["#16171A", "#26272B", "#393A3F"],
  FOG: ["#1A1E22", "#2A3036", "#3E464D"],
  DUST: ["#1E1913", "#322A20", "#4A3E2E"],
  SAND: ["#1C1712", "#2F271D", "#453A2A"],
  WIND: ["#121B24", "#232F3C", "#3A4A59"],
}

/** 彩云 skycon 去掉 _DAY/_NIGHT 后即为天空类别 */
function skyCategory(skycon: string): string {
  return (skycon || "").trim().toUpperCase().replace(/_(DAY|NIGHT)$/, "")
}

/** 彩云 skycon → 中文天气现象（无气象预警时展示在实时温度下方） */
const SKYCON_LABEL: Record<string, string> = {
  CLEAR: "晴",
  PARTLY_CLOUDY: "多云",
  CLOUDY: "阴",
  LIGHT_RAIN: "小雨",
  MODERATE_RAIN: "中雨",
  HEAVY_RAIN: "大雨",
  STORM_RAIN: "暴雨",
  LIGHT_SNOW: "小雪",
  MODERATE_SNOW: "中雪",
  HEAVY_SNOW: "大雪",
  STORM_SNOW: "暴雪",
  LIGHT_HAZE: "轻度霾",
  MODERATE_HAZE: "中度霾",
  HEAVY_HAZE: "重度霾",
  FOG: "雾",
  DUST: "浮尘",
  SAND: "扬沙",
  WIND: "大风",
}

/** 当前天气类型的中文文字（未知 skycon 返回空串） */
export function getSkyconLabel(skycon: string): string {
  return SKYCON_LABEL[skyCategory(skycon)] ?? ""
}

/** 背景图大类（对应 12 张写实天空照） */
export type SkySuite = "clear" | "partly_cloudy" | "cloudy" | "rain" | "snow" | "haze"

const SUITE_MAP: Record<string, SkySuite> = {
  CLEAR: "clear",
  PARTLY_CLOUDY: "partly_cloudy",
  CLOUDY: "cloudy",
  WIND: "partly_cloudy",
  LIGHT_RAIN: "rain",
  MODERATE_RAIN: "rain",
  HEAVY_RAIN: "rain",
  STORM_RAIN: "rain",
  LIGHT_SNOW: "snow",
  MODERATE_SNOW: "snow",
  HEAVY_SNOW: "snow",
  STORM_SNOW: "snow",
  LIGHT_HAZE: "haze",
  MODERATE_HAZE: "haze",
  HEAVY_HAZE: "haze",
  FOG: "haze",
  DUST: "haze",
  SAND: "haze",
}

/** 背景图上叠的暗色蒙版透明度（保证白字可读） */
const PHOTO_SHADE: Record<SkySuite, { day: number; night: number }> = {
  clear: { day: 0.5, night: 0.34 },
  partly_cloudy: { day: 0.5, night: 0.34 },
  cloudy: { day: 0.52, night: 0.34 },
  rain: { day: 0.45, night: 0.32 },
  snow: { day: 0.54, night: 0.36 },
  haze: { day: 0.54, night: 0.38 },
}

export interface SkyPhoto {
  file: string
  shade: number
}

/** 按实时天气选写实天空照；未知天气返回 null 由调用方回退渐变 */
export function getSkyPhoto(skycon: string, isNight: boolean): SkyPhoto | null {
  const suite = SUITE_MAP[skyCategory(skycon)]
  if (!suite) return null
  const phase = isNight ? "night" : "day"
  return {
    file: `sky_${suite}_${phase}.jpg`,
    shade: PHOTO_SHADE[suite][phase],
  }
}

/** 彩云插画专用大类：雾在插画里是独立的 fog 图（写实天空照则归入 haze） */
const CAIYUN_SUITE_MAP: Record<string, SkySuite | "fog"> = {
  ...SUITE_MAP,
  FOG: "fog",
  DUST: "fog",
  SAND: "fog",
}

/** 第三套背景：彩云 h5 插画（shade 恒为 0，由调用方决定不叠暗色蒙版） */
export function getCaiyunPhoto(skycon: string, isNight: boolean): SkyPhoto | null {
  const suite = CAIYUN_SUITE_MAP[skyCategory(skycon)]
  if (!suite) return null
  const phase = isNight ? "night" : "day"
  return {
    file: `caiyun_${suite}_${phase}.jpg`,
    shade: 0,
  }
}

/** 彩云 H5 全套天气图标（112×112 PNG，雨雪按雨滴/雪花数量区分档位） */
const CAIYUN_ICON_FILES: Record<string, string> = {
  CLEAR: "clear.png",
  CLEAR_DAY: "clear.png",
  CLEAR_NIGHT: "clear_night.png",
  PARTLY_CLOUDY: "partly_cloudy.png",
  PARTLY_CLOUDY_DAY: "partly_cloudy.png",
  PARTLY_CLOUDY_NIGHT: "partly_cloudy_night.png",
  CLOUDY: "cloudy.png",
  LIGHT_HAZE: "light_haze.png",
  MODERATE_HAZE: "moderate_haze.png",
  HEAVY_HAZE: "heavy_haze.png",
  LIGHT_RAIN: "light_rain.png",
  MODERATE_RAIN: "moderate_rain.png",
  HEAVY_RAIN: "heavy_rain.png",
  STORM_RAIN: "strom_rain.png",
  FOG: "fog.png",
  LIGHT_SNOW: "light_snow.png",
  MODERATE_SNOW: "moderate_snow.png",
  HEAVY_SNOW: "heavy_snow.png",
  STORM_SNOW: "storm_snow.png",
  DUST: "sand.png",
  SAND: "sand.png",
  WIND: "wind.png",
}

/** 彩云 skycon → H5 天气图标文件名；未知返回 null */
export function getCaiyunIconFile(skycon: string, isNight = false): string | null {
  const raw = (skycon || "").trim().toUpperCase()
  if (CAIYUN_ICON_FILES[raw]) return CAIYUN_ICON_FILES[raw]
  const cat = skyCategory(raw)
  if (cat === "CLEAR") return isNight ? "clear_night.png" : "clear.png"
  if (cat === "PARTLY_CLOUDY") return isNight ? "partly_cloudy_night.png" : "partly_cloudy.png"
  return CAIYUN_ICON_FILES[cat] ?? null
}

export function getSkyRamp(skycon: string, isNight: boolean): SkyRamp | null {
  const key = skyCategory(skycon)
  if (!key) return null
  const table = isNight ? NIGHT_SKY : DAY_SKY
  return table[key] ?? null
}

export const WEEKEND_RAMP_DAY: SkyRamp = ["#2E5F92", "#4F86B8", "#7FA9CC"]
export const WEEKEND_RAMP_NIGHT: SkyRamp = ["#08111F", "#152238", "#263A55"]
export const FESTIVAL_RAMP_DAY: SkyRamp = ["#8A5A2B", "#C08A46", "#E5B96E"]
export const FESTIVAL_RAMP_NIGHT: SkyRamp = ["#241608", "#452A12", "#6B4420"]

export function rampToGradient(ramp: SkyRamp): LinearGradient {
  return {
    gradient: [
      { color: ramp[0] as Color, location: 0 },
      { color: ramp[1] as Color, location: 0.55 },
      { color: ramp[2] as Color, location: 1 },
    ],
    startPoint: "top",
    endPoint: "bottom",
  }
}

/** 周末 / 节日主题渐变 */
export function getHolidayGradient(
  kind: "weekend" | "festival",
  isNight: boolean
): LinearGradient {
  if (kind === "festival") {
    return rampToGradient(isNight ? FESTIVAL_RAMP_NIGHT : FESTIVAL_RAMP_DAY)
  }
  return rampToGradient(isNight ? WEEKEND_RAMP_NIGHT : WEEKEND_RAMP_DAY)
}

/** 按实时天气生成背景渐变；未知天气返回 null，由调用方退回纯色 */
export function getSkyGradient(skycon: string, isNight: boolean): LinearGradient | null {
  const ramp = getSkyRamp(skycon, isNight)
  if (!ramp) return null
  return {
    gradient: [
      { color: ramp[0] as Color, location: 0 },
      { color: ramp[1] as Color, location: 0.55 },
      { color: ramp[2] as Color, location: 1 },
    ],
    startPoint: "top",
    endPoint: "bottom",
  }
}
