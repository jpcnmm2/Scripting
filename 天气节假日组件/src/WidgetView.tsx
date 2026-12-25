import {
  Button,
  Capsule,
  GeometryReader,
  Grid,
  GridRow,
  HStack,
  Image,
  Link,
  Path,
  Rectangle,
  RoundedRectangle,
  Script,
  Spacer,
  Text,
  VStack,
  Widget,
  ZStack,
  type Color,
  type DynamicShapeStyle,
  type ShapeStyle,
} from "scripting"
import {
  BG_IMAGE_PATH,
  hasCustomBgImage,
  hasCaiyunImage,
  hasCaiyunIcon,
  hasAlertIcon,
  hasSkyImage,
  caiyunImagePath,
  caiyunIconPath,
  alertIconPath,
  skyImagePath,
  type WidgetConfig,
} from "./config"
import type { WidgetModel } from "./weatherService"
import { getSkyGradient, getSkyPhoto, getCaiyunPhoto, getHolidayGradient, getSkyconLabel } from "./theme"
import {
  buildHolidayGroups,
  formatHolidayDiff,
  getHolidayThemeKind,
  type HolidayGroups,
} from "./holidays"
import { RefreshWeatherIntent } from "../app_intents"

function getTextColor(config: WidgetConfig): Color {
  return (config.globalColor || "#FFFFFF") as Color
}

/** 天气图标渲染模式：单色 / SF Symbols 多彩（太阳黄、雨滴蓝，云保持文字色） */
function getIconMode(config: WidgetConfig) {
  return config.iconStyle === "color" ? ("multicolor" as const) : ("monochrome" as const)
}

/** 天气图标：彩色模式用彩云 H5 图标（按雨雪档位区分），单色模式 / 缺图时回落 SF Symbols */
function WeatherIcon({
  config,
  symbol,
  iconFile,
  size,
  colorSize,
  fg,
}: {
  config: WidgetConfig
  symbol: string
  iconFile?: string | null
  size: number
  /** 彩色模式（彩云 PNG）下的尺寸，缺省同 size；PNG 画布留白多，实时图标需单独放大 */
  colorSize?: number
  fg?: Color
}) {
  if (config.iconStyle === "color" && iconFile && hasCaiyunIcon(iconFile)) {
    const s = colorSize ?? size
    return (
      <Image
        filePath={caiyunIconPath(iconFile)}
        resizable
        scaleToFit
        frame={{ width: s, height: s }}
      />
    )
  }
  return (
    <Image
      systemName={symbol}
      symbolRenderingMode={getIconMode(config)}
      resizable
      scaleToFit
      foregroundStyle={fg}
      frame={{ width: size, height: size }}
    />
  )
}

/** 次要信息（地理位置、体感温度·湿度）的弱化透明度，低于正文的 0.9（街道/体感 = 节假日类别 0.7，区名 0.8） */
const MUTED_TEXT = 0.7

/** 顶部日期区第二行文案：风力/体感/湿度 或 周数/周几 */
function getSubtitleText(model: WidgetModel, config: WidgetConfig): string {
  if (config.topSubtitle === "week") return model.weekInfo
  const hum = model.humidity > 0 ? `${model.humidity}%` : "--"
  return `风力 ${model.windLevel}级 · 体感 ${model.apparentTemp}° · 湿度 ${hum}`
}

/** 彩色模式下体感/湿度/风力图标的点缀色（文字本身保持单色） */
const SUBTITLE_ICON_COLOR = {
  thermometer: "#FF8A00",
  humidity: "#7FD3F0",
  wind: "#9BE4B8",
}

/** 节假日四类别图标（取自 Egern Countdown.js），配色分昼夜两套 */
const HOLIDAY_CATEGORY_ICON: Record<string, string> = {
  legal: "building.columns.fill",
  folk: "moon.stars.fill",
  intl: "globe.americas.fill",
  exclusive: "gift.fill",
}
/** 节假日类别标签统一用民俗的金色（四色太杂，已按用户要求统一） */
const HOLIDAY_LABEL_COLOR_NIGHT = "#D6A53A"
const HOLIDAY_LABEL_COLOR_DAY = "#FFC300"
function getHolidayCategoryColor(_cat: string, night: boolean): string {
  return night ? HOLIDAY_LABEL_COLOR_NIGHT : HOLIDAY_LABEL_COLOR_DAY
}

/** 节假日类别标签的半透底色：彩色模式固定半透黑，纯文字模式随系统深浅色自适应 */
const HOLIDAY_LABEL_BG_COLOR = "rgba(0,0,0,0.32)" as Color
const HOLIDAY_LABEL_BG_PLAIN: DynamicShapeStyle = {
  light: "rgba(0,0,0,0.32)",
  dark: "rgba(255,255,255,0.22)",
}
const HOLIDAY_LABEL_BG_SHAPE = { type: "rect", cornerRadius: 4, style: "continuous" } as const

