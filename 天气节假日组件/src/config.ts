import { Path, Script } from "scripting"

export interface WidgetConfig {
  caiyunApiKey: string
  baiduApiKey: string
  isShowLocation: boolean
  lockLocation: boolean
  lockLocationData: string
  showYY: boolean
  numberOfEvents: number
  targetDate: number
  ignoreCal: string
  dayColor: string
  nightColor: string
  bgMode: "photo" | "caiyun" | "sky" | "solid"
  bgAppearance: "weather" | "system" | "light" | "dark"
  bgShadeLevel: "light" | "normal" | "deep"
  topSubtitle: "comfort" | "week"
  iconStyle: "mono" | "color"
  textStyle: "plain" | "color"
  leftPanel: "events" | "holidays"
  holidayPerCategory: number
  holidayPrioritySort: boolean
  holidayWeekendTheme: boolean
  holidaySchoolBreaks: boolean
  holidayQingming: string
  holidaySpringBreak: string
  holidayAutumnBreak: string
  exclusive1Name: string
  exclusive1Date: string
  exclusive2Name: string
  exclusive2Date: string
  exclusive3Name: string
  exclusive3Date: string
  globalColor: string
  useCustomBgImage: boolean
  useCalendarFallbackLunar: boolean
  aqiStandard: "chn" | "usa"
  refreshMinutes: number
}

export const DEFAULT_CONFIG: WidgetConfig = {
  caiyunApiKey: "",
  baiduApiKey: "",
  isShowLocation: true,
  lockLocation: false,
  lockLocationData: "",
  showYY: false,
  numberOfEvents: 3,
  targetDate: 360,
  ignoreCal: "",
  dayColor: "#3691BE",
  nightColor: "#23253C",
  bgMode: "photo",
  bgAppearance: "system",
  bgShadeLevel: "normal",
  topSubtitle: "comfort",
  iconStyle: "mono",
  textStyle: "plain",
  leftPanel: "events",
  holidayPerCategory: 1,
  holidayPrioritySort: true,
  holidayWeekendTheme: true,
  holidaySchoolBreaks: false,
  holidayQingming: "",
  holidaySpringBreak: "",
  holidayAutumnBreak: "",
  exclusive1Name: "生日",
  exclusive1Date: "11/10",
  exclusive2Name: "",
  exclusive2Date: "",
  exclusive3Name: "",
  exclusive3Date: "",
  globalColor: "#FFFFFF",
  useCustomBgImage: false,
  useCalendarFallbackLunar: true,
  aqiStandard: "chn",
  refreshMinutes: 30,
}

const CONFIG_KEY = "weather_widget_config_v1"
const CACHE_PREFIX = "weather_widget_cache_v1_"
const STORAGE_OPTS = { shared: true }

// ===== 敏感 Key（存 Keychain，不落 Storage）=====
const KEYCHAIN_CAIYUN_KEY = "weather_widget_caiyun_api_key"
const KEYCHAIN_BAIDU_KEY = "weather_widget_baidu_api_key"

function keychainGet(key: string): string | null {
  try {
    const v = Keychain.get(key)
    return v && v.length > 0 ? v : null
  } catch {
    return null
  }
}

/** 写入/清除 Keychain 项；空字符串表示删除。返回是否成功 */
function keychainStore(key: string, value: string): boolean {
  try {
    const v = (value || "").trim()
    if (!v) {
      if (Keychain.contains(key)) Keychain.remove(key)
      return true
    }
    return Keychain.set(key, v)
  } catch {
    return false
  }
}

export const BG_IMAGE_PATH = Path.join(
  FileManager.appGroupDocumentsDirectory,
  "weather_widget_bg.jpg"
)

export function normalizeHex(hex: string, fallback = "#FFFFFF"): string {
  const raw = (hex || "").trim()
  if (!raw) return fallback
  const withHash = raw.startsWith("#") ? raw : `#${raw}`
  if (/^#[0-9a-fA-F]{6}$/.test(withHash) || /^#[0-9a-fA-F]{3}$/.test(withHash) || /^#[0-9a-fA-F]{8}$/.test(withHash)) {
    return withHash
  }
  return fallback
}

