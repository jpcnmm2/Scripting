/**
 * 电量 / 电费计算逻辑。
 * 移植自原 Scriptable 脚本 (@脑瓜 v2.3.3) 的同名方法，行为保持一致。
 */
import type { DayEle, MonthEle, RawAccount, BillViewModel, StepInfo, SGCCSettings } from './types'

function num(v: unknown, fallback = 0): number {
  const n = parseFloat(String(v ?? ''))
  return Number.isFinite(n) ? n : fallback
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/** 归一化按日用电，过滤掉占位的 '-' */
export function normalizeDayEle(account: RawAccount): DayEle[] {
  const list = account.dayElecQuantity31?.sevenEleList
  if (!Array.isArray(list)) return []
  return list
    .filter(item => item.dayElePq !== '-')
    .map(item => ({
      label: String(item.day ?? ''),
      elePq: num(item.dayElePq),
      t: num(item.thisTPq),
      p: num(item.thisPPq),
      n: num(item.thisNPq),
      v: num(item.thisVPq),
      dv: num(item.thisDVPq),
      amt: num(item.thisAmt),
    }))
}

/** 归一化按月用电 */
export function normalizeMonthEle(account: RawAccount): MonthEle[] {
  const list = account.monthElecQuantity?.mothEleList
  if (!Array.isArray(list)) return []
  return list.map(item => ({
    label: String(item.month ?? ''),
    elePq: num(item.monthEleNum),
    cost: num(item.monthEleCost),
  }))
}

/**
 * 本月累计电量。
 * 只统计本月日数据；月初本月还没有日数据时返回 0。
 * 注意：不能回退到上月用电量——那会把上月数据当成本月数据（月初同比失真）。
 */
export function sumCurrentMonth(dayEle: DayEle[], monthEle: MonthEle[]): number {
  const sumForMonth = (year: number, month: number): number => {
    const prefix = `${year}${String(month).padStart(2, '0')}`
    return dayEle
      .filter(item => item.label.startsWith(prefix))
      .reduce((sum, item) => sum + item.elePq, 0)
  }

  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth() + 1

  return round2(sumForMonth(year, month))
}

/**
 * 阶梯阀值。默认浙江口径：按年累计 2760/4800 度（不满 1 千伏「一户一表」居民）。
 * 可在设置里用 step2/step3 覆盖。
 * 双月 = 月阈值 ×2（460/800）。
 */
export function stepThresholds(mode: SGCCSettings['stepMode'] = '年'): { step2: number; step3: number } {
  if (mode === '月') return { step2: 230, step3: 400 }
  if (mode === '双月') return { step2: 460, step3: 800 }
  return { step2: 2760, step3: 4800 }
}

/**
 * 根据桌面小组件的「参数」解析出账户下标（多户区分用）。
 * - 参数为空：用设置里的当前账户。
 * - 参数匹配某自定义户名（忽略大小写）：显示那一户。
 * - 参数是数字 1/2/3：显示对应账户。
 * - 其余情况：回退到当前账户。
 */
export function resolveAccountIndex(param: string, settings: SGCCSettings): number {
  const p = (param ?? '').trim().toLowerCase()
  if (!p) return settings.accountIndex
  const hit = settings.accNames.findIndex(n => n && n.trim().toLowerCase() === p)
  if (hit >= 0) return hit
  const n = parseInt(p, 10)
  if (Number.isFinite(n) && n >= 1) return n - 1
  return settings.accountIndex
}

/**
 * 双月阶梯累计（按双月组合：奇月=周期第 1 月，偶月=周期第 2 月）。
 * - 偶月：上月（奇月）电量 + 本月电量
 * - 奇月：只算本月（新周期开始）；若上月缺失，回退用两月前电量 + 本月兜底
 */
function bimonthUsage(monthEle: MonthEle[], now: { y: number; m: number }, currentMonthEle: number): number {
  const labelOf = (y: number, m: number) => `${y}${String(m).padStart(2, '0')}`
  const prevY = now.m === 1 ? now.y - 1 : now.y
  const prevM = now.m === 1 ? 12 : now.m - 1
  const prev = monthEle.find(x => x.label === labelOf(prevY, prevM))

  if (now.m % 2 === 0) {
    // 周期第 2 月：上月 + 本月
    return (prev ? prev.elePq : 0) + currentMonthEle
  }

  // 周期第 1 月：有上月数据说明周期刚开始，只看本月；
  // 否则尝试用两月前（上一周期第 2 月）兜底，避免月初丢数据
  if (prev) return currentMonthEle
  const ppY = prevM === 1 ? prevY - 1 : prevY
  const ppM = prevM === 1 ? 12 : prevM - 1
  const pp = monthEle.find(x => x.label === labelOf(ppY, ppM))
  return (pp ? pp.elePq : 0) + currentMonthEle
}

/**
 * 阶梯用电状态。
 * - 月口径：只看本月累计
 * - 双月口径：当前双月组合累计（奇月=本月，偶月=上月+本月）
 * - 年口径：接口年度累计 totalYearPq / totalEleNum（不含当月）+ 本月累计 currentMonthEle，与原脚本一致
 */
export function buildStepInfo(
  account: RawAccount,
  currentMonthEle: number,
  totalEleNum: number,
  mode: SGCCSettings['stepMode'] = '年',
  override?: { step2?: number; step3?: number },
  percentMode?: '全量' | '阶梯',
  extraBase = 0,
): StepInfo {
  // 设置里填了阈值就用设置的，否则自动（月 230/400，双月 460/800，年 2760/4800）
  const auto = stepThresholds(mode)
  const step2 = override?.step2 && override.step2 > 0 ? override.step2 : auto.step2
  const step3 = override?.step3 && override.step3 > 0 ? override.step3 : auto.step3

  let usage: number
  if (mode === '月') {
    usage = currentMonthEle
  } else if (mode === '双月') {
    const now = new Date()
    usage = bimonthUsage(normalizeMonthEle(account), { y: now.getFullYear(), m: now.getMonth() + 1 }, currentMonthEle)
  } else {
    // 年口径：totalYearPq / totalEleNum 不含当月，需叠加 currentMonthEle
    // extraBase：月初「上月账单已出但列表未入账」时补入的上月电量（如 11 月 267.22）
    usage = num(
      account.stepElecQuantity?.[0]?.electricParticulars?.totalYearPq,
      totalEleNum,
    ) + currentMonthEle + extraBase
  }
  usage = round2(usage)

  // 是否超出第三档
  const isOverLimit = usage > step3
  const exceed = isOverLimit ? round2(usage - step3) : 0
  const exceedPercent = isOverLimit ? round2((usage / step3) * 100) : 0
  // 进度条缩放上限：不超出时=step3，超出时=usage（动态扩展）
  const maxScale = isOverLimit ? usage : step3

  // 百分比计算方式
  // 全量：占 maxScale 的比例
  // 阶梯：当前阶梯内的进度
  let percent: number
  if (percentMode === '阶梯') {
    if (usage < step2) {
      percent = round2(Math.min(usage / step2, 1) * 100)
    } else if (usage < step3) {
      const span = step3 - step2
      percent = span > 0 ? round2(Math.min((usage - step2) / span, 1) * 100) : 100
    } else {
      percent = 100
    }
  } else {
    percent = round2(Math.min(usage / maxScale, 1) * 100)
  }

  if (usage < step2) {
    return {
      level: 1,
      usage,
      percent,
      remain: round2(step2 - usage),
      threshold: step2,
      step2,
      step3,
      isOverLimit,
      exceed,
      exceedPercent,
      maxScale,
    }
  }

  if (usage > step3) {
    // 第三档已超过 step3，动态扩展进度条上限为 usage
    return {
      level: 3,
      usage,
      percent,
      remain: -exceed,
      threshold: step3,
      step2,
      step3,
      isOverLimit,
      exceed,
      exceedPercent,
      maxScale,
    }
  }

  return {
    level: 2,
    usage,
    percent,
    remain: round2(step3 - usage),
    threshold: step3,
    step2,
    step3,
    isOverLimit,
    exceed,
    exceedPercent,
    maxScale,
  }
}

/** 把原始账户数据转换为小组件视图模型 */
export function buildViewModel(
  account: RawAccount,
  meta: {
    update: string
    fromCache: boolean
    cacheAgeMinutes: number
    stepMode?: SGCCSettings['stepMode']
    step2?: number
    step3?: number
    stepPercentMode?: '全量' | '阶梯'
    pricePlan?: '普通阶梯' | '峰谷阶梯'
    /** 自定义电价（不传则用浙江默认值） */
    prices?: Parameters<typeof resolvePriceTable>[0]
  },
): BillViewModel {
  const dayElePq = normalizeDayEle(account)
  const monthElePq = normalizeMonthEle(account)
  const currentMonthEle = sumCurrentMonth(dayElePq, monthElePq)

  const bill = account.eleBill
  const isOverdue = account.arrearsOfFees === true
  const isPostPaid = bill != null && Object.prototype.hasOwnProperty.call(bill, 'accountBalance')

  const sumMoney = round2(num(bill?.sumMoney))
  const accountBalance = round2(num(bill?.accountBalance))
  const remainFee = isPostPaid ? accountBalance : sumMoney

  // 上期 = 最近一个已结算月份（对齐原脚本逻辑：按月份排序、排除当月、取最近的有效月份）
  // 不能直接取列表最后一个：接口 mothEleList 顺序不可靠，且可能包含当月未结算条目
  const now = new Date()
  const nowYm = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
  const sortedMonths = [...monthElePq].sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0))
  const validPastMonths = sortedMonths.filter(m => m.label < nowYm && (m.elePq > 0 || m.cost > 0))
  const lastMonth = validPastMonths.length > 0
    ? validPastMonths[validPastMonths.length - 1]
    : (sortedMonths.length > 0 ? sortedMonths[sortedMonths.length - 1] : undefined)

  // 上期电量：优先用「上月日用电汇总」（接口 sevenEleList 每天一条，数据更实时）。
  // 月初时上月日数据可能不完整（比如只到 28 号），此时回退月度账单列表
  let py = now.getFullYear(), pm = now.getMonth()
  if (pm === 0) { py -= 1; pm = 12 }
  const prevYm = `${py}${String(pm).padStart(2, '0')}`
  const prevDays = dayElePq.filter(d => d.label.startsWith(prevYm))
  const prevValidDays = prevDays.filter(d => d.elePq > 0)
  const daysInPrevMonth = new Date(py, pm, 0).getDate()
  // 有效天数达到上月天数 90% 以上视为完整（容忍接口缺最后 1-2 天）
  const prevComplete = prevValidDays.length >= Math.ceil(daysInPrevMonth * 0.9)
  const monthUsage = prevComplete
    ? round2(prevValidDays.reduce((s, d) => s + d.elePq, 0))
    : (lastMonth ? lastMonth.elePq : 0)

  // 上期电费来源：
  // 1. 后付费账户 eleBill.sumMoney > 0：国网 App 月初直接给出上月账单金额（如 139.25），
  //    此时 mothEleList 通常还没包含上月条目（只有 10 月及更早），必须用 sumMoney
  // 2. 预付账户 sumMoney 是余额（非账单），回退月度列表最新一条已结算月份
  const billSumMoney = round2(num(bill?.sumMoney))
  const monthFee = isPostPaid && billSumMoney > 0
    ? billSumMoney
    : (lastMonth ? round2(lastMonth.cost) : 0)

  const totalEleNum = num(account.monthElecQuantity?.dataInfo?.totalEleNum)
  const totalEleCost = num(account.monthElecQuantity?.dataInfo?.totalEleCost)

  // 年度累计：接口 totalEleNum/totalEleCost 覆盖月度列表已结算月份。
  // 月初「上月账单已出但列表未入账」时（如 11 月账单 139.25 未出现在列表），
  // 补加上月账单金额/电量，避免年度累计停留在上上月（10 月）。
  // 仅在以下条件满足时才补：
  // - 上月属今年（跨年 1 月时 py 为去年，不补）
  // - 月度列表最新条确实不是上月（lastMonth.label !== prevYm）
  // - 后付费且 sumMoney > 0（可靠账单金额）或上月日数据完整（可靠电量）
  const prevIsMissing = py === now.getFullYear() && lastMonth?.label !== prevYm
  const prevBillFee = isPostPaid && billSumMoney > 0 ? billSumMoney : 0
  const yearFee = round2(totalEleCost + (prevIsMissing ? prevBillFee : 0))
  // 年度电量 = 接口年度累计（不含当月）+ 本月累计；上月日数据完整且缺口存在时补上月电量
  const yearUsage = round2(totalEleNum + currentMonthEle + (prevIsMissing && prevComplete ? monthUsage : 0))

  // 最近一天用电：接口 sevenEleList 按日期降序（最新在前），取第一个元素即最新的一天，与原脚本 reverse()[last] 逻辑一致
  const dayFee = dayElePq.length > 0 ? dayElePq[0].elePq : 0

  return {
    consName: account.userInfo?.consName_dst ?? '国家电网',
    consNo: account.userInfo?.consNo_dst ?? '',
    isOverdue,
    isPostPaid,
    remainFee: isOverdue ? -Math.abs(sumMoney) : remainFee,
    monthFee,
    monthUsage,
    yearFee,
    yearUsage,
    currentMonthEle,
    dayFee,
    dayElePq,
    monthElePq,
    update: meta.update,
    fromCache: meta.fromCache,
    cacheAgeMinutes: meta.cacheAgeMinutes,
    step: buildStepInfo(account, currentMonthEle, totalEleNum, meta.stepMode ?? '年', {
      step2: meta.step2,
      step3: meta.step3,
    }, meta.stepPercentMode, prevIsMissing && prevComplete ? monthUsage : 0),
    forecast: buildMonthForecast(
      dayElePq,
      account,
      currentMonthEle,
      meta.pricePlan ?? '峰谷阶梯',
      resolvePriceTable(meta.prices),
    ),
  }
}

