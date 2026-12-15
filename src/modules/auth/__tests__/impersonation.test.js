import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { storage } from '@/shared/utils/storage'
import * as authApi from '../api/auth.api'
import { toImpersonation, toSession } from '../api/auth.api'
import {
  IMPERSONATION_KEY,
  REFRESH_TOKEN_KEY,
  tokenExpiry,
  useAuthStore,
} from '../stores/auth.store'
import ImpersonationBanner from '../components/ImpersonationBanner.vue'

vi.mock('../api/auth.api', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    login: vi.fn(),
    refresh: vi.fn(),
    switchRole: vi.fn(),
    fetchMe: vi.fn(),
    fetchMenus: vi.fn(),
    fetchPermissions: vi.fn(),
    impersonate: vi.fn(),
    stopImpersonation: vi.fn(),
  }
})

const NOW = new Date('2026-12-15T08:00:00Z')

const ROLE_SUPER = { id: 'r-super', code: 'super_admin', name: 'Super Admin', isDefault: true }
const PLATFORM_USER = { id: 'u-p', name: 'Operator Platform', school: null }
const SCHOOL = { id: 's-1', code: 'sman1', name: 'SMAN 1 Jakarta' }
const SCHOOL_ADMIN = { id: 'u-a', name: 'Bu Admin', school: SCHOOL }

const PLATFORM_MENUS = [
  {
    id: 'm-pd',
    code: 'platform_dashboard',
    type: 'page',
    path: '/platform/dashboard',
    children: [],
  },
]
const SCHOOL_MENUS = [
  { id: 'm-d', code: 'dashboard', type: 'page', path: '/dashboard', children: [] },
]
const PLATFORM_PERMS = { platform_dashboard: { view: true } }
const SCHOOL_PERMS = { dashboard: { view: true } }

const platformSession = (accessToken = 'platform-access') => ({
  tokens: { accessToken, refreshToken: 'platform-refresh' },
  user: PLATFORM_USER,
  activeRole: ROLE_SUPER,
  roles: [ROLE_SUPER],
  roleChanged: false,
  impersonation: null,
})

// Respons POST /platform/impersonate (format backend) → dipetakan.
const IMPERSONATION = toImpersonation({
  access_token: 'imp-access',
  access_token_expires_at: new Date(NOW.getTime() + 30 * 60 * 1000).toISOString(),
  token_type: 'Bearer',
  session_id: 'sess-1',
  school: SCHOOL,
  user: { id: 'u-a', name: 'Bu Admin', username: 'admin-sman1' },
  role: { id: 'r-sa', code: 'school_admin', name: 'Admin Sekolah', is_default: true },
})

const ME = toSession({
  user: { ...SCHOOL_ADMIN, username: 'admin-sman1', must_change_password: false },
  active_role: { id: 'r-sa', code: 'school_admin', name: 'Admin Sekolah', is_default: true },
  roles: [{ id: 'r-sa', code: 'school_admin', name: 'Admin Sekolah', is_default: true }],
  impersonation: { impersonator_user_id: 'u-p', session_id: 'sess-1' },
})

// Menu & hak akses mengikuti token yang sedang dipakai store.
function mockAccessByToken(auth) {
  authApi.fetchMenus.mockImplementation(async () =>
    auth.accessToken === 'imp-access' ? SCHOOL_MENUS : PLATFORM_MENUS,
  )
  authApi.fetchPermissions.mockImplementation(async () =>
    auth.accessToken === 'imp-access' ? SCHOOL_PERMS : PLATFORM_PERMS,
  )
}

async function loginPlatform() {
  const auth = useAuthStore()
  mockAccessByToken(auth)
  authApi.login.mockResolvedValue(platformSession())
  await auth.login({ login: 'ops@mulang.id', password: 'x' })
  return auth
}