/** 顶部第二行：彩色模式下体感/湿度各带图标，否则回退纯文字 */
function SubtitleLine({
  model,
  config,
  font,
  night,
}: {
  model: WidgetModel
  config: WidgetConfig
  font: number
  night: boolean
}) {
  const fg = getTextColor(config)
  if (config.textStyle !== "color" || config.topSubtitle === "week") {
    return (
      <Text font={font} foregroundStyle={fg} opacity={MUTED_TEXT} lineLimit={1} minScaleFactor={0.75}>
        {getSubtitleText(model, config)}
      </Text>
    )
  }
  const palette = SUBTITLE_ICON_COLOR
  const hum = model.humidity > 0 ? `${model.humidity}%` : "--"
  const iconSize = font + 1
  return (
    <HStack spacing={2}>
      <Image
        systemName="wind"
        resizable
        scaleToFit
        foregroundStyle={palette.wind as Color}
        frame={{ width: iconSize, height: iconSize }}
      />
      <Text font={font} foregroundStyle={fg} opacity={0.92} monospacedDigit lineLimit={1}>
        {model.windLevel}级
      </Text>
      <Image
        systemName="thermometer.medium"
        resizable
        scaleToFit
        foregroundStyle={palette.thermometer as Color}
        frame={{ width: iconSize, height: iconSize }}
      />
      <Text font={font} foregroundStyle={fg} opacity={0.92} monospacedDigit lineLimit={1}>
        {model.apparentTemp}°
      </Text>
      <Image
        systemName="drop.fill"
        resizable
        scaleToFit
        foregroundStyle={palette.humidity as Color}
        frame={{ width: iconSize, height: iconSize }}
      />
      <Text font={font} foregroundStyle={fg} opacity={0.92} monospacedDigit lineLimit={1}>
        {hum}
      </Text>
    </HStack>
  )
}

function getBgStyle(
  model: WidgetModel,
  config: WidgetConfig,
  themeKind: "weekend" | "festival" | null
): ShapeStyle {
  // 周末 / 节日主题色优先（仅非图片模式；图片模式在图层上叠色）
  if (themeKind && config.bgMode !== "photo") {
    return getHolidayGradient(themeKind, model.isNight)
  }
  // 跟随实时天气：按 skycon 渲染彩云风天空渐变（界面里可切回纯色）
  if (config.bgMode !== "solid") {
    const gradient = getSkyGradient(model.skycon, model.isNight)
    if (gradient) return gradient
  }
  return (model.isNight ? config.nightColor : config.dayColor) as Color
}

function withBgModifier(
  config: WidgetConfig,
  model: WidgetModel,
  isDark: boolean,
  themeKind: "weekend" | "festival" | null
): ShapeStyle {
  // 有背景图时容器背景必须透明，否则会盖住图片
  if (getBgImagePath(model, config, isDark)) return "clear" as Color
  return getBgStyle(model, config, themeKind)
}

/** 当前选白天图还是夜间图：跟随系统外观或天气日夜 */
function pickNight(model: WidgetModel, config: WidgetConfig, isDark: boolean): boolean {
  if (config.bgAppearance === "light") return false
  if (config.bgAppearance === "dark") return true
  return config.bgAppearance === "system" ? isDark : model.isNight
}

/** 当前应使用的背景图（自定义图优先，其次天气天空照 / 彩云插画） */
function getBgImagePath(model: WidgetModel, config: WidgetConfig, isDark: boolean): string | null {
  if (config.useCustomBgImage && hasCustomBgImage()) return BG_IMAGE_PATH
  if (config.bgMode === "photo") {
    const photo = getSkyPhoto(model.skycon, pickNight(model, config, isDark))
    if (photo && hasSkyImage(photo.file)) return skyImagePath(photo.file)
  }
  if (config.bgMode === "caiyun") {
    const photo = getCaiyunPhoto(model.skycon, pickNight(model, config, isDark))
    if (photo && hasCaiyunImage(photo.file)) return caiyunImagePath(photo.file)
  }
  return null
}

/** 蒙版档位倍率：浅 ×0.72 / 标准 ×1 / 深 ×1.25，结果封顶 0.7 */
function applyShadeLevel(shade: number, config: WidgetConfig): number {
  const factor = config.bgShadeLevel === "light" ? 0.72 : config.bgShadeLevel === "deep" ? 1.25 : 1
  return Math.min(0.7, Math.round(shade * factor * 100) / 100)
}

/** 背景图上叠的暗色蒙版透明度 */
function getBgShade(model: WidgetModel, config: WidgetConfig, isDark: boolean): number {
  let base = 0
  if (config.useCustomBgImage && hasCustomBgImage()) {
    base = 0.35
  } else if (config.bgMode === "photo") {
    base = getSkyPhoto(model.skycon, pickNight(model, config, isDark))?.shade ?? 0
  } else if (config.bgMode === "caiyun") {
    // 彩云插画不叠暗色蒙版（用户 2026-12-13 要求）
    base = 0
  }
  return base > 0 ? applyShadeLevel(base, config) : 0
}

/** 白天蒙版统一使用的青蓝（取自彩云天气截图主色 #52A0D2） */
const DAY_SHADE_BLUE = "#52A0D2"

