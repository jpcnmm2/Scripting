/**
 * SGCC 国家电网 —— 数据类型定义
 * 数据来源：网上国网 App 3.2.3 官方直连接口（SM2/SM3/SM4 + Turing 设备令牌），
 * 返回结构与旧 wsgw 重写接口保持一致，业务层无需改动。
 */

/** 接口原始结构（只声明我们实际用到的字段） */
export interface RawUserInfo {
  consNo_dst?: string
  consName_dst?: string
}

export interface RawDayEleItem {
  day: string
  dayElePq: string
  /** 尖时段电量 */
  thisTPq?: string
  /** 峰时段电量 */
  thisPPq?: string
  /** 平时段电量 */
  thisNPq?: string
  /** 谷时段电量 */
  thisVPq?: string
  /** 深谷时段电量 */
  thisDVPq?: string
  /** 当日金额 */
  thisAmt?: string
}

export interface RawMonthEleItem {
  month: string
  monthEleNum: string
  monthEleCost: string
}

export interface RawEleBill {
  date?: string
  sumMoney?: string | number
  /** 存在该字段代表是后付费账户 */
  accountBalance?: string | number
}

export interface RawAccount {
  userInfo?: RawUserInfo
  arrearsOfFees?: boolean
  eleBill?: RawEleBill
  dayElecQuantity31?: {
    sevenEleList?: RawDayEleItem[]
  }
  monthElecQuantity?: {
    mothEleList?: RawMonthEleItem[]
    dataInfo?: {
      totalEleNum?: string | number
      totalEleCost?: string | number
    }
  }
  stepElecQuantity?: Array<{
    electricParticulars?: {
      totalYearPq?: string | number
      /** 第一档上限（度） */
      step1Cap?: number
      /** 第二档上限（度，= step1Cap + secondRefPq） */
      step2Cap?: number
      /** 当前档位 1/2/3 */
      levelStdCode?: number
    }
  }>
  /** 本月实时累计电量（日用电接口 totalPq） */
  monthTotal?: string | number
}

/** 归一化后的按日用电 */
export interface DayEle {
  /** 形如 20260821 */
  label: string
  elePq: number
  /** 尖时段电量（度），无数据为 0 */
  t?: number
  /** 峰时段电量（度） */
  p?: number
  /** 平时段电量（度） */
  n?: number
  /** 谷时段电量（度） */
  v?: number
  /** 深谷时段电量（度） */
  dv?: number
  /** 当日电费（元），无数据为 0 */
  amt?: number
}

/** 归一化后的按月用电 */
export interface MonthEle {
  /** 形如 202608 */
  label: string
  elePq: number
  cost: number
}

/** 供小组件直接消费的视图模型 */
export interface BillViewModel {
  /** 户名 */
  consName: string
  /** 户号 */
  consNo: string
  /** 是否欠费 */
  isOverdue: boolean
  /** 是否后付费账户 */
  isPostPaid: boolean
  /** 账户余额 / 待缴金额 */
  remainFee: number
  /** 上期（最近一个完整月）电费 */
  monthFee: number
  /** 上期电量 */
  monthUsage: number
  /** 年度累计电费 */
  yearFee: number
  /** 年度累计电量 */
  yearUsage: number
  /** 本月累计电量 */
  currentMonthEle: number
  /** 最近一天用电量 */
  dayFee: number
  /** 近 31 日用电明细（时间升序） */
  dayElePq: DayEle[]
  /** 近 12 月用电明细（时间升序） */
  monthElePq: MonthEle[]
  /** 数据更新时间，形如 2026-08-22 17:30:00 */
  update: string
  /** 数据是否来自缓存 */
  fromCache: boolean
  /** 缓存写入距今的分钟数，无缓存为 -1 */
  cacheAgeMinutes: number
  /** 阶梯用电状态 */
  step: StepInfo
  /** 本月电费（峰谷分时 + 阶梯累进） */
  forecast: MonthForecast
}