/**
 * 本月电费（浙江居民「一户一表」峰谷分时 + 阶梯累进）。
 *
 * 算法：
 * 1. 汇总本月每日的尖/峰/平/谷电量（接口 thisTPq/thisPPq/thisNPq/thisVPq）。
 * 2. 年累计（levelAccuPq）确定当前档位：≤2760 第一档、2761~4800 第二档、≥4801 第三档。
 * 3. 已产生电费：把每段电量按所在档位的峰/谷单价计价（跨档时按额度切分）。
 * 4. 全月预测：日均用量 × 全月天数，再按同一规则计价。
 */
const ZJ_PRICE = {
  1: { peak: 0.568, valley: 0.288 },
  2: { peak: 0.618, valley: 0.338 },
  3: { peak: 0.868, valley: 0.588 },
} as const
/** 浙江居民普通阶梯电价（未开通峰谷时，单一电价） */
const ZJ_PRICE_FLAT = { 1: 0.538, 2: 0.588, 3: 0.838 } as const

/** 实际使用的电价表（自定义值优先，0 则用浙江默认） */
interface PriceTable {
  peak: { 1: number; 2: number; 3: number }
  valley: { 1: number; 2: number; 3: number }
  flat: { 1: number; 2: number; 3: number }
}

/** 从设置构造实际电价表 */
export function resolvePriceTable(s?: {
  price1Peak?: number; price1Valley?: number
  price2Peak?: number; price2Valley?: number
  price3Peak?: number; price3Valley?: number
  price1Flat?: number; price2Flat?: number; price3Flat?: number
}): PriceTable {
  const pick = (v: number | undefined, def: number) => {
    const n = Number(v)
    return Number.isFinite(n) && n > 0 ? n : def
  }
  return {
    peak: {
      1: pick(s?.price1Peak, ZJ_PRICE[1].peak),
      2: pick(s?.price2Peak, ZJ_PRICE[2].peak),
      3: pick(s?.price3Peak, ZJ_PRICE[3].peak),
    },
    valley: {
      1: pick(s?.price1Valley, ZJ_PRICE[1].valley),
      2: pick(s?.price2Valley, ZJ_PRICE[2].valley),
      3: pick(s?.price3Valley, ZJ_PRICE[3].valley),
    },
    flat: {
      1: pick(s?.price1Flat, ZJ_PRICE_FLAT[1]),
      2: pick(s?.price2Flat, ZJ_PRICE_FLAT[2]),
      3: pick(s?.price3Flat, ZJ_PRICE_FLAT[3]),
    },
  }
}
const ZJ_STEP1_CAP = 2760
const ZJ_STEP2_CAP = 4800
/** 典型峰电占比（无峰谷数据时兜底；浙江居民实测约 66~70%） */
const DEFAULT_PEAK_RATIO = 0.68