/** 夜间蒙版底色：夜色深蓝（带一点紫调，避免纯黑死板） */
const NIGHT_SHADE_BLUE = "#0B1330"

/** 把内容包在天空照背景上（widget 只渲染内容层的 Image，widgetBackground 的 view 会被忽略） */
function withPhotoBg(
  model: WidgetModel,
  config: WidgetConfig,
  content: any,
  isDark: boolean,
  themeKind: "weekend" | "festival" | null,
  widgetSize?: { width: number; height: number }
) {
  const widgetW = widgetSize?.width ?? Widget.displaySize.width
  const widgetH = widgetSize?.height ?? Widget.displaySize.height
  const bgPath = getBgImagePath(model, config, isDark)
  if (!bgPath) return content
  const shade = getBgShade(model, config, isDark)
  // 白天/夜间都用「不透明底色 + 低透明度天空照」：白天用青蓝，夜间用夜色深蓝
  const nightShade = pickNight(model, config, isDark)
  // 彩云插画不叠任何蒙版：整图不透明直接铺满
  const noMask = config.bgMode === "caiyun" && !(config.useCustomBgImage && hasCustomBgImage())
  const levelFactor = config.bgShadeLevel === "light" ? 1.35 : config.bgShadeLevel === "deep" ? 0.7 : 1
  const photoOpacity = noMask
    ? 1
    : nightShade
      ? Math.max(0.2, Math.min(0.75, (1 - shade * 1.8) * levelFactor))
      : Math.max(0.08, Math.min(0.45, 0.22 * levelFactor))
  const tint =
    themeKind === "festival"
      ? "rgba(214,150,60,0.28)"
      : themeKind === "weekend"
        ? "rgba(58,116,180,0.26)"
        : null
  // 宽扁容器（中号）裁切时保留图片底部，避免只看到上方纯色天空
  const photoAlign = widgetH / widgetW < 0.7 ? "bottom" : "center"
  return (
    <VStack spacing={0} frame={{ width: widgetW, height: widgetH }}>
      <ZStack frame={{ width: widgetW, height: widgetH }}>
        <Rectangle
          fill={(nightShade ? NIGHT_SHADE_BLUE : DAY_SHADE_BLUE) as Color}
          frame={{ width: widgetW, height: widgetH }}
          opacity={noMask ? 0 : 1}
        />
        <Image
          filePath={bgPath}
          resizable
          scaleToFill
          opacity={photoOpacity}
          frame={{ width: widgetW, height: widgetH, alignment: photoAlign }}
        />
        {tint ? (
          <Rectangle fill={tint as Color} frame={{ width: widgetW, height: widgetH }} />
        ) : null}
        {content}
      </ZStack>
    </VStack>
  )
}

/**
 * 日温度区间条：整条代表近 4 日（含今天）的总温度区间，
 * 高亮段代表该日的 min~max，便于看出升温/降温趋势。
 */
function DailyRangeBar({
  min,
  max,
  globalMin,
  globalMax,
  height,
  fgColor,
}: {
  min: number
  max: number
  globalMin: number
  globalMax: number
  height: number
  fgColor: Color
}) {
  const span = Math.max(1, globalMax - globalMin)
  const startRatio = Math.max(0, Math.min(1, (min - globalMin) / span))
  const endRatio = Math.max(startRatio, Math.min(1, (max - globalMin) / span))
  return (
    <HStack spacing={0} frame={{ maxWidth: "infinity", height }}>
      <GeometryReader>
        {(proxy) => {
          const width = Math.max(1, proxy.size.width)
          const startX = Math.round(width * startRatio)
          const barW = Math.max(height, Math.round(width * Math.max(0.12, endRatio - startRatio)))
          return (
            <ZStack alignment="leading" frame={{ width, height }}>
              <Capsule fill="rgba(255,255,255,0.22)" frame={{ width, height }} />
              <Capsule
                fill={fgColor}
                frame={{ width: barW, height }}
                offset={{ x: Math.min(startX, Math.max(0, width - barW)), y: 0 }}
              />
            </ZStack>
          )
        }}
      </GeometryReader>
    </HStack>
  )
}

/**
 * 日温度条高亮段颜色（仅彩色模式）：按当日均温在 4 日总区间中的位置取冷→暖色。
 * 冷 = 蓝，中 = 青/绿，热 = 橙/红，便于一眼看出升降温。
 */
function getTempBarColor(avg: number, globalMin: number, globalMax: number): string {
  const span = Math.max(1, globalMax - globalMin)
  const t = Math.max(0, Math.min(1, (avg - globalMin) / span))
  if (t < 0.25) return "#5FB4E8"
  if (t < 0.45) return "#9DD4F2"
  if (t < 0.65) return "#E8F6FE"
  if (t < 0.85) return "#FBC46B"
  return "#F2977F"
}

