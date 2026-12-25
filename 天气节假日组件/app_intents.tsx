import { AppIntentManager, AppIntentProtocol, Widget } from "scripting"
import { cacheDel } from "./src/config"

/**
 * 小组件里的「刷新」按钮（交互式小组件）。
 * 点击后由系统在后台调用，不打开 App 界面；清掉彩云缓存再让小组件重新构建。
 * 注意：不要在这里调 ensureSkyImages() —— 后台 intent 没有文件系统权限。
 */
export const RefreshWeatherIntent = AppIntentManager.register<undefined>({
  name: "RefreshWeather",
  protocol: AppIntentProtocol.AppIntent,
  perform: async () => {
    cacheDel("CaiyunCache")
    cacheDel("areaCache")
    Widget.reloadAll()
  },
})