/** 本月电费 */
export interface MonthForecast {
  /** 可预测（有峰谷数据且当月已过天数足够） */
  valid: boolean
  /** 是否有真实峰谷分时数据（false 时界面应隐藏峰谷比例） */
  hasTou: boolean
  /** 本月已用电量（度） */
  usedPq: number
  /** 本月已过天数 */
  daysPassed: number
  /** 本月总天数 */
  daysTotal: number
  /** 峰时段已用量（度） */
  peakPq: number
  /** 谷时段已用量（度） */
  valleyPq: number
  /** 平时段已用量（度） */
  normalPq: number
  /** 尖时段已用量（度） */
  sharpPq: number
  /** 峰电量占比（0-1） */
  peakRatio: number
  /** 谷电量占比（0-1） */
  valleyRatio: number
  /** 本月已产生电费（元，按峰谷分时 + 阶梯累进计算） */
  usedFee: number
  /** 本月累计电费（= usedFee，不做剩余天数外推） */
  forecastFee: number
  /** 本月已用电量（= usedPq，保留字段兼容） */
  forecastPq: number
  /** 与上月同期相比的电费差额（正=增加，负=减少；无上月数据时为 0） */
  feeDiff: number
  /** 上月同期电费（按电量线性比例推算；无上月数据时为 0） */
  lastMonthSamePeriodFee: number
  /** 与上月同期相比的电量差额（度，正=增多，负=减少；无上月数据时为 0） */
  pqDiff: number
  /** 上月同期电量（按比例推算；无上月数据时为 0） */
  lastMonthSamePeriodPq: number
  /** 预测所用当前阶梯档位 1/2/3 */
  level: 1 | 2 | 3
  /** 年累计电量（阶梯口径） */
  yearAccuPq: number
  /** 第一档上限（度） */
  step1Cap: number
  /** 第二档上限（度） */
  step2Cap: number
  /** 距下一档还差多少度，已在第三档时为 0 */
  remainToNext: number
}

/** 阶梯用电状态 */
export interface StepInfo {
  /** 当前档位 1/2/3 */
  level: 1 | 2 | 3
  /** 累计用电量（按计算口径） */
  usage: number
  /** 已用电量百分比（全量模式=占 maxScale，阶梯模式=当前阶梯内进度） */
  percent: number
  /** 距下一档还剩多少度，已在第三档时为 0；超出第三档时为负数 */
  remain: number
  /** 本档位上限，第三档为 step3 */
  threshold: number
  /** 实际使用的第二档阈值（度）；横条刻度与文字共用，避免设置覆盖后不一致 */
  step2: number
  /** 实际使用的第三档阈值（度） */
  step3: number
  /** 是否超出第三档 */
  isOverLimit: boolean
  /** 超出第三档的度数（不超出时为 0） */
  exceed: number
  /** 超出百分比（超出度数占 step3 的比例，不超出时为 0） */
  exceedPercent: number
  /** 进度条缩放上限：不超出时=step3，超出时=usage（动态扩展） */
  maxScale: number
}

/** 右侧面板可选择的指标项 */
export type MetricKey =
  | 'monthFee'
  | 'monthUsage'
  | 'yearFee'
  | 'yearUsage'
  | 'currentMonthEle'
  | 'dayFee'
  | 'remainFee'
  | 'dayChart'
  | 'monthForecast'
  | 'none'

/** 每行显示模式：组合一/二/三 或 阶梯电量 */
export type RowDisplayMode = 'group1' | 'group2' | 'group3' | 'step'

/** 组件可配置项 */
export interface SGCCSettings {
  /** 网上国网 App 登录手机号（官方直连接口） */
  phone: string
  /** 网上国网 App 登录密码（官方直连接口） */
  password: string
  /** 国网新设备验证的 6 位短信验证码 */
  smsCode: string
  /** 账户下标，多户时选择第几户 */
  accountIndex: number
  /** 数据刷新间隔（分钟），可选 240/360/480/720/1440，默认 480（8 小时） */
  interval: number
  /** 近日用电柱状图显示的天数 */
  dayAmount: number
  /** 柱状图颜色 */
  chartColor: string
  /** 主题强调色 */
  accentColor: string
  /** 是否显示户名（关闭则显示"国家电网"） */
  showConsName: boolean
  /** 后付费用户左栏显示余额（关闭则显示上期电费） */
  showBalanceForPostPaid: boolean
  /** 柱状图标注用电度数（仅 7 天以下生效，启用后柱子间距翻倍） */
  showChartValues: boolean
  /** 近日用电柱状图底部显示日期区间（MM.DD~MM.DD），默认关闭 */
  showChartDateRange: boolean
  /** 国网 logo 边长（像素），默认 48 */
  logoSize: number
  /** 近日用电保留小数位数（0-2） */
  dayFeeDecimals: number