function TempRangeBar({
  progress,
  width,
  height,
  fgColor,
}: {
  progress: number
  width: number
  height: number
  fgColor: Color
}) {
  const clamped = Math.max(0.12, Math.min(1, progress))
  const fillWidth = Math.max(height, Math.round(width * clamped))
  return (
    <ZStack alignment="leading" frame={{ width, height }}>
      <Capsule
        fill="rgba(255,255,255,0.22)"
        frame={{ width, height }}
      />
      <Capsule
        fill={fgColor}
        frame={{ width: fillWidth, height }}
      />
    </ZStack>
  )
}

function TopBar({
  model,
  config,
  compact,
  night,
  isLarge,
  maskLocation,
}: {
  model: WidgetModel
  config: WidgetConfig
  compact: boolean
  night: boolean
  isLarge: boolean
  /** 仅用于展示图：模糊地理位置文字 */
  maskLocation?: boolean
}) {
  const fg = getTextColor(config)
  // 实时温度与图标：中号略小，大号保持原尺寸；窄屏再降一档
  const realtimeTempFont = isLarge ? (compact ? 26 : 30) : compact ? 24 : 26
  const realtimeIconSize = isLarge ? (compact ? 20 : 24) : compact ? 18 : 20
  // Text 行框顶部自带字体 ascent 留白，向上补偿使数字字形顶部与图标顶部对齐
  const realtimeTempOffset = -Math.round(realtimeTempFont * 0.15)
  const district = model.locationArea?.district || "定位中"
  const street = model.locationArea?.street || model.locationArea?.city || ""

  return (
    <HStack alignment="top" spacing={6} frame={{ maxWidth: "infinity" }}>
      {config.isShowLocation ? (
        <VStack
          alignment="leading"
          spacing={1}
          frame={{ width: compact ? 52 : 60, alignment: "leading" }}
          offset={{ x: 0, y: 3 }}
          blur={maskLocation ? 4 : undefined}
        >
          <Text
            font={compact ? 11 : 12}
            fontWeight="medium"
            foregroundStyle={fg}
            opacity={0.8}
            lineLimit={1}
            minScaleFactor={0.75}
          >
            {district}
          </Text>
          <Text
            font={compact ? 10 : 11}
            foregroundStyle={fg}
            opacity={0.7}
            lineLimit={1}
            minScaleFactor={0.75}
          >
            {street || "当前位置"}
          </Text>
        </VStack>
      ) : null}

      <VStack
        alignment="leading"
        spacing={1}
        offset={{ x: 0, y: 3 }}
      >
        <Text
          font={compact ? 10 : 11}
          fontWeight="medium"
          foregroundStyle={fg}
          lineLimit={1}
          minScaleFactor={0.7}
        >
          {model.dateTitle} {model.lunarText}
        </Text>
        {model.alertLabel ? (
          <HStack spacing={3} alignment="center">
            {model.alertIconFile && hasAlertIcon(model.alertIconFile) ? (
              <Image
                filePath={alertIconPath(model.alertIconFile)}
                resizable
                scaleToFit
                frame={{ width: compact ? 12 : 13, height: compact ? 12 : 13 }}
              />
            ) : null}
            <Text
              font={compact ? 10 : 11}
              fontWeight="semibold"
              foregroundStyle={fg}
              opacity={0.95}
              lineLimit={1}
              minScaleFactor={0.75}
            >
              {model.alertLabel}
            </Text>
          </HStack>
        ) : null}
      </VStack>

      <VStack
        alignment="trailing"
        spacing={0}
        frame={{ maxWidth: "infinity", alignment: "trailing" }}
      >
        <HStack alignment="top" spacing={compact ? 4 : 6}>
          <HStack alignment="center" spacing={3}>
            <Text
              font={compact ? 12 : 13}
              fontWeight="semibold"
              foregroundStyle={fg}
              opacity={0.9}
              lineLimit={1}
              layoutPriority={1}
              fixedSize={{ horizontal: true, vertical: false }}
            >
              {model.weatherText || getSkyconLabel(model.skycon)}
            </Text>
            <WeatherIcon
              config={config}
              symbol={model.realtimeSymbol}
              iconFile={model.realtimeIconFile}
              size={realtimeIconSize}
              colorSize={realtimeIconSize + 6}
              fg={fg}
            />
          </HStack>

          <Text
            font={realtimeTempFont}
            fontWeight="regular"
            fontDesign="rounded"
            foregroundStyle={fg}
            monospacedDigit
            lineLimit={1}
            minScaleFactor={0.7}
            offset={{ x: 0, y: realtimeTempOffset }}
          >
            {model.currentTemp}°
          </Text>

          <VStack alignment="center" spacing={1} frame={{ width: compact ? 50 : 56 }}>
          <HStack frame={{ width: compact ? 50 : 56 }}>
            <Text font={10} fontWeight="semibold" foregroundStyle={fg} monospacedDigit>
              {model.todayMin}°
            </Text>
            <Spacer />
            <Text font={10} fontWeight="semibold" foregroundStyle={fg} monospacedDigit>
              {model.todayMax}°
            </Text>
          </HStack>

          <TempRangeBar
            progress={model.tempProgress}
            width={compact ? 50 : 56}
            height={5}
            fgColor={fg}
          />
        </VStack>
        </HStack>
        <HStack spacing={4} frame={{ maxWidth: "infinity", alignment: "trailing" }}>
          <HStack layoutPriority={1}>
            <SubtitleLine model={model} config={config} font={compact ? 9 : 10} night={night} />
          </HStack>
          <Text
            font={9}
            fontWeight="semibold"
            foregroundStyle="rgba(255,255,255,0.95)"
            lineLimit={1}
            minScaleFactor={0.7}
            frame={{ width: compact ? 50 : 56, height: 13 }}
            background={{
              style: model.aqiColor as Color,
              shape: { type: "rect", cornerRadius: 4, style: "continuous" },
            }}
          >
            {model.aqiValue} - {model.aqiDesc}
          </Text>
        </HStack>
      </VStack>
    </HStack>
  )
}

