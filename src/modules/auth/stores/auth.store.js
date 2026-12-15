import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { storage } from '@/shared/utils/storage'
import { ACTION_VIEW } from '@/shared/constants/permissions'
import * as authApi from '../api/auth.api'

export const REFRESH_TOKEN_KEY = 'refresh_token'
// Sesi impersonasi disimpan di sessionStorage (per tab, hilang saat tab ditutup) agar muat ulang
// halaman tetap dalam impersonasi. Refresh token platform tetap di localStorage, tidak disentuh.
export const IMPERSONATION_KEY = 'mulang:impersonation'

function readImpersonationRecord() {
  try {
    const raw = window.sessionStorage.getItem(IMPERSONATION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeImpersonationRecord(record) {
  try {
    window.sessionStorage.setItem(IMPERSONATION_KEY, JSON.stringify(record))
  } catch {
    // Diabaikan: impersonasi tetap berjalan sampai halaman dimuat ulang.
  }
}

function removeImpersonationRecord() {
  try {
    window.sessionStorage.removeItem(IMPERSONATION_KEY)
  } catch {
    // Diabaikan.
  }
}

/** Waktu kedaluwarsa (ISO) dari claim `exp` JWT, null bila tidak terbaca. */
export function tokenExpiry(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { exp } = JSON.parse(atob(payload))
    return typeof exp === 'number' ? new Date(exp * 1000).toISOString() : null
  } catch {
    return null
  }
}

const expiresInMs = (iso) => (iso ? new Date(iso).getTime() - Date.now() : Infinity)

/** Cari halaman pertama (type page) di pohon menu, urut sesuai tampilan sidebar. */
function firstPage(menus) {
  for (const menu of menus) {
    if (menu.type === 'page' && menu.path) return menu
    const child = firstPage(menu.children ?? [])
    if (child) return child
  }
  return null
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  // Access token hanya di memori; refresh token di localStorage.
  const accessToken = ref(null)
  const activeRole = ref(null)
  const roles = ref([])
  // Pohon menu sidebar dan hak akses per kode menu untuk role aktif.
  const menus = ref([])
  const permissions = ref({})
  const initialized = ref(false)
  // Diisi saat refresh jatuh ke role default (role lama dicabut/nonaktif). Layout menampilkan toast.
  const roleChangedNotice = ref(null)
  /**
   * Sesi impersonasi aktif (super admin platform sebagai admin sekolah), null bila bukan:
   * { sessionId, expiresAt, user, school, role, impersonatorUserId }. Token tidak disimpan di sini.
   */
  const impersonation = ref(null)
  // Diisi saat impersonasi berakhir: { reason: 'stopped' | 'expired' | 'failed', at }.
  const impersonationNotice = ref(null)
  // Sesi platform yang disimpan selama impersonasi (hanya di memori).
  let platformSnapshot = null
  // true setelah sesi impersonasi lengkap (user, menu, hak akses); layout baru berpindah halaman.
  const impersonationReady = ref(false)
  let expiryTimer = null
  let stoppingImpersonation = null

  const isAuthenticated = computed(() => Boolean(accessToken.value && user.value))
  const role = computed(() => activeRole.value?.code ?? null)
  const isPlatformUser = computed(() => Boolean(user.value) && !user.value.school)
  const hasMultipleRoles = computed(() => roles.value.length > 1)
  const mustChangePassword = computed(() => Boolean(user.value?.mustChangePassword))
  const isImpersonating = computed(() => Boolean(impersonation.value))

  /** Apakah role aktif punya hak `action` pada menu `code`. */
  function can(code, action = ACTION_VIEW) {
    return Boolean(permissions.value[code]?.[action])
  }

  /** Halaman awal setelah login atau saat route tidak boleh dibuka role aktif. */
  function homeRoute() {
    if (can('dashboard')) return { name: 'dashboard' }
    const page = firstPage(menus.value)
    return page ? page.path : { name: 'profile' }
  }

  function applySession(session) {
    if (session.tokens) {
      accessToken.value = session.tokens.accessToken
      if (session.tokens.refreshToken) storage.set(REFRESH_TOKEN_KEY, session.tokens.refreshToken)
    }
    user.value = session.user
    activeRole.value = session.activeRole
    roles.value = session.roles
  }

  /** Muat ulang menu sidebar dan hak akses role aktif. */
  async function loadAccess() {
    const [menuTree, perms] = await Promise.all([authApi.fetchMenus(), authApi.fetchPermissions()])
    menus.value = menuTree
    permissions.value = perms
  }

  function clearImpersonation() {
    clearTimeout(expiryTimer)
    expiryTimer = null
    impersonation.value = null
    impersonationReady.value = false
    platformSnapshot = null
    removeImpersonationRecord()
  }

  function clearSession() {
    clearImpersonation()
    user.value = null
    accessToken.value = null
    activeRole.value = null
    roles.value = []
    menus.value = []
    permissions.value = {}
    storage.remove(REFRESH_TOKEN_KEY)
  }

  /**
   * Mulai sesi dari response auth (login atau registrasi sekolah): simpan token, user, dan role,
   * lalu muat menu serta hak akses. Bila akses gagal dimuat, sesi dibersihkan.
   */
  async function startSession(session) {
    applySession(session)
    try {
      await loadAccess()
    } catch (error) {
      clearSession()
      throw error
    }
    initialized.value = true
    return user.value
  }

  async function login(credentials) {
    return startSession(await authApi.login(credentials))
  }

  /** Tukar refresh token dengan pasangan token baru. Melempar error bila gagal. */
  async function refresh() {
    // Token impersonasi tidak punya refresh token dan TIDAK BOLEH diperpanjang.
    if (impersonation.value) throw new Error('Token impersonasi tidak dapat diperpanjang')
    const refreshToken = storage.get(REFRESH_TOKEN_KEY)
    if (!refreshToken) throw new Error('Refresh token tidak tersedia')
    const previousRoleId = activeRole.value?.id
    const session = await authApi.refresh(refreshToken)
    applySession(session)
    if (session.roleChanged || (previousRoleId && previousRoleId !== session.activeRole?.id)) {
      await loadAccess()
      roleChangedNotice.value = { role: session.activeRole, at: Date.now() }
    }
    return session
  }

  let loadingSession = null

  /**
   * Dipanggil sekali saat aplikasi dimuat: pulihkan sesi dari refresh token (bila ada),
   * lalu muat menu dan hak akses. Panggilan bersamaan berbagi promise yang sama.
   */
  function loadSession() {
    if (initialized.value) return Promise.resolve()
    if (!loadingSession) {
      loadingSession = (async () => {
        try {
          if (await resumeImpersonation()) return
          const refreshToken = storage.get(REFRESH_TOKEN_KEY)
          if (refreshToken) {
            applySession(await authApi.refresh(refreshToken))
            await loadAccess()
          }
        } catch {
          clearSession()
        } finally {
          initialized.value = true
          loadingSession = null
        }
      })()
    }
    return loadingSession
  }

  /** Ganti role aktif, simpan token baru, lalu muat ulang menu dan hak akses. */
  async function switchRole(roleId) {
    if (impersonation.value) throw new Error('Role tidak dapat diganti selama impersonasi')
    applySession(await authApi.switchRole(roleId))
    await loadAccess()
    return activeRole.value
  }

  /**
   * Backend belum punya endpoint logout; cukup bersihkan sesi lokal. Saat impersonasi, sesi
   * impersonasi dihentikan juga (best effort) dan sesi platform ikut keluar.
   */
  function logout() {
    if (impersonation.value && accessToken.value) {
      authApi.stopImpersonation(accessToken.value).catch(() => {})
    }
    clearSession()
  }

  // ---- Impersonasi ----

  /** Terapkan SessionResponse /auth/me milik sesi impersonasi (tanpa token). */
  function applyImpersonatedMe(me) {
    user.value = me.user
    activeRole.value = me.activeRole
    roles.value = me.roles
    impersonation.value = {
      ...impersonation.value,
      impersonatorUserId: me.impersonation?.impersonatorUserId ?? null,
      sessionId: me.impersonation?.sessionId ?? impersonation.value.sessionId,
    }
  }

  function scheduleExpiry() {
    clearTimeout(expiryTimer)
    expiryTimer = null
    const ms = expiresInMs(impersonation.value?.expiresAt)
    if (!Number.isFinite(ms)) return
    expiryTimer = setTimeout(() => stopImpersonation({ reason: 'expired' }), Math.max(0, ms))
  }

  function persistImpersonation(token) {
    writeImpersonationRecord({ ...impersonation.value, accessToken: token })
  }

  /**
   * Mulai impersonasi dari ImpersonationResponse (lihat `impersonate`): simpan sesi platform ke
   * samping, pakai access token impersonasi (tanpa refresh token), lalu muat /auth/me, menu, dan
   * hak akses. Bila gagal, sesi platform dipulihkan dan error dilempar.
   */
  async function startImpersonation(data) {
    if (impersonation.value) throw new Error('Sesi impersonasi sudah berjalan')
    if (!data?.accessToken) throw new Error('Token impersonasi tidak tersedia')

    platformSnapshot = {
      accessToken: accessToken.value,
      refreshToken: storage.get(REFRESH_TOKEN_KEY),
      user: user.value,
      activeRole: activeRole.value,
      roles: roles.value,
      menus: menus.value,
      permissions: permissions.value,
    }
    const snapshot = platformSnapshot

    accessToken.value = data.accessToken
    impersonation.value = {
      sessionId: data.sessionId ?? null,
      expiresAt: data.expiresAt ?? tokenExpiry(data.accessToken),
      user: data.user ?? null,
      school: data.school ?? null,
      role: data.role ?? null,
      impersonatorUserId: null,
    }
    impersonationReady.value = false
    try {
      applyImpersonatedMe(await authApi.fetchMe())
      await loadAccess()
    } catch (error) {
      impersonation.value = null
      platformSnapshot = null
      accessToken.value = snapshot.accessToken
      user.value = snapshot.user
      activeRole.value = snapshot.activeRole
      roles.value = snapshot.roles
      menus.value = snapshot.menus
      permissions.value = snapshot.permissions
      throw error
    }
    impersonationReady.value = true
    persistImpersonation(data.accessToken)
    scheduleExpiry()
    return impersonation.value
  }

  /** POST /platform/impersonate lalu mulai impersonasi (dipakai konsol platform). */
  async function impersonate(payload) {
    return startImpersonation(await authApi.impersonate(payload))
  }

  /** Kembali ke sesi platform: dari snapshot di memori, atau lewat refresh token platform. */
  async function restorePlatformSession() {
    const snapshot = platformSnapshot
    platformSnapshot = null
    if (snapshot?.accessToken) {
      accessToken.value = snapshot.accessToken
      user.value = snapshot.user
      activeRole.value = snapshot.activeRole
      roles.value = snapshot.roles
      // Access token platform mungkin sudah kedaluwarsa: interceptor http akan me-refresh.
      await loadAccess()
      return
    }
    const refreshToken = storage.get(REFRESH_TOKEN_KEY) ?? snapshot?.refreshToken
    if (!refreshToken) throw new Error('Sesi platform tidak tersedia')
    applySession(await authApi.refresh(refreshToken))
    await loadAccess()
  }

  /**
   * Akhiri impersonasi dan kembali ke sesi platform. `reason`:
   * - `stopped`: dihentikan pengguna → POST /platform/impersonate/stop dengan token impersonasi.
   * - `expired`: token kedaluwarsa/ditolak (401) → tanpa panggilan stop.
   * Tidak pernah melempar error; bila sesi platform gagal dipulihkan, sesi dibersihkan
   * (notice `failed`). Mengembalikan true bila kembali ke sesi platform.
   */
  function stopImpersonation({ reason = 'stopped' } = {}) {
    if (!impersonation.value) return Promise.resolve(false)
    if (stoppingImpersonation) return stoppingImpersonation
    stoppingImpersonation = (async () => {
      const token = accessToken.value
      const snapshot = platformSnapshot
      clearTimeout(expiryTimer)
      expiryTimer = null
      if (reason === 'stopped' && token) {
        try {
          await authApi.stopImpersonation(token)
        } catch {
          // Sesi mungkin sudah berakhir di server; tetap kembali ke sesi platform.
        }
      }
      impersonation.value = null
      impersonationReady.value = false
      removeImpersonationRecord()
      accessToken.value = null
      platformSnapshot = snapshot
      try {
        await restorePlatformSession()
        impersonationNotice.value = { reason, at: Date.now() }
        return true
      } catch {
        clearSession()
        impersonationNotice.value = { reason: 'failed', at: Date.now() }
        return false
      }
    })().finally(() => {
      stoppingImpersonation = null
    })
    return stoppingImpersonation
  }

  /**
   * Dipanggil interceptor http saat token impersonasi ditolak (401: kedaluwarsa atau sesi
   * dihentikan dari tempat lain). Selama impersonasi sedang dimulai/dipulihkan, pemanggil itu
   * yang menangani kegagalannya.
   */
  function handleTokenRejected() {
    if (!impersonation.value || !impersonationReady.value) return Promise.resolve(false)
    return stopImpersonation({ reason: 'expired' })
  }

  /**
   * Pemulihan sesi saat aplikasi dimuat: lanjutkan impersonasi dari sessionStorage bila masih
   * berlaku. Mengembalikan true bila impersonasi dilanjutkan.
   */
  async function resumeImpersonation() {
    const record = readImpersonationRecord()
    if (!record) return false
    const expired = expiresInMs(record.expiresAt) <= 0
    if (expired || !record.accessToken || !storage.get(REFRESH_TOKEN_KEY)) {
      removeImpersonationRecord()
      if (expired) impersonationNotice.value = { reason: 'expired', at: Date.now() }
      return false
    }
    const { accessToken: token, ...info } = record
    accessToken.value = token
    impersonation.value = info
    impersonationReady.value = false
    try {
      applyImpersonatedMe(await authApi.fetchMe())
      await loadAccess()
    } catch {
      impersonation.value = null
      accessToken.value = null
      removeImpersonationRecord()
      impersonationNotice.value = { reason: 'expired', at: Date.now() }
      return false
    }
    impersonationReady.value = true
    scheduleExpiry()
    return true
  }

  async function changePassword(payload) {
    await authApi.changePassword(payload)
    if (user.value) user.value = { ...user.value, mustChangePassword: false }
  }

  return {
    user,
    accessToken,
    activeRole,
    roles,
    menus,
    permissions,
    initialized,
    roleChangedNotice,
    impersonation,
    impersonationReady,
    impersonationNotice,
    isAuthenticated,
    isImpersonating,
    role,
    isPlatformUser,
    hasMultipleRoles,
    mustChangePassword,
    can,
    homeRoute,
    login,
    startSession,
    logout,
    refresh,
    loadSession,
    loadAccess,
    switchRole,
    changePassword,
    clearSession,
    startImpersonation,
    impersonate,
    stopImpersonation,
    handleTokenRejected,
  }
})