export function loadConfig(options: { migrate?: boolean } = {}): WidgetConfig {
  const migrate = options.migrate !== false
  try {
    const saved = Storage.get<Partial<WidgetConfig>>(CONFIG_KEY, STORAGE_OPTS)
    const base: WidgetConfig =
      saved && typeof saved === "object"
        ? {
            ...DEFAULT_CONFIG,
            ...saved,
            dayColor: normalizeHex(saved.dayColor ?? DEFAULT_CONFIG.dayColor, DEFAULT_CONFIG.dayColor),
            nightColor: normalizeHex(saved.nightColor ?? DEFAULT_CONFIG.nightColor, DEFAULT_CONFIG.nightColor),
            bgMode: normalizeBgMode(saved.bgMode),
            bgAppearance: normalizeAppearance(saved.bgAppearance),
            bgShadeLevel: normalizeShadeLevel(saved.bgShadeLevel),
            topSubtitle: saved.topSubtitle === "week" ? "week" : "comfort",
            iconStyle: saved.iconStyle === "color" ? "color" : "mono",
            textStyle: saved.textStyle === "color" ? "color" : "plain",
            leftPanel: saved.leftPanel === "holidays" ? "holidays" : "events",
            holidayPerCategory: Math.max(1, Math.min(3, Math.round(Number(saved.holidayPerCategory) || 1))),
            globalColor: normalizeHex(saved.globalColor ?? DEFAULT_CONFIG.globalColor, DEFAULT_CONFIG.globalColor),
          }
        : { ...DEFAULT_CONFIG }

    // 先读 Keychain；没有时回退旧 Storage 明文 / 默认值
    const legacyCaiyun = typeof saved?.caiyunApiKey === "string" ? saved.caiyunApiKey.trim() : ""
    const legacyBaidu = typeof saved?.baiduApiKey === "string" ? saved.baiduApiKey.trim() : ""
    const kcCaiyun = keychainGet(KEYCHAIN_CAIYUN_KEY)
    const kcBaidu = keychainGet(KEYCHAIN_BAIDU_KEY)
    const caiyun = kcCaiyun ?? (legacyCaiyun || DEFAULT_CONFIG.caiyunApiKey || "")
    const baidu = kcBaidu ?? (legacyBaidu || DEFAULT_CONFIG.baiduApiKey || "")

    // 迁移：把旧明文 / 默认值写入 Keychain，成功后重写 Storage 配置对象并删掉明文字段
    if (migrate) {
      let allStored = true
      if (!kcCaiyun && caiyun) allStored = keychainStore(KEYCHAIN_CAIYUN_KEY, caiyun) && allStored
      if (!kcBaidu && baidu) allStored = keychainStore(KEYCHAIN_BAIDU_KEY, baidu) && allStored
      const savedHasPlain =
        saved && ("caiyunApiKey" in saved || "baiduApiKey" in saved)
      if (allStored && savedHasPlain) {
        const rest: Partial<WidgetConfig> = { ...(saved as Partial<WidgetConfig>) }
        delete rest.caiyunApiKey
        delete rest.baiduApiKey
        Storage.set(CONFIG_KEY, rest, STORAGE_OPTS)
      }
    }

    return { ...base, caiyunApiKey: caiyun, baiduApiKey: baidu }
  } catch (e) {
    console.error("读取配置失败:", e)
  }
  return { ...DEFAULT_CONFIG }
}

export function saveConfig(config: WidgetConfig): void {
  const normalized: WidgetConfig = {
    ...config,
    dayColor: normalizeHex(config.dayColor, DEFAULT_CONFIG.dayColor),
    nightColor: normalizeHex(config.nightColor, DEFAULT_CONFIG.nightColor),
    bgMode: normalizeBgMode(config.bgMode),
    bgAppearance: normalizeAppearance(config.bgAppearance),
    bgShadeLevel: normalizeShadeLevel(config.bgShadeLevel),
    topSubtitle: config.topSubtitle === "week" ? "week" : "comfort",
    iconStyle: config.iconStyle === "color" ? "color" : "mono",
    textStyle: config.textStyle === "color" ? "color" : "plain",
    leftPanel: config.leftPanel === "holidays" ? "holidays" : "events",
    holidayPerCategory: Math.max(1, Math.min(3, Math.round(config.holidayPerCategory || 1))),
    globalColor: normalizeHex(config.globalColor, DEFAULT_CONFIG.globalColor),
    numberOfEvents: Math.max(0, Math.min(5, Math.round(config.numberOfEvents))),
    targetDate: Math.max(1, Math.min(365, Math.round(config.targetDate))),
    refreshMinutes: Math.max(5, Math.min(180, Math.round(config.refreshMinutes))),
  }
  // 两个 API Key 只写 Keychain，不落 Storage；写失败时才在 Storage 留回退副本
  const stored: Partial<WidgetConfig> = { ...normalized }
  delete stored.caiyunApiKey
  delete stored.baiduApiKey
  if (!keychainStore(KEYCHAIN_CAIYUN_KEY, normalized.caiyunApiKey)) {
    stored.caiyunApiKey = normalized.caiyunApiKey
  }
  if (!keychainStore(KEYCHAIN_BAIDU_KEY, normalized.baiduApiKey)) {
    stored.baiduApiKey = normalized.baiduApiKey
  }
  Storage.set(CONFIG_KEY, stored, STORAGE_OPTS)
}

