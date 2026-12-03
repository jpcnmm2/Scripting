/**
 * 诊断：dump 国网各接口的原始返回字段，用于确认是否存在峰谷/尖平谷数据。
 * 仅供设置页临时调用，不修改缓存与设置。
 */
import { fetch } from 'scripting'
import { SgApp } from './sgcc-protocol'
import { readCache, writeCache } from './cache'
import type { SGCCSettings } from './types'

function makeCtx(settings: SGCCSettings) {
  return {
    env: { SGCC_SMS: (settings.smsCode || '').trim() },
    storage: {
      getJSON: (k: string) => {
        try {
          const s = readCache(`sgcc_${k}.json`)
          return s ? JSON.parse(s) : null
        } catch {
          return null
        }
      },
      setJSON: (k: string, v: unknown) => {
        try {
          writeCache(`sgcc_${k}.json`, JSON.stringify(v))
        } catch {
          // 忽略
        }
      },
    },
    http: {
      post: async (url: string, req: any) => {
        const headers: Record<string, string> = {}
        for (const [hk, hv] of Object.entries(req.headers || {})) {
          headers[hk] = hv == null ? '' : String(hv)
        }
        const r = await fetch(url, {
          method: 'POST',
          headers,
          body: typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? ''),
          timeout: Math.ceil((req.timeout ?? 20000) / 1000),
        })
        const text = await r.text()
        return { status: r.status, text: async () => text }
      },
    },
  }
}

function cnNow() {
  const d = new Date()
  return { y: d.getFullYear(), m: d.getMonth() + 1 }
}

function two(n: number) {
  return String(n).padStart(2, '0')
}

function monthRange(y: number, m: number) {
  const last = new Date(y, m, 0).getDate()
  // 国网接口要求 YYYY-MM-DD 带分隔符
  return [`${y}-${two(m)}-01`, `${y}-${two(m)}-${two(last)}`]
}

