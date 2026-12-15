import axios from 'axios'
import { normalizeError } from './errors'
import { reportApiError } from './errorCodes'

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3004/api/v1'

// Titik pemasangan untuk auth. `shared` tidak boleh mengenal modul auth, jadi fungsi-fungsi ini
// diisi dari luar oleh `app/bootstrap.js`.
const authHandlers = {
  /** @returns {string|null} */
  getAccessToken: () => null,
  /** Memperbarui token. Harus melempar error bila gagal. */
  refreshTokens: () => Promise.reject(new Error('refreshTokens belum dipasang')),
  /** Dipanggil sekali ketika refresh gagal: bersihkan sesi dan arahkan ke login. */
  onUnauthorized: () => {},
  /**
   * Apakah token saat ini boleh diperbarui lewat refresh. False untuk token impersonasi
   * (tanpa refresh token): 401 tidak memicu refresh, melainkan `onTokenRejected`.
   */
  canRefresh: () => true,
  /** Dipanggil sekali ketika 401 diterima untuk token yang tidak boleh di-refresh. */
  onTokenRejected: () => Promise.resolve(),
}

export function setAuthHandlers(handlers = {}) {
  Object.assign(authHandlers, handlers)
}

// Pendengar setiap ApiError (setelah normalisasi), mis. untuk memuat ulang status produk saat
// PRODUCT_INACTIVE. Diisi dari `app/bootstrap.js`.
let apiErrorListener = () => {}

export function setApiErrorListener(listener) {
  apiErrorListener = typeof listener === 'function' ? listener : () => {}
}

/**
 * Opsi tambahan per request (di luar opsi axios):
 * - `skipAuth`: jangan kirim header Authorization.
 * - `skipAuthRefresh`: jangan coba refresh token saat response 401 (login, refresh).
 * - `skipErrorNotice`: jangan tampilkan toast terpusat untuk kode error global
 *   (mis. PRODUCT_INACTIVE); view menangani sendiri.
 */
export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15_000,
  headers: { Accept: 'application/json' },
})

http.interceptors.request.use((config) => {
  if (config.skipAuth) return config
  const token = authHandlers.getAccessToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  // Ingat token yang dipakai agar bisa tahu apakah token sudah diganti request lain.
  config._sentToken = token ?? null
  // Token impersonasi tidak boleh di-refresh; request ini juga tidak boleh diulang dengan token
  // lain (mis. token platform setelah impersonasi berakhir).
  config._noRefresh = Boolean(token) && !authHandlers.canRefresh()
  return config
})

// Satu promise refresh bersama: bila beberapa request gagal 401 bersamaan, hanya satu
// request refresh yang dikirim dan semuanya menunggu hasil yang sama.
let refreshPromise = null

let rejectedPromise = null

/** Satu penanganan bersama untuk 401 pada token yang tidak boleh di-refresh (impersonasi). */
function tokenRejectedOnce() {
  if (!rejectedPromise) {
    rejectedPromise = Promise.resolve()
      .then(() => authHandlers.onTokenRejected())
      .catch(() => {})
      .finally(() => {
        rejectedPromise = null
      })
  }
  return rejectedPromise
}

/** Normalisasi error, laporkan ke penanganan terpusat, lalu tolak promise. */
function rejectWith(error) {
  const apiError = normalizeError(error)
  const config = error?.config
  reportApiError(apiError, { silent: Boolean(config?.skipErrorNotice) })
  try {
    apiErrorListener(apiError, config)
  } catch {
    // Pendengar tidak boleh menggagalkan request.
  }
  return Promise.reject(apiError)
}

function refreshOnce() {
  if (!refreshPromise) {
    refreshPromise = Promise.resolve()
      .then(() => authHandlers.refreshTokens())
      .catch((error) => {
        // Sekali per kegagalan refresh, berapa pun request yang menunggu.
        authHandlers.onUnauthorized()
        throw error
      })
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

http.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config
    const canRefresh =
      error?.response?.status === 401 && config && !config.skipAuthRefresh && !config._retried

    if (!canRefresh) return rejectWith(error)

    config._retried = true

    // Token impersonasi tidak pernah di-refresh: kedaluwarsa/dihentikan → pulihkan sesi platform.
    if (config._noRefresh) {
      // Hanya bila token yang ditolak masih token aktif (bukan token lama yang sudah diganti).
      if (config._sentToken === authHandlers.getAccessToken()) await tokenRejectedOnce()
      return rejectWith(error)
    }

    // Token sudah diganti oleh refresh lain selama request ini berjalan: cukup ulangi.
    const currentToken = authHandlers.getAccessToken()
    const tokenChanged = currentToken && currentToken !== config._sentToken

    if (!tokenChanged) {
      try {
        await refreshOnce()
      } catch {
        return rejectWith(error)
      }
    }
    return http(config)
  },
)

/** Buka pembungkus `{ success, message, data }` dari backend. */
export const unwrap = (response) => response.data?.data

/** Untuk endpoint list: `{ items, meta: { page, limit, total, totalPages } }`. */
export function unwrapList(response) {
  const meta = response.data?.meta ?? {}
  return {
    items: response.data?.data ?? [],
    meta: {
      page: meta.page ?? 1,
      limit: meta.limit ?? 10,
      total: meta.total ?? 0,
      totalPages: meta.total_pages ?? 0,
    },
  }
}