export function cacheGet<T>(key: string, allowSeconds?: number): T | null {
  try {
    const entry = Storage.get<{ value: T; time: number }>(CACHE_PREFIX + key, STORAGE_OPTS)
    if (!entry || typeof entry !== "object") return null
    if (allowSeconds && allowSeconds > 0) {
      if (Date.now() - entry.time > allowSeconds * 1000) {
        return null
      }
    }
    return entry.value ?? null
  } catch {
    return null
  }
}

export function cacheSet<T>(key: string, value: T): void {
  if (value === undefined || value === null) return
  try {
    Storage.set(
      CACHE_PREFIX + key,
      {
        value,
        time: Date.now(),
      },
      STORAGE_OPTS
    )
  } catch (e) {
    console.error("写入缓存失败:", key, e)
  }
}

export function cacheDel(key: string): void {
  try {
    Storage.remove(CACHE_PREFIX + key, STORAGE_OPTS)
  } catch {}
}

export function hasCustomBgImage(): boolean {
  try {
    return FileManager.existsSync(BG_IMAGE_PATH)
  } catch {
    return false
  }
}

export function removeCustomBgImage(): boolean {
  try {
    if (FileManager.existsSync(BG_IMAGE_PATH)) {
      FileManager.removeSync(BG_IMAGE_PATH)
      return true
    }
  } catch (e) {
    console.error("删除背景图片失败:", e)
  }
  return false
}

// ===== 天气背景图（按 skycon 分类的 12 张写实天空照）=====

export const SKY_IMAGE_DIR = Path.join(
  FileManager.appGroupDocumentsDirectory,
  "weather_widget_sky"
)

const SKY_IMAGE_SRC_DIR = Path.join(Script.directory, "assets", "sky")

// ===== 彩云插画背景（第三套，同样 12 张，按 skycon 分类）=====

export const CAIYUN_IMAGE_DIR = Path.join(
  FileManager.appGroupDocumentsDirectory,
  "weather_widget_caiyun"
)

const CAIYUN_IMAGE_SRC_DIR = Path.join(Script.directory, "assets", "caiyun")

const WIDGET_IMAGE_CACHE_DIR = Path.join(
  FileManager.appGroupDocumentsDirectory,
  "scripting-widget-images-cache"
)

export function normalizeBgMode(mode: unknown): "photo" | "caiyun" | "sky" | "solid" {
  if (mode === "solid" || mode === "sky" || mode === "photo" || mode === "caiyun") return mode
  return DEFAULT_CONFIG.bgMode
}

export function normalizeAppearance(mode: unknown): "weather" | "system" | "light" | "dark" {
  if (mode === "system" || mode === "light" || mode === "dark" || mode === "weather") return mode
  return DEFAULT_CONFIG.bgAppearance
}

/** 背景蒙版档位：浅 / 标准 / 深 */
export function normalizeShadeLevel(level: unknown): "light" | "normal" | "deep" {
  if (level === "light" || level === "deep" || level === "normal") return level
  return DEFAULT_CONFIG.bgShadeLevel
}

export function skyImagePath(file: string): string {
  return Path.join(SKY_IMAGE_DIR, file)
}

export function hasSkyImage(file: string): boolean {
  try {
    return FileManager.existsSync(skyImagePath(file))
  } catch {
    return false
  }
}

/** 将项目 assets/sky 里的天空背景图拷到 App Group，返回拷贝数量 */
export function installSkyImages(): number {
  try {
    if (!FileManager.existsSync(SKY_IMAGE_SRC_DIR)) return 0
    FileManager.createDirectorySync(SKY_IMAGE_DIR, true)
    let count = 0
    for (const name of FileManager.readDirectorySync(SKY_IMAGE_SRC_DIR)) {
      if (!/\.(jpg|jpeg|png)$/i.test(name)) continue
      FileManager.copyFileSync(Path.join(SKY_IMAGE_SRC_DIR, name), skyImagePath(name))
      count++
    }
    // widget 图片按路径缓存，覆盖同名文件后必须清掉缓存才会刷新
    if (count > 0 && FileManager.existsSync(WIDGET_IMAGE_CACHE_DIR)) {
      FileManager.removeSync(WIDGET_IMAGE_CACHE_DIR)
    }
    return count
  } catch (e) {
    console.error("安装天气背景图失败:", e)
    return 0
  }
}

