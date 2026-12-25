import { Widget } from "scripting"
import { ensureSkyImages, ensureCaiyunImages, ensureCaiyunIcons, ensureAlertIcons, loadConfig } from "./src/config"
import { buildWidgetModel } from "./src/weatherService"
import { WeatherWidgetView } from "./src/WidgetView"

async function run() {
  // 新设备 / 首次运行自动准备天空背景图，无需手动点安装
  ensureSkyImages()
  ensureCaiyunImages()
  ensureCaiyunIcons()
  ensureAlertIcons()

  // 小组件只读兼容：优先读 Keychain，缺失时回退旧 Storage，但不写入不删除
  const config = loadConfig({ migrate: false })
  const model = await buildWidgetModel(config)
  const refreshMinutes = Math.max(5, config.refreshMinutes || 30)

  Widget.present(
    <WeatherWidgetView model={model} config={config} />,
    {
      policy: "after",
      date: new Date(Date.now() + refreshMinutes * 60 * 1000),
    }
  )
}

void run()
