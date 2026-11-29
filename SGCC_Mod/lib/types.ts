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
    }
  }>
}

/** 归一化后的按日用电 */
export interface DayEle {
  /** 形如 20260821 */
  label: string
  elePq: number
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
  /** 阶梯计量口径：按月 / 按年累计 */
  stepMode: '月' | '年'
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