/** 缺少背景图时自动从项目目录补齐（首次运行 / 换设备无需手动点按钮） */
export function ensureSkyImages(): number {
  try {
    if (!FileManager.existsSync(SKY_IMAGE_SRC_DIR)) return 0
    const srcNames = FileManager.readDirectorySync(SKY_IMAGE_SRC_DIR).filter(n => /\.(jpg|jpeg|png)$/i.test(n))
    if (srcNames.length === 0) return 0

    const missing = srcNames.filter(n => !FileManager.existsSync(skyImagePath(n)))
    if (missing.length === 0) return 0

    FileManager.createDirectorySync(SKY_IMAGE_DIR, true)
    for (const name of missing) {
      FileManager.copyFileSync(Path.join(SKY_IMAGE_SRC_DIR, name), skyImagePath(name))
    }
    if (FileManager.existsSync(WIDGET_IMAGE_CACHE_DIR)) {
      FileManager.removeSync(WIDGET_IMAGE_CACHE_DIR)
    }
    return missing.length
  } catch (e) {
    console.error("自动安装天气背景图失败:", e)
    return 0
  }
}

// ===== 彩云插画背景安装 =====

export function caiyunImagePath(file: string): string {
  return Path.join(CAIYUN_IMAGE_DIR, file)
}

export function hasCaiyunImage(file: string): boolean {
  try {
    return FileManager.existsSync(caiyunImagePath(file))
  } catch {
    return false
  }
}

/** 将项目 assets/caiyun 里的插画背景图全量拷到 App Group，返回拷贝数量 */
export function installCaiyunImages(): number {
  try {
    if (!FileManager.existsSync(CAIYUN_IMAGE_SRC_DIR)) return 0
    FileManager.createDirectorySync(CAIYUN_IMAGE_DIR, true)
    let count = 0
    for (const name of FileManager.readDirectorySync(CAIYUN_IMAGE_SRC_DIR)) {
      if (!/\.(jpg|jpeg|png)$/i.test(name)) continue
      FileManager.copyFileSync(Path.join(CAIYUN_IMAGE_SRC_DIR, name), caiyunImagePath(name))
      count++
    }
    if (count > 0 && FileManager.existsSync(WIDGET_IMAGE_CACHE_DIR)) {
      FileManager.removeSync(WIDGET_IMAGE_CACHE_DIR)
    }
    return count
  } catch (e) {
    console.error("安装彩云插画背景失败:", e)
    return 0
  }
}

/** 缺少彩云插画时自动补齐（首次运行 / 换设备无需手动点按钮） */
export function ensureCaiyunImages(): number {
  try {
    if (!FileManager.existsSync(CAIYUN_IMAGE_SRC_DIR)) return 0
    const srcNames = FileManager.readDirectorySync(CAIYUN_IMAGE_SRC_DIR).filter(n => /\.(jpg|jpeg|png)$/i.test(n))
    if (srcNames.length === 0) return 0

    const missing = srcNames.filter(n => !FileManager.existsSync(caiyunImagePath(n)))
    if (missing.length === 0) return 0

    FileManager.createDirectorySync(CAIYUN_IMAGE_DIR, true)
    for (const name of missing) {
      FileManager.copyFileSync(Path.join(CAIYUN_IMAGE_SRC_DIR, name), caiyunImagePath(name))
    }
    if (FileManager.existsSync(WIDGET_IMAGE_CACHE_DIR)) {
      FileManager.removeSync(WIDGET_IMAGE_CACHE_DIR)
    }
    return missing.length
  } catch (e) {
    console.error("自动安装彩云插画背景失败:", e)
    return 0
  }
}

// ===== 彩云 H5 天气图标（彩色模式）=====

export const CAIYUN_ICON_DIR = Path.join(
  FileManager.appGroupDocumentsDirectory,
  "weather_widget_icons"
)

const CAIYUN_ICON_SRC_DIR = Path.join(Script.directory, "assets", "caiyun_icons")

export function caiyunIconPath(file: string): string {
  return Path.join(CAIYUN_ICON_DIR, file)
}

export function hasCaiyunIcon(file: string): boolean {
  try {
    return FileManager.existsSync(caiyunIconPath(file))
  } catch {
    return false
  }
}