/**
 * 按阶梯分段计价（峰谷分时 × 阶梯）。
 *
 * 阶梯额度是「总电量」口径：峰、谷电量同时消耗额度。
 * 所以先把它们累加看作一条总用量曲线，逐档填满，每档内再按峰谷比例拆出峰价/谷价。
 * 这样峰谷电价也随阶梯变动：
 *   第一档 ≤2760：峰 0.568 / 谷 0.288
 *   第二档 2761~4800：峰 0.618 / 谷 0.338
 *   第三档 ≥4801：峰 0.868 / 谷 0.588
 */
function priceByTier(
  peakPq: number,
  valleyPq: number,
  yearStart: number,
  pricePlan: '普通阶梯' | '峰谷阶梯' = '峰谷阶梯',
  table: PriceTable = resolvePriceTable(),
): { fee: number; endAccu: number } {
  const total = peakPq + valleyPq
  if (total <= 0) return { fee: 0, endAccu: yearStart }

  const isFlat = pricePlan === '普通阶梯'
  // 峰占总量的比例（同一时段的峰谷比在跨档时保持不变）
  const peakShare = isFlat ? 0 : peakPq / total

  const tiers: Array<{ cap: number; level: 1 | 2 | 3 }> = [
    { cap: ZJ_STEP1_CAP, level: 1 },
    { cap: ZJ_STEP2_CAP, level: 2 },
    { cap: Number.POSITIVE_INFINITY, level: 3 },
  ]

  let fee = 0
  let accu = yearStart
  let left = total

  for (const t of tiers) {
    if (left <= 0) break
    const room = t.cap - accu
    if (room <= 0) continue
    // 本档能装下的总电量
    const take = Math.min(room, left)
    const takePeak = take * peakShare
    const takeValley = take - takePeak
    if (isFlat) {
      fee += take * table.flat[t.level]
    } else {
      fee += takePeak * table.peak[t.level] + takeValley * table.valley[t.level]
    }
    left -= take
    accu += take
  }

  // 若 yearStart 已超三档上限，剩余按三档价算
  if (left > 0) {
    if (isFlat) {
      fee += left * table.flat[3]
    } else {
      fee += left * peakShare * table.peak[3] + left * (1 - peakShare) * table.valley[3]
    }
    accu += left
  }

  return { fee: round2(fee), endAccu: accu }
}

