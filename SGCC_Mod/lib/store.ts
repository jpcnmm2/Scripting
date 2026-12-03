/**
 * 配置读写。
 * - 非敏感配置：Storage（脚本私有域），index.tsx 与 widget.tsx 共享。
 * - 敏感凭据（手机号/密码/短信验证码）：Keychain，避免明文落盘。
 * 旧版 Storage 里的明文凭据会在首次加载时自动迁移到 Keychain。
 */
import { DEFAULT_SETTINGS, type SGCCSettings } from './types'

const KEY = 'sgcc.settings'
/** Keychain 里保存敏感凭据的键（JSON：{ phone, password, smsCode }） */
const KEYCHAIN_KEY = 'sgcc.credentials'

type Credentials = Pick<SGCCSettings, 'phone' | 'password' | 'smsCode'>

function credentialsOf(settings: SGCCSettings): Credentials {
  return {
    phone: (settings.phone ?? '').trim(),
    password: (settings.password ?? '').trim(),
    smsCode: (settings.smsCode ?? '').trim(),
  }
}

/** 写入 Keychain（失败时静默，不阻断配置保存） */
function saveCredentials(creds: Credentials): void {
  try {
    Keychain.set(KEYCHAIN_KEY, JSON.stringify(creds), { synchronizable: false })
  } catch (e) {
    console.warn('Keychain 写入失败', e)
  }
}

/** 读取 Keychain 凭据；读取失败返回 null */
function loadCredentials(): Credentials | null {
  try {
    const raw = Keychain.get(KEYCHAIN_KEY, { synchronizable: false })
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Credentials>
    return {
      phone: typeof parsed.phone === 'string' ? parsed.phone : '',
      password: typeof parsed.password === 'string' ? parsed.password : '',
      smsCode: typeof parsed.smsCode === 'string' ? parsed.smsCode : '',
    }
  } catch {
    return null
  }
}

/** 清除 Keychain 凭据 */
function clearCredentials(): void {
  try {
    Keychain.remove(KEYCHAIN_KEY, { synchronizable: false })
  } catch {
    // 忽略
  }
}

/** 从 Settings 对象中剥离敏感字段 */
function stripCredentials(settings: SGCCSettings): Partial<SGCCSettings> {
  const { phone, password, smsCode, ...rest } = settings
  return rest
}

/** 刷新间隔可选项（分钟）：4/6/8/12/24 小时 */
const INTERVAL_OPTIONS = [240, 360, 480, 720, 1440]
const INTERVAL_DEFAULT = 480

export function loadSettings(): SGCCSettings {
  const raw = Storage.get<Partial<SGCCSettings>>(KEY)
  // 与默认值合并，保证新增字段有兜底
  const merged = !raw || typeof raw !== 'object'
    ? { ...DEFAULT_SETTINGS }
    : { ...DEFAULT_SETTINGS, ...raw }

  // 凭据：优先 Keychain；旧版 Storage 明文自动迁移到 Keychain 并从 Storage 剥离
  const kc = loadCredentials()
  const legacyPhone = typeof raw?.phone === 'string' ? raw.phone.trim() : ''
  const legacyPassword = typeof raw?.password === 'string' ? raw.password.trim() : ''
  const legacySms = typeof raw?.smsCode === 'string' ? raw.smsCode.trim() : ''
  if (kc) {
    merged.phone = kc.phone
    merged.password = kc.password
    merged.smsCode = kc.smsCode
  } else if (legacyPhone || legacyPassword || legacySms) {
    // 旧明文迁移
    merged.phone = legacyPhone
    merged.password = legacyPassword
    merged.smsCode = legacySms
    saveCredentials({ phone: legacyPhone, password: legacyPassword, smsCode: legacySms })
    const rest = { ...raw }
    delete rest.phone
    delete rest.password
    delete rest.smsCode
    try {
      Storage.set(KEY, rest)
    } catch {
      // 忽略
    }
  }

  // 阶梯口径校验：仅接受 年/月/双月，旧值或非法值回退到默认「年」
  if (merged.stepMode !== '月' && merged.stepMode !== '双月' && merged.stepMode !== '年') {
    merged.stepMode = '年'
  }
  // 旧版刷新间隔（如 60/120 分钟）不在新可选项内时，回退到默认 8 小时
  if (!INTERVAL_OPTIONS.includes(merged.interval)) {
    merged.interval = INTERVAL_DEFAULT
  }
  return merged
}

export function saveSettings(settings: SGCCSettings): boolean {
  // 凭据 → Keychain；配置 → Storage
  saveCredentials(credentialsOf(settings))
  return Storage.set(KEY, stripCredentials(settings))
}

export function resetSettings(): void {
  Storage.remove(KEY)
  clearCredentials()
}