/** 将项目 assets/caiyun_icons 里的天气图标全量拷到 App Group，返回拷贝数量 */
export function installCaiyunIcons(): number {
  try {
    if (!FileManager.existsSync(CAIYUN_ICON_SRC_DIR)) return 0
    FileManager.createDirectorySync(CAIYUN_ICON_DIR, true)
    let count = 0
    for (const name of FileManager.readDirectorySync(CAIYUN_ICON_SRC_DIR)) {
      if (!/\.(png|jpg|jpeg)$/i.test(name)) continue
      FileManager.copyFileSync(Path.join(CAIYUN_ICON_SRC_DIR, name), caiyunIconPath(name))
      count++
    }
    if (count > 0 && FileManager.existsSync(WIDGET_IMAGE_CACHE_DIR)) {
      FileManager.removeSync(WIDGET_IMAGE_CACHE_DIR)
    }
    return count
  } catch (e) {
    console.error("安装彩云天气图标失败:", e)
    return 0
  }
}

/** 缺少天气图标时自动补齐（首次运行 / 换设备无需手动点按钮） */
export function ensureCaiyunIcons(): number {
  try {
    if (!FileManager.existsSync(CAIYUN_ICON_SRC_DIR)) return 0
    const srcNames = FileManager.readDirectorySync(CAIYUN_ICON_SRC_DIR).filter(n => /\.(png|jpg|jpeg)$/i.test(n))
    if (srcNames.length === 0) return 0

    const missing = srcNames.filter(n => !FileManager.existsSync(caiyunIconPath(n)))
    if (missing.length === 0) return 0

    FileManager.createDirectorySync(CAIYUN_ICON_DIR, true)
    for (const name of missing) {
      FileManager.copyFileSync(Path.join(CAIYUN_ICON_SRC_DIR, name), caiyunIconPath(name))
    }
    if (FileManager.existsSync(WIDGET_IMAGE_CACHE_DIR)) {
      FileManager.removeSync(WIDGET_IMAGE_CACHE_DIR)
    }
    return missing.length
  } catch (e) {
    console.error("自动安装彩云天气图标失败:", e)
    return 0
  }
}

// ===== 彩云 H5 预警图标（4 色 × 16 类）=====

export const ALERT_ICON_DIR = Path.join(
  FileManager.appGroupDocumentsDirectory,
  "weather_widget_alerts"
)

const ALERT_ICON_SRC_DIR = Path.join(Script.directory, "assets", "alert_icons")

export function alertIconPath(file: string): string {
  return Path.join(ALERT_ICON_DIR, file)
}

export function hasAlertIcon(file: string): boolean {
  try {
    return FileManager.existsSync(alertIconPath(file))
  } catch {
    return false
  }
}

/** 将项目 assets/alert_icons 里的预警图标全量拷到 App Group，返回拷贝数量 */
export function installAlertIcons(): number {
  try {
    if (!FileManager.existsSync(ALERT_ICON_SRC_DIR)) return 0
    FileManager.createDirectorySync(ALERT_ICON_DIR, true)
    let count = 0
    for (const name of FileManager.readDirectorySync(ALERT_ICON_SRC_DIR)) {
      if (!/\.(png|jpg|jpeg)$/i.test(name)) continue
      FileManager.copyFileSync(Path.join(ALERT_ICON_SRC_DIR, name), alertIconPath(name))
      count++
    }
    if (count > 0 && FileManager.existsSync(WIDGET_IMAGE_CACHE_DIR)) {
      FileManager.removeSync(WIDGET_IMAGE_CACHE_DIR)
    }
    return count
  } catch (e) {
    console.error("安装彩云预警图标失败:", e)
    return 0
  }
}

/** 缺少预警图标时自动补齐（首次运行 / 换设备无需手动点按钮） */
export function ensureAlertIcons(): number {
  try {
    if (!FileManager.existsSync(ALERT_ICON_SRC_DIR)) return 0
    const srcNames = FileManager.readDirectorySync(ALERT_ICON_SRC_DIR).filter(n => /\.(png|jpg|jpeg)$/i.test(n))
    if (srcNames.length === 0) return 0

    const missing = srcNames.filter(n => !FileManager.existsSync(alertIconPath(n)))
    if (missing.length === 0) return 0

    FileManager.createDirectorySync(ALERT_ICON_DIR, true)
    for (const name of missing) {
      FileManager.copyFileSync(Path.join(ALERT_ICON_SRC_DIR, name), alertIconPath(name))
    }
    if (FileManager.existsSync(WIDGET_IMAGE_CACHE_DIR)) {
      FileManager.removeSync(WIDGET_IMAGE_CACHE_DIR)
    }
    return missing.length
  } catch (e) {
    console.error("自动安装彩云预警图标失败:", e)
    return 0
  }
}