function LeftEventOrQuoteSection({
  model,
  config,
  compact,
}: {
  model: WidgetModel
  config: WidgetConfig
  compact: boolean
}) {
  const fg = getTextColor(config)
  const calUrl = `calshow:${Math.floor(Date.now() / 1000) - 978307200}`

  if (model.showYY || model.events.length === 0) {
    const emptyText = model.calendarError
      ? "日历读取失败 · 检查日历权限"
      : "近期暂无日历日程"
    const yyText = model.hitokoto?.hitokoto || (model.events.length === 0 && !model.showYY ? emptyText : "保持热爱，奔赴山海。")
    const yyFrom = model.hitokoto
      ? [model.hitokoto.from_who, model.hitokoto.from].filter(Boolean).join("   ")
      : ""

    return (
      <Link url={calUrl} buttonStyle="plain">
        <VStack
          alignment="leading"
          spacing={4}
          frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}
        >
          <Spacer />
          <Text
            font={compact ? 11 : 12}
            fontWeight="light"
            foregroundStyle={fg}
            lineLimit={4}
            minScaleFactor={0.8}
          >
            {yyText}
          </Text>
          <Spacer />
          {yyFrom ? (
            <HStack frame={{ maxWidth: "infinity" }}>
              <Spacer />
              <Text
                font={9}
                fontWeight="light"
                foregroundStyle={fg}
                opacity={0.78}
                lineLimit={1}
              >
                {yyFrom}
              </Text>
            </HStack>
          ) : null}
        </VStack>
      </Link>
    )
  }

  // ===== 关键修改点：根据日程数量动态调整尺寸，防止把底部文字挤掉 =====
  const count = model.events.length
  const isDense = count >= 3
  
  // 日程越多，单个元素越矮，间距越小
  const rectHeight = count >= 4 ? 14 : count === 3 ? 18 : (compact ? 24 : 26)
  const itemSpacing = count >= 4 ? 1 : count === 3 ? 2 : (compact ? 4 : 6)
  const titleFont = isDense ? 12 : (compact ? 12 : 13)
  const timeFont = isDense ? 9 : 10

  return (
    <Link url={calUrl} buttonStyle="plain">
      <VStack
        alignment="leading"
        spacing={itemSpacing}
        frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}
      >
        {model.events.map(ev => (
          <HStack key={ev.id} alignment="center" spacing={6} frame={{ maxWidth: "infinity", alignment: "leading" }}>
            <RoundedRectangle
              fill={(ev.color || "#38BDF8") as Color}
              cornerRadius={2}
              frame={{ width: 3, height: rectHeight }}
            />
            <VStack alignment="leading" spacing={1} frame={{ maxWidth: "infinity", alignment: "leading" }}>
              <Text
                font={titleFont}
                fontWeight="bold"
                foregroundStyle={fg}
                lineLimit={1}
              >
                {ev.title}
              </Text>
              <Text
                font={timeFont}
                fontWeight="medium"
                foregroundStyle={(ev.isSoon ? "#FFFF00" : "rgba(255,255,255,0.68)") as Color}
                lineLimit={1}
              >
                {ev.timeText}
              </Text>
            </VStack>
          </HStack>
        ))}
        <Spacer />
      </VStack>
    </Link>
  )
}