/** 返回可读文本报告 */
export async function probeRawFields(settings: SGCCSettings): Promise<string> {
  const phone = (settings.phone || '').trim().replace(/^(\+?86)?\s*/, '').replace(/\D/g, '')
  const password = (settings.password || '').trim()
  if (!phone || !password) return '未配置手机号/密码，无法探测'

  const lines: string[] = []
  try {
    const app: any = new SgApp(makeCtx(settings), phone, password)
    const s = await app.ensure()
    const accts = (s && s.accounts) || []
    if (!accts.length) return '账号未绑定任何户号'

    const a = accts[0]
    const n = cnNow()
    lines.push('【户号】')
    lines.push(JSON.stringify({ consNo: a.consNo, src: a.src, pro: a.pro, org: a.org, elec: a.elec }))
    lines.push('')

    // 1) 日用电
    try {
      const [st, et] = monthRange(n.y, n.m)
      const d = await app.authed('emss-bia-bill-front/member/c11/f01', {
        serviceCode: 'BCP_000026',
        source: 'app',
        target: a.pro,
        data: {
          acctId: 'acctid01', channelCode: 'SGAPP', consNo: a.src, consNosrc: a.src,
          endTime: et, consType: '01', funcCode: 'ALIPAY_01', orgNo: a.org, proCode: a.pro,
          promotCode: '1', promotType: '1', serialNo: '', srvCode: '', startTime: st, userName: 'acctid01',
        },
      })
      lines.push('【日用电接口】顶层字段: ' + Object.keys(d || {}).join(', '))
      const sev = d && d.sevenEleList
      if (Array.isArray(sev) && sev.length) {
        lines.push('sevenEleList 长度: ' + sev.length)
        lines.push('sevenEleList[0] 全部字段（关键！看有无峰谷）:')
        lines.push(JSON.stringify(sev[0], null, 2))
        lines.push('sevenEleList[1] 全部字段:')
        lines.push(JSON.stringify(sev[1], null, 2))
      }
      const others = { ...(d || {}) }
      delete others.sevenEleList
      lines.push('除 sevenEleList 外的顶层字段内容:')
      lines.push(JSON.stringify(others).slice(0, 1200))
      lines.push('完整响应前 2000 字:')
      lines.push(JSON.stringify(d).slice(0, 2000))
      lines.push('')
    } catch (e: any) {
      lines.push('【日用电】失败: ' + String(e?.message || e))
      lines.push('')
    }

    // 2) 月度账单
    try {
      const d = await app.authed('emss-bia-bill-front/member/c51/f04', {
        serviceCode: 'BCP_000026',
        source: 'app',
        target: a.pro,
        data: {
          year: n.y, consNo: a.src, provinceCode: a.pro,
          startYm: `${n.y}01`, endYm: `${n.y}12`, funcCode: 'ALIPAY_01',
        },
      })
      lines.push('【月度账单接口】顶层字段: ' + Object.keys(d || {}).join(', '))
      const list = d && (d.list || d.mothEleList || d.monthEleList)
      if (Array.isArray(list) && list.length) {
        lines.push('list[0] 全部字段:')
        lines.push(JSON.stringify(list[0], null, 2))
        const withEle = list.find((x: any) => Array.isArray(x?.eleList) && x.eleList.length)
        if (withEle) {
          lines.push('eleList 存在，第一条明细:')
          lines.push(JSON.stringify(withEle.eleList[0], null, 2))
        } else {
          lines.push('eleList 不存在或为空')
        }
      }
      lines.push('')
    } catch (e: any) {
      lines.push('【月度】失败: ' + String(e?.message || e))
    }

    // 3) 峰谷专项探测：尝试多个可能的端点/参数组合
    {
      const [st, et] = monthRange(n.y, n.m)
      const yearSt = `${n.y}-01-01`
      const yearEt = `${n.y}-12-31`
      const baseData = {
        acctId: 'acctid01', channelCode: 'SGAPP', consNo: a.src, consNosrc: a.src,
        endTime: et, consType: '01', funcCode: 'ALIPAY_01', orgNo: a.org, proCode: a.pro,
        promotCode: '1', promotType: '1', serialNo: '', srvCode: '', startTime: st, userName: 'acctid01',
      }
      const tries: Array<{ name: string; path: string; payload: any }> = [
        {
          name: 'c11/f02 补 bgnDateB/endDateB',
          path: 'emss-bia-bill-front/member/c11/f02',
          payload: { serviceCode: 'BCP_000026', source: 'app', target: a.pro, data: { ...baseData, bgnDateB: st, endDateB: et } },
        },
        {
          name: 'c11/f02 加 mktFlag',
          path: 'emss-bia-bill-front/member/c11/f02',
          payload: { serviceCode: 'BCP_000026', source: 'app', target: a.pro, data: { ...baseData, bgnDateB: st, endDateB: et, mktFlag: '1', dataType: '1' } },
        },
        {
          name: 'c12/f01 补 bgnPayDate/endPayDate',
          path: 'emss-bia-bill-front/member/c12/f01',
          payload: { serviceCode: 'BCP_000026', source: 'app', target: a.pro, data: { ...baseData, bgnPayDate: st, endPayDate: et } },
        },
        {
          name: 'c11/f01 consType=02 高压',
          path: 'emss-bia-bill-front/member/c11/f01',
          payload: { serviceCode: 'BCP_000026', source: 'app', target: a.pro, data: { ...baseData, consType: '02' } },
        },
        {
          name: 'c21/f01 峰谷猜测',
          path: 'emss-bia-bill-front/member/c21/f01',
          payload: { serviceCode: 'BCP_000026', source: 'app', target: a.pro, data: baseData },
        },
        {
          name: 'c11/f01 加 dataType=2',
          path: 'emss-bia-bill-front/member/c11/f01',
          payload: { serviceCode: 'BCP_000026', source: 'app', target: a.pro, data: { ...baseData, dataType: '2' } },
        },
        {
          name: 'c11/f01 整年区间',
          path: 'emss-bia-bill-front/member/c11/f01',
          payload: { serviceCode: 'BCP_000026', source: 'app', target: a.pro, data: { ...baseData, startTime: yearSt, endTime: yearEt } },
        },
        {
          name: 'c11/f02 整年区间',
          path: 'emss-bia-bill-front/member/c11/f02',
          payload: { serviceCode: 'BCP_000026', source: 'app', target: a.pro, data: { ...baseData, bgnDateB: yearSt, endDateB: yearEt, mktFlag: '1' } },
        },
      ]
      lines.push('=== 峰谷端点探测 ===')
      for (const t of tries) {
        try {
          const d = await app.authed(t.path, t.payload)
          const keys = Object.keys(d || {}).join(', ')
          lines.push(`[${t.name}] OK 字段: ${keys}`)
          const sample = JSON.stringify(d).slice(0, 900)
          lines.push(`  样本: ${sample}`)
        } catch (e: any) {
          lines.push(`[${t.name}] 失败: ${String(e?.message || e).slice(0, 120)}`)
        }
      }
      lines.push('')
    }

    // 4) 余额接口
    try {
      const d = await app.authed('emss-bia-balance-front/member/c16/f01', {
        serviceCode: '0101143',
        source: 'app',
        target: a.pro,
        data: {
          srvCode: '', serialNo: '', channelCode: '0902', funcCode: 'A1007200',
          acctId: app.sess.userId, userName: 'acctid01', promotType: '1', promotCode: '1',
          userAccountId: app.sess.userId,
          list: [{ consNoSrc: a.src, proCode: a.pro, sceneType: a.elec, consNo: a.consNo, orgNo: a.org }],
        },
      })
      lines.push('【余额接口】顶层字段: ' + Object.keys(d || {}).join(', '))
      const one = (Array.isArray(d?.list) ? d.list : []).find((x: any) => x && typeof x === 'object')
      if (one) {
        lines.push('list[0] 全部字段:')
        lines.push(JSON.stringify(one, null, 2))
      }
    } catch (e: any) {
      lines.push('【余额】失败: ' + String(e?.message || e))
    }
  } catch (e: any) {
    lines.push('整体失败: ' + String(e?.message || e))
  }

  const report = lines.join('\n')
  try {
    writeCache('probe-report.txt', report)
  } catch {
    // 忽略
  }
  return report
}