/** 构建本月电费 */
export function buildMonthForecast(
  dayElePq: DayEle[],
  account: RawAccount,
  currentMonthEle: number,
  pricePlan: '普通阶梯' | '峰谷阶梯' = '峰谷阶梯',
  table: PriceTable = resolvePriceTable(),
): import('./types').MonthForecast {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth() + 1
  const prefix = `${y}${String(m).padStart(2, '0')}`
  const daysTotal = new Date(y, m, 0).getDate()
  const daysPassed = now.getDate()

  // 本月每日峰谷汇总
  const monthDays = dayElePq.filter(d => d.label.startsWith(prefix))
  let peakPq = 0, valleyPq = 0, normalPq = 0, sharpPq = 0
  let daySum = 0
  // 有效天数 = 本月实际有用电记录的天数（接口每日一条，'-' 已被 normalizeDayEle 过滤）
  // 不用「最后日期号」：若早期数据缺失，会把分母算大、日均算小
  let validDayCount = 0
  // 最后一个有数据的日子（日期号），用于算「还差几天没计入」
  let lastDataDay = 0
  for (const d of monthDays) {
    peakPq += d.p ?? 0
    valleyPq += d.v ?? 0
    normalPq += d.n ?? 0
    sharpPq += d.t ?? 0
    daySum += d.elePq
    if (d.elePq > 0) {
      validDayCount++
      const dd = parseInt(d.label.slice(6, 8), 10)
      if (Number.isFinite(dd) && dd > lastDataDay) lastDataDay = dd
    }
  }

  // 本月已用电量：只认本月日数据。
  // 月初本月还没有日数据时，monthTotal / currentMonthEle 可能仍是上月残留值，
  // 若拿它当本月数据会让同比严重失真 —— 因此本月无日数据时直接判为无效。
  const monthTotal = num(account.monthTotal)
  const hasMonthData = validDayCount > 0 && daySum > 0
  const usedPq = hasMonthData
    ? daySum
    : validDayCount > 0
      ? 0
      : 0

  // 本月无日数据：返回无效结果，避免月初误用上月数据作对比
  if (!hasMonthData) {
    return {
      valid: false,
      hasTou: false,
      usedPq: 0,
      daysPassed: 0,
      daysTotal,
      peakPq: 0,
      valleyPq: 0,
      normalPq: 0,
      sharpPq: 0,
      peakRatio: 0,
      valleyRatio: 0,
      usedFee: 0,
      forecastFee: 0,
      forecastPq: 0,
      feeDiff: 0,
      lastMonthSamePeriodFee: 0,
      pqDiff: 0,
      lastMonthSamePeriodPq: 0,
      level: 1,
      yearAccuPq: 0,
      step1Cap: ZJ_STEP1_CAP,
      step2Cap: ZJ_STEP2_CAP,
      remainToNext: 0,
    }
  }

  // 日均分母：本月实际有数据的天数（滞后/缺失天数不计入）
  const effectiveDays = validDayCount > 0 ? Math.min(validDayCount, daysPassed) : daysPassed
  const avgBase = usedPq
  const avgDays = effectiveDays

  const hasTou = peakPq + valleyPq + normalPq + sharpPq > 0

  // 阶梯档位：优先用接口返回值，回退到默认档位
  const stepInfo = account.stepElecQuantity?.[0]?.electricParticulars
  const step1Cap = num(stepInfo?.step1Cap, ZJ_STEP1_CAP) || ZJ_STEP1_CAP
  const step2Cap = num(stepInfo?.step2Cap, ZJ_STEP2_CAP) || ZJ_STEP2_CAP
  const yearAccu = num(stepInfo?.totalYearPq, 0)
  const level: 1 | 2 | 3 = yearAccu <= step1Cap ? 1 : yearAccu <= step2Cap ? 2 : 3

  // 峰谷占比：分母用峰谷合计（不是总用量），避免无峰谷数据时算成 0
  // 无峰谷数据（老缓存或未开通）时回退到典型比例 70/30
  const touSum = peakPq + valleyPq + normalPq + sharpPq
  const peakRatio = touSum > 0 ? (peakPq + normalPq + sharpPq) / touSum : DEFAULT_PEAK_RATIO
  const valleyRatio = touSum > 0 ? valleyPq / touSum : 1 - DEFAULT_PEAK_RATIO

  // 已产生电费：峰（尖/峰/平，价格均不低于峰）+ 谷 分开计价
  const usedPeak = touSum > 0 ? usedPq * ((peakPq + normalPq + sharpPq) / touSum) : usedPq * DEFAULT_PEAK_RATIO
  const usedNonPeak = Math.max(0, usedPq - usedPeak)

  // 已产生电费（从年累计起点算，按所选电价方案逐档计价）
  const baseAccu = Math.max(0, yearAccu - usedPq)
  const usedResult = priceByTier(usedPeak, usedNonPeak, baseAccu, pricePlan, table)

  // 本月累计电费：只算已发生的部分，不做剩余天数外推
  const forecastFee = usedResult.fee
  const forecastPq = round2(usedPq)

  // 与上月同期对比：接口只有整月汇总，没有上月逐日数据，按电量线性比例推算
  //   上月同期电量 = 上月全月电量 × (本月已统计天数 / 本月总天数)
  //   上月同期电费 = 上月全月电费 × 同一比例
  const monthList = account.monthElecQuantity?.mothEleList ?? []
  const nowYm = `${y}${String(m).padStart(2, '0')}`
  const pastMonths = monthList.filter(x => {
    const lb = String(x.month ?? '')
    return lb.length === 6 && lb < nowYm && num(x.monthEleNum) > 0
  })
  // 月度列表顺序不可靠，按 label 排序后取最近一个月
  pastMonths.sort((a, b) => (String(a.month) < String(b.month) ? -1 : 1))
  const lastMonth = pastMonths.length > 0 ? pastMonths[pastMonths.length - 1] : undefined

  let lastMonthSamePeriodFee = 0
  let feeDiff = 0
  let lastMonthSamePeriodPq = 0
  let pqDiff = 0
  if (lastMonth) {
    // 上月总天数（从上月的 YYYYMM 算，注意跨年处理）
    const lmLabel = String(lastMonth.month ?? '')
    const lmYear = parseInt(lmLabel.slice(0, 4), 10)
    const lmMonth = parseInt(lmLabel.slice(4, 6), 10)
    const lastMonthDays = Number.isFinite(lmYear) && Number.isFinite(lmMonth) && lmMonth >= 1 && lmMonth <= 12
      ? new Date(lmYear, lmMonth, 0).getDate()
      : daysTotal
    // 上月同期 = 上月全月值 × (本月已统计天数 / 上月总天数)
    const ratio = lastMonthDays > 0 ? Math.min(1, effectiveDays / lastMonthDays) : 0
    lastMonthSamePeriodFee = round2(num(lastMonth.monthEleCost) * ratio)
    feeDiff = round2(forecastFee - lastMonthSamePeriodFee)
    lastMonthSamePeriodPq = round2(num(lastMonth.monthEleNum) * ratio)
    pqDiff = round2(usedPq - lastMonthSamePeriodPq)
  }

  const remainToNext = level === 3 ? 0 : Math.max(0, (level === 1 ? step1Cap : step2Cap) - yearAccu)

  return {
    valid: usedPq > 0,
    hasTou,
    usedPq: round2(usedPq),
    daysPassed: effectiveDays,
    daysTotal,
    peakPq: round2(peakPq),
    valleyPq: round2(valleyPq),
    normalPq: round2(normalPq),
    sharpPq: round2(sharpPq),
    peakRatio,
    valleyRatio,
    usedFee: usedResult.fee,
    forecastFee,
    forecastPq,
    feeDiff,
    lastMonthSamePeriodFee,
    pqDiff,
    lastMonthSamePeriodPq,
    level,
    yearAccuPq: round2(yearAccu),
    step1Cap,
    step2Cap,
    remainToNext: round2(remainToNext),
  }
}