/** 节假日倒计时面板：法定 / 民俗 / 国际 / 专属 2×2 */
function HolidayCountdownPanel({
  config,
  compact,
  night,
}: {
  config: WidgetConfig
  compact: boolean
  night: boolean
}) {
  const fg = getTextColor(config)
  const groups = buildHolidayGroups(config)
  const per = Math.max(1, Math.min(3, config.holidayPerCategory || 1))

  const cell = (cat: keyof HolidayGroups, label: string) => {
    const items = groups[cat].slice(0, per)
    const catStyle = HOLIDAY_CATEGORY_ICON[cat]
    const useColor = config.textStyle === "color" && catStyle
    const catColor = getHolidayCategoryColor(cat, night)
    return (
      <VStack
        alignment="leading"
        spacing={1}
        frame={{ maxHeight: "infinity", alignment: "topLeading" }}
      >
        {useColor ? (
          <HStack
            alignment="center"
            spacing={3}
            padding={{ horizontal: 4, vertical: 1 }}
            background={{ style: HOLIDAY_LABEL_BG_COLOR, shape: HOLIDAY_LABEL_BG_SHAPE }}
          >
            <Image
              systemName={catStyle}
              resizable
              scaleToFit
              foregroundStyle={catColor as Color}
              frame={{ width: 10, height: 10 }}
            />
            <Text
              font={10}
              fontWeight="medium"
              foregroundStyle={catColor as Color}
              lineLimit={1}
            >
              {label}
            </Text>
          </HStack>
        ) : (
          <Text
            font={10}
            foregroundStyle={fg}
            opacity={0.7}
            lineLimit={1}
            padding={{ horizontal: 4, vertical: 1 }}
            background={{ style: HOLIDAY_LABEL_BG_PLAIN, shape: HOLIDAY_LABEL_BG_SHAPE }}
          >
            {label}
          </Text>
        )}
        {items.length === 0 ? (
          <Text font={compact ? 11 : 12} foregroundStyle={fg} opacity={0.5} lineLimit={1}>
            暂无
          </Text>
        ) : (
          items.map(item => (
            <Text
              key={item.name}
              font={compact ? 11 : 12}
              fontWeight="medium"
              foregroundStyle={fg}
              lineLimit={1}
              minScaleFactor={1}
            >
              {item.name} {formatHolidayDiff(item.diff)}
            </Text>
          ))
        )}
      </VStack>
    )
  }

  return (
    <Grid
      alignment="leading"
      horizontalSpacing={compact ? 10 : 12}
      verticalSpacing={compact ? 4 : 6}
      frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}
    >
      <GridRow alignment="top">
        {cell("legal", "法定")}
        {cell("folk", "民俗")}
      </GridRow>
      <GridRow alignment="top">
        {cell("intl", "国际")}
        {cell("exclusive", "专属")}
      </GridRow>
    </Grid>
  )
}

function RightWeatherForecastSection({
  model,
  config,
  compact,
  night,
}: {
  model: WidgetModel
  config: WidgetConfig
  compact: boolean
  night: boolean
}) {
  const fg = getTextColor(config)
  const rainColor = "#FFFFFF" as Color
  // 近 4 日（今天 + 未来三天）的总温度区间，作为三天温度条的共同基准
  const globalMin = Math.min(model.todayMin, ...model.daily.map(d => d.min))
  const globalMax = Math.max(model.todayMax, ...model.daily.map(d => d.max))

  return (
    <Link url="https://caiyunapp.com/weather/" buttonStyle="plain">
      <VStack
        alignment="center"
        spacing={compact ? 4 : 6}
        frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "center" }}
      >
        {/* 逐小时预报 */}
        <HStack alignment="center" spacing={compact ? 4 : 6} frame={{ maxWidth: "infinity" }}>
          {model.hourly.map((item, idx) => {
            const c = item.isRain ? rainColor : fg
            return (
              <VStack key={`${item.label}-${idx}`} alignment="center" spacing={2} frame={{ maxWidth: "infinity" }}>
                <Text font={9} foregroundStyle={c} lineLimit={1} minScaleFactor={0.7}>
                  {item.label}
                </Text>
                <WeatherIcon
                  config={config}
                  symbol={item.symbol}
                  iconFile={item.iconFile}
                  size={15}
                  fg={c}
                />
                <Text font={11} fontWeight="semibold" foregroundStyle={c} monospacedDigit lineLimit={1} fixedSize={{ horizontal: true, vertical: false }}>
                  {item.temp}°
                </Text>
              </VStack>
            )
          })}
        </HStack>

        {/* 未来三天预报 */}
        <HStack alignment="center" spacing={6} frame={{ maxWidth: "infinity" }}>
          {model.daily.map((d, idx) => (
            <VStack key={`${d.weekday}-${idx}`} alignment="center" spacing={2} frame={{ maxWidth: "infinity" }}>
              <HStack alignment="center" spacing={3}>
                <Text font={9} fontWeight="bold" fontDesign="rounded" foregroundStyle={fg} lineLimit={1}>
                  {d.weekday}
                </Text>
                <WeatherIcon
                  config={config}
                  symbol={d.symbol}
                  iconFile={d.iconFile}
                  size={14}
                  fg={fg}
                />
              </HStack>
              <DailyRangeBar
                min={d.min}
                max={d.max}
                globalMin={globalMin}
                globalMax={globalMax}
                height={4}
                fgColor={
                  (config.textStyle === "color"
                    ? getTempBarColor((d.min + d.max) / 2, globalMin, globalMax)
                    : fg) as Color
                }
              />
              <HStack frame={{ maxWidth: "infinity" }}>
                <Text
                  font={11}
                  fontWeight="semibold"
                  foregroundStyle={fg}
                  opacity={0.8}
                  monospacedDigit
                  lineLimit={1}
                  minScaleFactor={0.8}
                >
                  {d.min}°
                </Text>
                <Spacer />
                <Text
                  font={11}
                  fontWeight="semibold"
                  foregroundStyle={fg}
                  opacity={0.95}
                  monospacedDigit
                  lineLimit={1}
                  minScaleFactor={0.8}
                >
                  {d.max}°
                </Text>
              </HStack>
            </VStack>
          ))}
        </HStack>
      </VStack>
    </Link>
  )
}

