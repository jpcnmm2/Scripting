import {
  Button,
  ColorPicker,
  Form,
  HStack,
  Navigation,
  NavigationLink,
  NavigationStack,
  Picker,
  Script,
  Section,
  Spacer,
  Text,
  TextField,
  Toggle,
  VStack,
  Widget,
  useEffect,
  useState,
  type Color,
} from "scripting"
import {
  BG_IMAGE_PATH,
  DEFAULT_CONFIG,
  cacheDel,
  hasCustomBgImage,
  installSkyImages,
  installCaiyunImages,
  installCaiyunIcons,
  installAlertIcons,
  ensureSkyImages,
  ensureCaiyunImages,
  ensureCaiyunIcons,
  ensureAlertIcons,
  loadConfig,
  removeCustomBgImage,
  saveConfig,
  type WidgetConfig,
} from "./src/config"
import { HolidaySettingsView } from "./src/HolidaySettings"

function SettingsView() {
  const dismiss = Navigation.useDismiss()
  const [config, setConfig] = useState<WidgetConfig>(() => loadConfig())
  const [hasBg, setHasBg] = useState<boolean>(() => hasCustomBgImage())

  // 首次运行自动补齐天空背景图与彩云插画
  useEffect(() => {
    ensureSkyImages()
    ensureCaiyunImages()
    ensureCaiyunIcons()
    ensureAlertIcons()
  }, ["boot"])

  function update<K extends keyof WidgetConfig>(key: K, value: WidgetConfig[K]) {
    setConfig(prev => ({ ...prev, [key]: value }))
  }

  async function handleSaveAndRefresh() {
    saveConfig(config)
    Widget.reloadAll()
    await Dialog.alert({
      title: "已保存",
      message: "配置已保存并触发小组件刷新。",
    })
  }

  async function handlePickBgImage() {
    try {
      const results = await Photos.pick({
        filter: PHPickerFilter.images(),
        limit: 1,
      })
      const first = results?.[0]
      if (!first) return
      const img = await first.uiImage()
      if (!img) {
        await Dialog.alert({ title: "读取失败", message: "无法读取所选图片。" })
        return
      }
      const jpeg = img.toJPEGData(0.85)
      if (!jpeg) {
        await Dialog.alert({ title: "转换失败", message: "图片压缩失败。" })
        return
      }
      FileManager.writeAsDataSync(BG_IMAGE_PATH, jpeg)
      const next = { ...config, useCustomBgImage: true }
      setConfig(next)
      setHasBg(true)
      saveConfig(next)
      Widget.reloadAll()
      await Dialog.alert({ title: "背景已更新", message: "已保存到 App Group 共享目录并刷新小组件。" })
    } catch (e: any) {
      await Dialog.alert({ title: "选择图片失败", message: String(e?.message || e) })
    }
  }

  async function handleClearBgImage() {
    removeCustomBgImage()
    const next = { ...config, useCustomBgImage: false }
    setConfig(next)
    setHasBg(false)
    saveConfig(next)
    Widget.reloadAll()
    await Dialog.alert({ title: "已清理", message: "已移除自定义背景图片。" })
  }

  async function handleRequestPermissions() {
    try {
      const granted = await Script.requestAccess(["location", "calendar", "photos"])
      let calendarInfo = ""
      try {
        const now = new Date()
        const list = await CalendarEvent.getAll(now, new Date(now.getTime() + 7 * 24 * 3600 * 1000))
        calendarInfo = `日历可读：未来 7 天 ${list.length} 条事件`
      } catch (e: any) {
        calendarInfo = `日历读取失败：${String(e?.message || e)}（请到系统设置 > 隐私与安全 > 日历，把 Scripting 改成“完全访问”）`
      }
      await Dialog.alert({
        title: "权限状态",
        message: `已授权：${granted.length > 0 ? granted.join("、") : "无（请在系统设置中检查）"}\n${calendarInfo}`,
      })
    } catch (e: any) {
      await Dialog.alert({ title: "请求权限失败", message: String(e?.message || e) })
    }
  }

  async function handleClearCache() {
    cacheDel("CaiyunCache")
    cacheDel("mylocation")
    cacheDel("areaCache")
    cacheDel("yiyan")
    cacheDel("lunar")
    Widget.reloadAll()
    await Dialog.alert({ title: "缓存已清理", message: "天气、定位、地理逆编码、一言和农历缓存已清除。" })
  }

  async function handlePreviewMedium() {
    saveConfig(config)
    await Widget.preview({ family: "systemMedium" })
  }

  async function handlePreviewSmall() {
    saveConfig(config)
    await Widget.preview({ family: "systemSmall" })
  }

  async function handlePreviewLarge() {
    saveConfig(config)
    await Widget.preview({ family: "systemLarge" })
  }

  return (
    <NavigationStack>
      <Form
        navigationTitle="天气节假日组件"
        toolbar={{
          cancellationAction: <Button title="完成" action={dismiss} />,
          confirmationAction: <Button title="保存" action={handleSaveAndRefresh} />,
        }}
      >
        <Section header={<Text>预览与权限</Text>}>
          <Button title="预览中号小组件（推荐）" action={handlePreviewMedium} />
          <Button title="预览小号小组件" action={handlePreviewSmall} />
          <Button title="预览大号小组件" action={handlePreviewLarge} />
          <Button title="请求定位 / 日历 / 相册权限" action={handleRequestPermissions} />
          <Button title="立即刷新桌面小组件" action={() => { saveConfig(config); Widget.reloadAll() }} />
        </Section>

        <Section header={<Text>API 与定位设置</Text>}>
          <HStack spacing={8}>
            <Text>彩云天气 Key</Text>
            <TextField
              foregroundStyle="gray"
              title=""
              value={config.caiyunApiKey}
              prompt="API Key"
              frame={{ maxWidth: "infinity" }}
              onChanged={v => update("caiyunApiKey", v)}
            />
          </HStack>
          <HStack spacing={8}>
            <Text>百度地图 AK</Text>
            <TextField
              foregroundStyle="gray"
              title=""
              value={config.baiduApiKey}
              prompt="位置服务 AK"
              frame={{ maxWidth: "infinity" }}
              onChanged={v => update("baiduApiKey", v)}
            />
          </HStack>
          <Toggle
            title="显示位置信息"
            value={config.isShowLocation}
            onChanged={v => update("isShowLocation", v)}
          />
          <Toggle
            title="锁定坐标"
            value={config.lockLocation}
            onChanged={v => update("lockLocation", v)}
          />
          <VStack alignment="leading" spacing={6}>
            <Text>锁定经纬度</Text>
            <Text font={11} foregroundStyle="gray">
              格式：经度,纬度（如 116.40,39.90）
            </Text>
            <TextField
              foregroundStyle="gray"
              title=""
              value={config.lockLocationData}
              prompt="116.40,39.90"
              onChanged={v => update("lockLocationData", v)}
            />
          </VStack>
        </Section>

        <Section header={<Text>节假日倒计时</Text>}>
          <NavigationLink
            title="节假日倒计时设置"
            destination={<HolidaySettingsView config={config} update={update} />}
          />
        </Section>

        <Section header={<Text>日程与一言</Text>}>
          <Toggle
            title="仅显示一言（隐藏日程）"
            value={config.showYY}
            onChanged={v => update("showYY", v)}
          />
          <HStack>
            <VStack alignment="leading" spacing={2}>
              <Text>显示日程数量</Text>
              <Text font={11} foregroundStyle="gray">
                0-5，设为 0 自动显示一言
              </Text>
            </VStack>
            <Spacer />
            <TextField
              foregroundStyle="gray"
              title=""
              value={String(config.numberOfEvents)}
              prompt="3"
              frame={{ width: 80 }}
              onChanged={v => {
                const n = Number(v)
                if (!Number.isNaN(n)) update("numberOfEvents", n)
              }}
            />
          </HStack>
          <HStack>
            <VStack alignment="leading" spacing={2}>
              <Text>未来日程天数</Text>
              <Text font={11} foregroundStyle="gray">
                向前搜索的天数，例如 360
              </Text>
            </VStack>
            <Spacer />
            <TextField
              foregroundStyle="gray"
              title=""
              value={String(config.targetDate)}
              prompt="360"
              frame={{ width: 80 }}
              onChanged={v => {
                const n = Number(v)
                if (!Number.isNaN(n)) update("targetDate", n)
              }}
            />
          </HStack>
          <HStack spacing={8}>
            <VStack alignment="leading" spacing={2}>
              <Text>忽略的日历名称</Text>
              <Text font={11} foregroundStyle="gray">
                多个用英文逗号分隔，如：中国节假日,生日
              </Text>
            </VStack>
            <TextField
              foregroundStyle="gray"
              title=""
              value={config.ignoreCal}
              prompt="留空不过滤"
              frame={{ maxWidth: "infinity" }}
              onChanged={v => update("ignoreCal", v)}
            />
          </HStack>
        </Section>

        <Section header={<Text>显示与颜色</Text>}>
          <Picker
            title="左侧区域"
            value={config.leftPanel}
            onChanged={(v: string) => update("leftPanel", v as "events" | "holidays")}
          >
            <Text tag="events">日历行程</Text>
            <Text tag="holidays">节假日倒计时</Text>
          </Picker>
          <Picker
            title="顶部副标题"
            value={config.topSubtitle}
            onChanged={(v: string) => update("topSubtitle", v as "comfort" | "week")}
          >
            <Text tag="comfort">体感温度 · 湿度</Text>
            <Text tag="week">周数 · 周几</Text>
          </Picker>
          <Picker
            title="文字样式"
            value={config.textStyle}
            onChanged={(v: string) => update("textStyle", v as "plain" | "color")}
          >
            <Text tag="plain">简洁（纯文字）</Text>
            <Text tag="color">彩色（图标 + 分色）</Text>
          </Picker>
          <Picker
            title="天气图标"
            value={config.iconStyle}
            onChanged={(v: string) => update("iconStyle", v as "mono" | "color")}
          >
            <Text tag="mono">单色（跟随文字颜色）</Text>
            <Text tag="color">多彩（太阳/雨滴自动上色）</Text>
          </Picker>
          <Picker
            title="背景样式"
            value={config.bgMode}
            onChanged={(v: string) => update("bgMode", v as "photo" | "caiyun" | "sky" | "solid")}
          >
            <Text tag="photo">跟随天气（天空照）</Text>
            <Text tag="caiyun">跟随天气（彩云插画）</Text>
            <Text tag="sky">跟随天气（渐变）</Text>
            <Text tag="solid">纯色</Text>
          </Picker>
          <Picker
            title="背景明暗"
            value={config.bgAppearance}
            onChanged={(v: string) => update("bgAppearance", v as "weather" | "system" | "light" | "dark")}
          >
            <Text tag="weather">跟随天气昼夜</Text>
            <Text tag="system">跟随系统外观</Text>
            <Text tag="light">强制浅色图</Text>
            <Text tag="dark">强制夜间图</Text>
          </Picker>
          <Picker
            title="背景蒙版"
            value={config.bgShadeLevel}
            onChanged={(v: string) => update("bgShadeLevel", v as "light" | "normal" | "deep")}
          >
            <Text tag="light">浅（保留更多画面）</Text>
            <Text tag="normal">标准</Text>
            <Text tag="deep">深（文字最清楚）</Text>
          </Picker>
          <Picker
            title="空气质量标准"
            value={config.aqiStandard}
            onChanged={(v: string) => update("aqiStandard", v as "chn" | "usa")}
          >
            <Text tag="chn">国标 AQI</Text>
            <Text tag="usa">美标 AQI</Text>
          </Picker>
          <ColorPicker
            title="白天背景色（纯色）"
            value={config.dayColor as Color}
            onChanged={v => update("dayColor", String(v))}
          />
          <ColorPicker
            title="夜间背景色（纯色）"
            value={config.nightColor as Color}
            onChanged={v => update("nightColor", String(v))}
          />
          <ColorPicker
            title="全局文字颜色"
            value={config.globalColor as Color}
            onChanged={v => update("globalColor", String(v))}
          />
          <HStack>
            <VStack alignment="leading" spacing={2}>
              <Text>刷新间隔</Text>
              <Text font={11} foregroundStyle="gray">
                单位分钟，建议 15-60
              </Text>
            </VStack>
            <Spacer />
            <TextField
              foregroundStyle="gray"
              title=""
              value={String(config.refreshMinutes)}
              prompt="30"
              frame={{ width: 80 }}
              onChanged={v => {
                const n = Number(v)
                if (!Number.isNaN(n)) update("refreshMinutes", n)
              }}
            />
          </HStack>
        </Section>

        <Section header={<Text>背景图片</Text>}>
          <Button
            title="安装 / 更新天气背景图"
            action={async () => {
              const skyCount = installSkyImages()
              const caiyunCount = installCaiyunImages()
              const iconCount = installCaiyunIcons()
              const alertCount = installAlertIcons()
              Widget.reloadAll()
              const total = skyCount + caiyunCount + iconCount + alertCount
              await Dialog.alert({
                title: total > 0 ? "已安装" : "未找到图片",
                message:
                  total > 0
                    ? `已拷贝 ${skyCount} 张天空照、${caiyunCount} 张彩云插画、${iconCount} 个天气图标、${alertCount} 个预警图标到共享存储。`
                    : "脚本目录下的 assets/sky、assets/caiyun、assets/caiyun_icons 与 assets/alert_icons 中没有图片文件。",
              })
            }}
          />
          <Toggle
            title="启用自定义背景图"
            value={config.useCustomBgImage}
            onChanged={v => update("useCustomBgImage", v)}
          />
          <Button title={hasBg ? "更换背景图片" : "从相册选择背景图片"} action={handlePickBgImage} />
          {hasBg ? (
            <Button title="清除自定义背景图片" role="destructive" action={handleClearBgImage} />
          ) : null}
        </Section>

        <Section header={<Text>维护</Text>}>
          <Button title="清除数据缓存" action={handleClearCache} />
          <Button
            title="恢复默认配置"
            role="destructive"
            action={() => {
              setConfig({ ...DEFAULT_CONFIG })
              saveConfig({ ...DEFAULT_CONFIG })
            }}
          />
        </Section>
      </Form>
    </NavigationStack>
  )
}

async function main() {
  // 小组件右下角刷新按钮：scripting://run/<脚本>?refresh=1
  const params = Script.queryParameters ?? {}
  if (String(params.refresh) === "1") {
    // 手动刷新：清天气缓存后让小组件重跑，取最新数据
    cacheDel("CaiyunCache")
    Widget.reloadAll()
    Script.exit("refreshed")
    return
  }

  await Navigation.present({
    element: <SettingsView />,
  })
  Script.exit()
}

void main()