  /** 阶梯百分比计算方式：全量 = 占第三档比例，阶梯 = 当前阶梯内进度 */
  stepPercentMode: '全量' | '阶梯'
  /** 阶梯进度条样式：三色 = 三段渐变色，纯色 = 原始单色 */
  stepBarStyle: '三色' | '纯色'
  /** 电价方案：普通阶梯（单电价）或峰谷阶梯（分时电价） */
  pricePlan: '普通阶梯' | '峰谷阶梯'

  /* ── 自定义电价（元/度）。为 0 时用浙江默认值 ── */
  /** 峰谷方案：第一档峰价 */
  price1Peak: number
  /** 峰谷方案：第一档谷价 */
  price1Valley: number
  /** 峰谷方案：第二档峰价 */
  price2Peak: number
  /** 峰谷方案：第二档谷价 */
  price2Valley: number
  /** 峰谷方案：第三档峰价 */
  price3Peak: number
  /** 峰谷方案：第三档谷价 */
  price3Valley: number
  /** 普通阶梯方案：第一档电价 */
  price1Flat: number
  /** 普通阶梯方案：第二档电价 */
  price2Flat: number
  /** 普通阶梯方案：第三档电价 */
  price3Flat: number

  /** 中号组件第一栏显示模式 */
  row1Display: RowDisplayMode
  /** 中号组件第二栏显示模式 */
  row2Display: RowDisplayMode
  /** 中号组件第三栏显示模式 */
  row3Display: RowDisplayMode
  /** 组合一左侧内容 */
  group1Left: MetricKey
  /** 组合一右侧内容 */
  group1Right: MetricKey
  /** 组合二左侧内容 */
  group2Left: MetricKey
  /** 组合二右侧内容 */
  group2Right: MetricKey
  /** 组合三左侧内容 */
  group3Left: MetricKey
  /** 组合三右侧内容 */
  group3Right: MetricKey
  /** 阶梯计量口径：按月 / 双月 / 按年累计 */
  stepMode: '月' | '双月' | '年'
  /** 阶梯第二档阈值（度）。0 表示按月份自动 */
  step2: number
  /** 阶梯第三档阈值（度）。0 表示按月份自动 */
  step3: number
  /** 自定义户名，按账户下标存放（index -> 户名）。桌面小组件参数可复用它们区分多户 */
  accNames: string[]
}

export const DEFAULT_SETTINGS: SGCCSettings = {
  phone: '',
  password: '',
  smsCode: '',
  accountIndex: 0,
  interval: 480,
  dayAmount: 7,
  chartColor: '#0db38e',
  accentColor: '#3A9690',
  showConsName: true,
  showBalanceForPostPaid: false,
  showChartValues: false,
  showChartDateRange: false,
  logoSize: 48,
  dayFeeDecimals: 2,
  stepPercentMode: '全量',
  stepBarStyle: '三色',
  pricePlan: '峰谷阶梯',
  price1Peak: 0,
  price1Valley: 0,
  price2Peak: 0,
  price2Valley: 0,
  price3Peak: 0,
  price3Valley: 0,
  price1Flat: 0,
  price2Flat: 0,
  price3Flat: 0,
  row1Display: 'group1',
  row2Display: 'step',
  row3Display: 'group3',
  group1Left: 'yearFee',
  group1Right: 'monthUsage',
  group2Left: 'yearUsage',
  group2Right: 'currentMonthEle',
  group3Left: 'dayChart',
  group3Right: 'dayFee',
  stepMode: '年',
  step2: 0,
  step3: 0,
  accNames: [],
}
