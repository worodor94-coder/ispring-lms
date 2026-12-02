import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

type RecordRow = Record<string, unknown>
type Credentials = { client_id: string, client_secret: string }

const exec = promisify(execFile)
const credentialScript = fileURLToPath(new URL('../scripts/read-credentials.ps1', import.meta.url))
const apiOrigin = 'https://api-learn.ispringlearn.ru'

export class ApiError extends Error {
  status: number

  constructor(operation: string, status: number) {
    const hints: Record<number, string> = {
      401: 'check the integration key',
      403: 'check API entitlement and integration permissions',
      429: 'API rate limit reached; retry later',
    }
    super(`${operation}: HTTP ${status}${hints[status] ? ` (${hints[status]})` : ''}`)
    this.status = status
  }
}

export async function openClient() {
  const directory = join(process.env.CODEX_HOME || homedir() + '/.codex', 'ispring-lms')
  let profile
  try {
    profile = JSON.parse((await readFile(join(directory, 'profile.json'), 'utf8')).replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('iSpring profile unavailable. Run scripts/setup-credentials.ps1.')
  }
  const account = new URL(profile.accountOrigin)
  if (account.protocol !== 'https:' || account.origin !== profile.accountOrigin) {
    throw new Error('Invalid iSpring account origin.')
  }
  return new ISpringClient(account.origin)
}

async function readCredentials(): Promise<Credentials> {
  if (process.platform !== 'win32') throw new Error('The local credential store requires Windows.')
  const powershell = process.env.ISPRING_PWSH || 'pwsh.exe'
  try {
    const { stdout } = await exec(powershell, ['-NoProfile', '-NonInteractive', '-File', credentialScript], {
      windowsHide: true, timeout: 10000, maxBuffer: 16384,
    })
    const credentials = JSON.parse(stdout)
    if (!credentials.client_id || !credentials.client_secret) throw new Error()
    return credentials
  } catch {
    throw new Error('Cannot open the iSpring credential store. Run setup under this Windows account.')
  }
}

type Operation = 'content' | 'modules' | 'enrollments' | 'results' | 'moduleResults'
const paths: Record<Operation, string> = {
  content: '/contents',
  modules: '/courses/modules',
  enrollments: '/enrollments',
  results: '/learners/results',
  moduleResults: '/learners/modules/results',
}

export class ISpringClient {
  origin: string
  #token: { value: string, expiresAt: number } | undefined
  #pending: Promise<string> | undefined
  #request: typeof fetch
  #credentials: () => Promise<Credentials>

  constructor(origin: string, request = fetch, credentials = readCredentials) {
    this.origin = origin
    this.#request = request
    this.#credentials = credentials
  }

  async #getToken() {
    if (this.#token && this.#token.expiresAt > Date.now()) return this.#token.value
    this.#pending ??= this.#refresh().finally(() => { this.#pending = undefined })
    return this.#pending
  }

  async #refresh() {
    const credentials = await this.#credentials()
    const response = await this.#request(new URL('/api/v3/token', this.origin), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'client_credentials', ...credentials }),
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw new ApiError('Token exchange', response.status)
    const body = await response.json()
    if (typeof body.access_token !== 'string' || !body.access_token || !Number.isFinite(body.expires_in)) {
      throw new Error('iSpring returned an invalid token response.')
    }
    this.#token = { value: body.access_token, expiresAt: Date.now() + Math.max(0, body.expires_in - 30) * 1000 }
    return this.#token.value
  }

  async read(operation: Operation, params: URLSearchParams): Promise<RecordRow> {
    const path = paths[operation]
    const url = new URL(path, apiOrigin)
    url.search = params.toString()
    const request = (token: string) => this.#request(url, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, 'X-Target-Locale': 'en-US' },
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    })
    const token = await this.#getToken()
    let response = await request(token)
    if (response.status === 401) {
      if (this.#token?.value === token) this.#token = undefined
      await response.body?.cancel()
      response = await request(await this.#getToken())
    }
    if (!response.ok) throw new ApiError(operation, response.status)
    const result = await response.json()
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      throw new Error(`iSpring returned an unexpected response for ${operation}.`)
    }
    return result
  }
}