function SmallWeatherWidget({
  model,
  config,
  isDark,
  widgetSize,
}: {
  model: WidgetModel
  config: WidgetConfig
  isDark: boolean
  widgetSize?: { width: number; height: number }
}) {
  const fg = getTextColor(config)
  const district = model.locationArea?.district || model.locationArea?.city || "天气"
  const themeKind = getHolidayThemeKind(config)
  return withPhotoBg(
    model,
    config,
    <VStack
      alignment="leading"
      spacing={6}
      padding={12}
      frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}
      widgetBackground={withBgModifier(config, model, isDark, themeKind)}
    >
      <HStack alignment="center">
        <VStack alignment="leading" spacing={1}>
          <Text font={12} fontWeight="semibold" foregroundStyle={fg} opacity={0.8} lineLimit={1}>
            {district}
          </Text>
          <SubtitleLine
            model={model}
            config={config}
            font={10}
            night={pickNight(model, config, isDark)}
          />
        </VStack>
        <Spacer />
        <WeatherIcon
          config={config}
          symbol={model.realtimeSymbol}
          iconFile={model.realtimeIconFile}
          size={22}
          colorSize={28}
          fg={fg}
        />
      </HStack>

      <HStack alignment="firstTextBaseline" spacing={6}>
        <Text font={34} fontDesign="rounded" foregroundStyle={fg} monospacedDigit>
          {model.currentTemp}°
        </Text>
        <Spacer />
        <VStack alignment="trailing" spacing={2}>
          <Text
            font={9}
            fontWeight="semibold"
            foregroundStyle="#FFFFFF"
            padding={{ horizontal: 6, vertical: 2 }}
            background={{
              style: model.aqiColor as Color,
              shape: { type: "rect", cornerRadius: 4, style: "continuous" },
            }}
          >
            {model.aqiValue} {model.aqiDesc}
          </Text>
          <Text font={10} foregroundStyle={fg} opacity={0.9} monospacedDigit>
            {model.todayMin}° / {model.todayMax}°
          </Text>
        </VStack>
      </HStack>

      <Spacer />

      <Text font={10} fontWeight="semibold" foregroundStyle={fg} opacity={0.9} lineLimit={2}>
        {model.bottomText}
      </Text>
    </VStack>,
    isDark,
    themeKind,
    widgetSize
  )
}

/** 粗略估算文本宽度：CJK/全角按 1em，ASCII/其他按 0.58em */
function estimateTextWidth(text: string, fontSize: number): number {
  let width = 0
  for (const ch of text || "") {
    width += ch.charCodeAt(0) > 0x2e7f ? fontSize : fontSize * 0.58
  }
  return width
}

/** 日程模式左栏宽度：按日程实际内容估算（带上下限），右侧预报区自适应剩余宽度 */
function getEventsPanelWidth(
  model: WidgetModel,
  compact: boolean,
  maxWidth: number
): number {
  if (model.showYY || model.events.length === 0) return maxWidth
  const count = model.events.length
  const isDense = count >= 3
  const titleFont = isDense ? 12 : compact ? 12 : 13
  const timeFont = isDense ? 9 : 10
  let textWidth = 0
  for (const ev of model.events) {
    textWidth = Math.max(
      textWidth,
      estimateTextWidth(ev.title, titleFont),
      estimateTextWidth(ev.timeText, timeFont)
    )
  }
  // 3pt 指示条 + 6pt 间距 + 4pt 余量
  const natural = Math.ceil(textWidth) + 3 + 6 + 4
  return Math.max(84, Math.min(maxWidth, natural))
}