/**
 * 取最近 n 天用电，用于柱状图。
 * 接口 sevenEleList 按日期降序（最新在前），先 reverse 得到升序（旧→新），
 * 再 slice(-n) 取最后 n 个 = 最近 n 天，顺序为旧→新（左→右），与原脚本逻辑一致。
 * 不足 n 天时按实际长度返回。
 */
export function recentDays(dayElePq: DayEle[], n: number): DayEle[] {
  if (n <= 0) return []
  return [...dayElePq].reverse().slice(-n)
}

/** 把 20260821 格式化为 08-21 */
export function formatDayLabel(label: string): string {
  if (label.length !== 8) return label
  return `${label.slice(4, 6)}-${label.slice(6, 8)}`
}

/** 缓存时长的人类可读描述 */
export function describeCacheAge(minutes: number): string {
  if (minutes < 0) return '无缓存'
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes}分钟前`
  if (minutes < 1440) return `${Math.floor(minutes / 60)}小时前`
  return `${Math.floor(minutes / 1440)}天前`
}

/** 格式化当前时间为 yyyy-MM-dd HH:mm:ss */
export function nowString(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

/** 从 yyyy-MM-dd HH:mm:ss 提取 MM-dd HH:mm */
export function shortTime(update: string): string {
  const parts = update.split(' ')
  if (parts.length !== 2) return update
  const date = parts[0].split('-')
  const time = parts[1].split(':')
  if (date.length < 3 || time.length < 2) return update
  return `${date[1]}-${date[2]} ${time[0]}:${time[1]}`
}
