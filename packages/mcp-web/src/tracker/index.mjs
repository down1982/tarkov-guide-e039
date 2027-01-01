import progressMod from '../../../shared/progress.js'
import shared from '../../../shared/query.js'

const { parseTokenMode, normalizeProgress } = progressMod
const TRACKER_URL = 'https://api.tarkovtracker.org/progress'
const USER_AGENT = 'tarkov-guide-e039/1.3 (+https://github.com/down1982/tarkov-guide-e039)'
const MAX_UPSTREAM_BYTES = 512 * 1024
const modeLabels = { pve: 'PvE', pvp: 'PvP', pvps: 'PvPS' }

const fail = (status, error) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })

async function readBoundedJson(response, maxBytes) {
  const reader = response.body?.getReader()
  if (!reader) return JSON.parse(await response.text())
  let size = 0
  let text = ''
  const decoder = new TextDecoder()
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.length
    if (size > maxBytes) {
      await reader.cancel()
      throw RangeError('Upstream payload too large')
    }
    text += decoder.decode(value, { stream: true })
  }
  return JSON.parse(text + decoder.decode())
}

export async function fetchTrackerProgress(token, expectedMode, requestFetch = fetch) {
  const tokenMode = parseTokenMode(token)
  if (!tokenMode) {
    return {
      ok: false,
      status: 400,
      error: 'Token 格式无效，需使用 TarkovTracker.org 的 PVE_ / PVP_ / SZN_ 只读令牌',
    }
  }
  if (expectedMode && expectedMode !== tokenMode) {
    return {
      ok: false,
      status: 422,
      error: '该 Token 属于 ' + modeLabels[tokenMode] + ' 模式，请先切换至对应模式',
    }
  }
  try {
    const response = await requestFetch(new URL(TRACKER_URL), {
      method: 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: 'Bearer ' + token.trim(),
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
    })
    if (response.status === 401 || response.status === 403) {
      return { ok: false, status: 401, error: 'TarkovTracker Token 无效或缺少读取权限' }
    }
    if (response.status === 429) {
      return { ok: false, status: 429, error: 'TarkovTracker 频率受限，请稍后再试' }
    }
    if (!response.ok) {
      return { ok: false, status: 502, error: 'TarkovTracker 服务暂不可用' }
    }
    const payload = await readBoundedJson(response, MAX_UPSTREAM_BYTES)
    const progress = normalizeProgress(payload, tokenMode)
    if (!progress) return { ok: false, status: 502, error: 'TarkovTracker 返回格式异常' }
    return { ok: true, progress }
  } catch {
    return { ok: false, status: 502, error: '无法连接 TarkovTracker 服务' }
  }
}

export async function progressEndpoint(input, ip, env, requestFetch = fetch) {
  if (!ip || !env.CHAT_LIMITER) return fail(503, '未配置限流服务')
  if (!(await env.CHAT_LIMITER.limit({ key: ip })).success) return fail(429, '请求频繁，请稍后再试')
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some((k) => !['mode', 'token'].includes(k)) ||
    typeof input.token !== 'string'
  ) {
    return fail(400, '请提供合法的 TarkovTracker 只读 Token')
  }
  const mode = input.mode ?? null
  if (mode !== null && !shared.modes.includes(mode)) return fail(400, '模式无效')
  const res = await fetchTrackerProgress(input.token, mode, requestFetch)
  if (!res.ok) return fail(res.status, res.error)
  return Response.json(res.progress, { headers: { 'Cache-Control': 'no-store' } })
}