describe('auth store: impersonasi', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    })
    vi.setSystemTime(NOW)
    setActivePinia(createPinia())
    localStorage.clear()
    sessionStorage.clear()
    vi.clearAllMocks()
    authApi.fetchMe.mockResolvedValue(ME)
    authApi.stopImpersonation.mockResolvedValue({ sessionId: 'sess-1', alreadyEnded: false })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('pemetaan ImpersonationResponse dan info impersonasi /auth/me', () => {
    expect(IMPERSONATION).toMatchObject({
      accessToken: 'imp-access',
      sessionId: 'sess-1',
      school: { name: 'SMAN 1 Jakarta' },
      user: { name: 'Bu Admin' },
      role: { code: 'school_admin' },
    })
    expect(ME.impersonation).toEqual({ impersonatorUserId: 'u-p', sessionId: 'sess-1' })
    expect(ME.tokens).toBeNull()
  })

  it('startImpersonation: pakai token impersonasi, refresh token platform tidak disentuh', async () => {
    const auth = await loginPlatform()

    await auth.startImpersonation(IMPERSONATION)

    expect(auth.isImpersonating).toBe(true)
    expect(auth.accessToken).toBe('imp-access')
    expect(auth.user).toEqual(ME.user)
    expect(auth.isPlatformUser).toBe(false)
    expect(auth.menus).toEqual(SCHOOL_MENUS)
    expect(auth.permissions).toEqual(SCHOOL_PERMS)
    expect(auth.impersonation).toMatchObject({
      sessionId: 'sess-1',
      impersonatorUserId: 'u-p',
      expiresAt: IMPERSONATION.expiresAt,
    })
    expect(storage.get(REFRESH_TOKEN_KEY)).toBe('platform-refresh')
    // Token impersonasi hanya di sessionStorage (per tab), tidak di localStorage.
    expect(JSON.stringify({ ...localStorage })).not.toContain('imp-access')
    expect(JSON.parse(sessionStorage.getItem(IMPERSONATION_KEY)).accessToken).toBe('imp-access')
  })

  it('token impersonasi tidak pernah di-refresh', async () => {
    const auth = await loginPlatform()
    await auth.startImpersonation(IMPERSONATION)
    await expect(auth.refresh()).rejects.toThrow(/tidak dapat diperpanjang/)
    expect(authApi.refresh).not.toHaveBeenCalled()
    await expect(auth.switchRole('r-x')).rejects.toThrow()
  })

  it('startImpersonation gagal (/auth/me error): sesi platform dipulihkan', async () => {
    const auth = await loginPlatform()
    authApi.fetchMe.mockRejectedValue(new Error('403'))

    await expect(auth.startImpersonation(IMPERSONATION)).rejects.toThrow('403')

    expect(auth.isImpersonating).toBe(false)
    expect(auth.accessToken).toBe('platform-access')
    expect(auth.user).toEqual(PLATFORM_USER)
    expect(auth.menus).toEqual(PLATFORM_MENUS)
    expect(sessionStorage.getItem(IMPERSONATION_KEY)).toBeNull()
  })

  it('stopImpersonation: POST stop dengan token impersonasi lalu sesi platform dipulihkan', async () => {
    const auth = await loginPlatform()
    await auth.startImpersonation(IMPERSONATION)

    const ok = await auth.stopImpersonation()

    expect(ok).toBe(true)
    expect(authApi.stopImpersonation).toHaveBeenCalledWith('imp-access')
    expect(auth.isImpersonating).toBe(false)
    expect(auth.accessToken).toBe('platform-access')
    expect(auth.user).toEqual(PLATFORM_USER)
    expect(auth.menus).toEqual(PLATFORM_MENUS)
    expect(auth.impersonationNotice).toMatchObject({ reason: 'stopped' })
    expect(sessionStorage.getItem(IMPERSONATION_KEY)).toBeNull()
  })

  it('stop tetap kembali ke platform walau POST stop gagal', async () => {
    const auth = await loginPlatform()
    await auth.startImpersonation(IMPERSONATION)
    authApi.stopImpersonation.mockRejectedValue(new Error('401'))
    expect(await auth.stopImpersonation()).toBe(true)
    expect(auth.accessToken).toBe('platform-access')
  })

  it('token kedaluwarsa (timer): otomatis kembali ke sesi platform tanpa POST stop', async () => {
    const auth = await loginPlatform()
    await auth.startImpersonation(IMPERSONATION)

    await vi.advanceTimersByTimeAsync(30 * 60 * 1000)

    expect(auth.isImpersonating).toBe(false)
    expect(auth.accessToken).toBe('platform-access')
    expect(authApi.stopImpersonation).not.toHaveBeenCalled()
    expect(auth.impersonationNotice).toMatchObject({ reason: 'expired' })
  })

  it('401 pada token impersonasi (handleTokenRejected): kembali ke platform', async () => {
    const auth = await loginPlatform()
    await auth.startImpersonation(IMPERSONATION)

    await auth.handleTokenRejected()

    expect(auth.isImpersonating).toBe(false)
    expect(auth.accessToken).toBe('platform-access')
    expect(auth.impersonationNotice).toMatchObject({ reason: 'expired' })
  })

  it('sesi platform gagal dipulihkan: sesi dibersihkan dengan notice failed', async () => {
    const auth = await loginPlatform()
    await auth.startImpersonation(IMPERSONATION)
    authApi.fetchMenus.mockRejectedValue(new Error('401'))

    expect(await auth.stopImpersonation()).toBe(false)
    expect(auth.isAuthenticated).toBe(false)
    expect(auth.impersonationNotice).toMatchObject({ reason: 'failed' })
  })

  it('muat ulang halaman: impersonasi dilanjutkan dari sessionStorage', async () => {
    const first = await loginPlatform()
    await first.startImpersonation(IMPERSONATION)

    // Aplikasi dimuat ulang: store baru, access token di memori hilang.
    setActivePinia(createPinia())
    const auth = useAuthStore()
    mockAccessByToken(auth)
    await auth.loadSession()

    expect(authApi.refresh).not.toHaveBeenCalled()
    expect(auth.isImpersonating).toBe(true)
    expect(auth.accessToken).toBe('imp-access')
    expect(auth.menus).toEqual(SCHOOL_MENUS)

    // Tanpa snapshot di memori, keluar memakai refresh token platform.
    authApi.refresh.mockResolvedValue(platformSession('platform-access-2'))
    await auth.stopImpersonation()
    expect(authApi.refresh).toHaveBeenCalledWith('platform-refresh')
    expect(auth.accessToken).toBe('platform-access-2')
    expect(auth.user).toEqual(PLATFORM_USER)
  })

  it('muat ulang setelah token kedaluwarsa: langsung sesi platform', async () => {
    const first = await loginPlatform()
    await first.startImpersonation(IMPERSONATION)
    vi.setSystemTime(new Date(NOW.getTime() + 31 * 60 * 1000))

    setActivePinia(createPinia())
    const auth = useAuthStore()
    mockAccessByToken(auth)
    authApi.refresh.mockResolvedValue(platformSession('platform-access-2'))
    authApi.fetchMe.mockClear()
    await auth.loadSession()

    expect(authApi.fetchMe).not.toHaveBeenCalled()
    expect(auth.isImpersonating).toBe(false)
    expect(auth.accessToken).toBe('platform-access-2')
    expect(sessionStorage.getItem(IMPERSONATION_KEY)).toBeNull()
  })

  it('logout saat impersonasi: hentikan sesi (best effort) dan bersihkan semuanya', async () => {
    const auth = await loginPlatform()
    await auth.startImpersonation(IMPERSONATION)
    auth.logout()
    expect(authApi.stopImpersonation).toHaveBeenCalledWith('imp-access')
    expect(auth.isAuthenticated).toBe(false)
    expect(auth.isImpersonating).toBe(false)
    expect(storage.get(REFRESH_TOKEN_KEY)).toBeNull()
    expect(sessionStorage.getItem(IMPERSONATION_KEY)).toBeNull()
  })

  it('tokenExpiry membaca claim exp JWT', () => {
    const payload = btoa(JSON.stringify({ exp: 1_800_000_000 })).replace(/=+$/, '')
    expect(tokenExpiry(`h.${payload}.s`)).toBe(new Date(1_800_000_000_000).toISOString())
    expect(tokenExpiry('bukan-jwt')).toBeNull()
  })

  it('banner: nama, sekolah, sisa mm:ss, dan tombol Keluar', async () => {
    const auth = await loginPlatform()
    await auth.startImpersonation(IMPERSONATION)
    const wrapper = mount(ImpersonationBanner)

    expect(wrapper.text()).toContain('Anda masuk sebagai Bu Admin (SMAN 1 Jakarta)')
    expect(wrapper.find('[data-testid="impersonation-remaining"]').text()).toBe('30:00')

    await vi.advanceTimersByTimeAsync(65 * 1000)
    expect(wrapper.find('[data-testid="impersonation-remaining"]').text()).toBe('28:55')

    await wrapper.find('[data-testid="impersonation-stop"]').trigger('click')
    await vi.waitFor(() => expect(auth.isImpersonating).toBe(false))
    expect(wrapper.find('[data-testid="impersonation-banner"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