function MediumOrLargeWeatherWidget({
  model,
  config,
  isLarge,
  isDark,
  widgetSize,
  maskLocation,
}: {
  model: WidgetModel
  config: WidgetConfig
  isLarge: boolean
  isDark: boolean
  widgetSize?: { width: number; height: number }
  maskLocation?: boolean
}) {
  const fg = getTextColor(config)
  const size = widgetSize ?? Widget.displaySize
  const compact = size.width < 340
  const widgetW = size.width
  const widgetH = size.height
  const contentW = widgetW - (compact ? 24 : 28) - 8
  const eventsMaxWidth = Math.round(contentW * 0.58)
  const eventsPanelWidth = getEventsPanelWidth(model, compact, eventsMaxWidth)
  const isEventsPanel = config.leftPanel !== "holidays"
  const themeKind = getHolidayThemeKind(config)
  const night = pickNight(model, config, isDark)
  const body = (
    <VStack
      alignment="leading"
      spacing={isLarge ? 4 : 0}
      // 真实 widget 会忽略 padding.vertical；预览环境会执行，预览时置 0 模拟真实布局避免底部溢出
      padding={{
        horizontal: compact ? 12 : 14,
        vertical: widgetSize ? 0 : compact ? 10 : 12,
      }}
      frame={{
        width: widgetW,
        height: widgetH,
        alignment: "topLeading",
      }}
      widgetBackground={withBgModifier(config, model, isDark, themeKind)}
    >
      <TopBar model={model} config={config} compact={compact} night={night} isLarge={isLarge} maskLocation={maskLocation} />

      <HStack
        alignment="top"
        spacing={isEventsPanel ? 10 : 4}
        frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
      >
        <VStack
          frame={
            !isEventsPanel
              ? { maxHeight: "infinity" }
              : {
                  width: eventsPanelWidth,
                  maxHeight: "infinity",
                }
          }
          offset={{ x: 0, y: isLarge ? -4 : -7 }}
        >
          {!isEventsPanel ? (
            <HolidayCountdownPanel config={config} compact={compact} night={night} />
          ) : (
            <LeftEventOrQuoteSection model={model} config={config} compact={compact} />
          )}
        </VStack>
        <VStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
          <RightWeatherForecastSection model={model} config={config} compact={compact} night={night} />
        </VStack>
      </HStack>

      {isLarge ? (
        <Capsule fill="rgba(255,255,255,0.22)" frame={{ maxWidth: "infinity", height: 1 }} />
      ) : null}

      {/* 节假日区域与底部降水行的留白（widget 不执行 padding.vertical，用透明垫片） */}
      <Rectangle
        fill={`rgba(0,0,0,0)` as Color}
        frame={{ maxWidth: "infinity", height: isLarge ? 4 : 2 }}
      />

      <HStack
        spacing={6}
        frame={{ maxWidth: "infinity", alignment: "leading" }}
        offset={{ x: 0, y: isLarge ? -4 : -2 }}
      >
        <Text
          font={11}
          fontWeight="semibold"
          foregroundStyle={fg}
          opacity={0.9}
          lineLimit={1}
          minScaleFactor={0.7}
          frame={{ maxWidth: "infinity", alignment: "leading" }}
        >
          {model.bottomText}
        </Text>
        <Button intent={RefreshWeatherIntent(undefined)} buttonStyle="plain">
          <HStack spacing={3} padding={{ horizontal: 6, vertical: 3 }} contentShape="capsule">
            <Text font={10} foregroundStyle={fg} opacity={0.9} monospacedDigit lineLimit={1}>
              {model.updatedAt}
            </Text>
            <Image
              systemName="arrow.triangle.2.circlepath"
              resizable
              scaleToFit
              foregroundStyle={fg}
              frame={{ width: 10, height: 10 }}
            />
          </HStack>
        </Button>
      </HStack>

      {/* 底部留白（widget 不执行 padding.vertical，用透明垫片抬升底边距；顶部位置不受影响） */}
      <Rectangle
        fill={`rgba(0,0,0,0)` as Color}
        frame={{ maxWidth: "infinity", height: 4 }}
      />
    </VStack>
  )

  return withPhotoBg(model, config, body, isDark, themeKind, size)
}

function AccessoryWeatherWidget({
  model,
  config,
}: {
  model: WidgetModel
  config: WidgetConfig
}) {
  return (
    <HStack alignment="center" spacing={6}>
      <WeatherIcon
        config={config}
        symbol={model.realtimeSymbol}
        iconFile={model.realtimeIconFile}
        size={20}
        colorSize={24}
      />
      <VStack alignment="leading" spacing={1}>
        <Text font={13} fontWeight="semibold" lineLimit={1}>
          {model.currentTemp}° · {model.aqiValue} {model.aqiDesc}
        </Text>
        <Text font={10} fontWeight="semibold" lineLimit={1}>
          {model.events[0] ? model.events[0].title : model.bottomText}
        </Text>
      </VStack>
    </HStack>
  )
}

export function WeatherWidgetView({
  model,
  config,
  preview,
}: {
  model: WidgetModel
  config: WidgetConfig
  /** 仅用于界面预览/展示图：覆盖小组件 family 与尺寸，不传时读取真实 Widget 环境 */
  preview?: { family?: string; size?: { width: number; height: number }; maskLocation?: boolean }
}) {
  const isDark = Device.colorScheme === "dark"
  const family = preview?.family ?? Widget.family
  if (family === "systemSmall") {
    return <SmallWeatherWidget model={model} config={config} isDark={isDark} widgetSize={preview?.size} />
  }
  if (family === "accessoryRectangular" || family === "accessoryCircular" || family === "accessoryInline") {
    return <AccessoryWeatherWidget model={model} config={config} />
  }
  const isLarge =
    family === "systemLarge" ||
    family === "systemExtraLarge" ||
    family === "systemExtraLargePortrait"
  return (
    <MediumOrLargeWeatherWidget
      model={model}
      config={config}
      isLarge={isLarge}
      isDark={isDark}
      widgetSize={preview?.size}
      maskLocation={preview?.maskLocation}
    />
  )
}