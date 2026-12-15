import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AxiosError } from 'axios'
import { http, setApiErrorListener, setAuthHandlers } from '../http'
import {
  BILLING_PATH,
  errorSummary,
  PRODUCT_INACTIVE,
  reportApiError,
  resetErrorNotices,
} from '../errorCodes'
import { ApiError } from '../errors'
import { onNotice, resetNotices } from '@/shared/utils/notices'

const toastAdd = vi.fn()
vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: toastAdd }) }))

const { useNotify } = await import('@/shared/composables/useNotify')

const ok = (config, data = {}) => ({ data, status: 200, statusText: 'OK', headers: {}, config })

function fail(config, status, data = {}) {
  const response = { data, status, statusText: String(status), headers: {}, config }
  throw new AxiosError(`HTTP ${status}`, 'ERR_BAD_REQUEST', config, null, response)
}

const originalAdapter = http.defaults.adapter
const PRODUCT_MSG =
  'Produk Pembelajaran belum aktif atau masa langganan sudah habis; data hanya dapat dilihat.'

describe('penanganan error terpusat', () => {
  let notices

  beforeEach(() => {
    resetNotices()
    resetErrorNotices()
    toastAdd.mockClear()
    notices = []
    onNotice((n) => notices.push(n))
    setAuthHandlers({
      getAccessToken: () => 'tok',
      refreshTokens: vi.fn(),
      onUnauthorized: vi.fn(),
      canRefresh: () => true,
      onTokenRejected: vi.fn(),
    })
  })

  afterEach(() => {
    http.defaults.adapter = originalAdapter
    setApiErrorListener(null)
  })

  it('PRODUCT_INACTIVE → toast global dengan pesan backend dan tombol ke /billing', async () => {
    const listener = vi.fn()
    setApiErrorListener(listener)
    http.defaults.adapter = async (config) =>
      fail(config, 403, { success: false, code: PRODUCT_INACTIVE, message: PRODUCT_MSG })

    const error = await http.post('/journals', {}).catch((e) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error.code).toBe(PRODUCT_INACTIVE)
    expect(error.notified).toBe(true)
    expect(notices).toEqual([
      expect.objectContaining({
        code: PRODUCT_INACTIVE,
        severity: 'warn',
        detail: PRODUCT_MSG,
        action: expect.objectContaining({ to: BILLING_PATH }),
      }),
    ])
    expect(listener).toHaveBeenCalledWith(error, expect.any(Object))
  })

  it('kode sama berturut-turut hanya satu toast', async () => {
    http.defaults.adapter = async (config) =>
      fail(config, 403, { code: PRODUCT_INACTIVE, message: PRODUCT_MSG })
    await Promise.allSettled([http.post('/a'), http.post('/b'), http.delete('/c')])
    expect(notices).toHaveLength(1)
  })

  it('IMPERSONATION_FORBIDDEN juga ditampilkan terpusat', async () => {
    http.defaults.adapter = async (config) =>
      fail(config, 403, {
        code: 'IMPERSONATION_FORBIDDEN',
        message: 'Aksi ini tidak dapat dilakukan selama impersonasi',
      })
    const error = await http.post('/auth/change-password', {}).catch((e) => e)
    expect(error.notified).toBe(true)
    expect(notices[0]).toMatchObject({
      detail: 'Aksi ini tidak dapat dilakukan selama impersonasi',
    })
  })

  it('skipErrorNotice mematikan toast terpusat', async () => {
    http.defaults.adapter = async (config) =>
      fail(config, 403, { code: PRODUCT_INACTIVE, message: PRODUCT_MSG })
    const error = await http.post('/x', {}, { skipErrorNotice: true }).catch((e) => e)
    expect(error.notified).toBeUndefined()
    expect(notices).toHaveLength(0)
  })

  it('kode domain (EXAM_EVENT_NOT_ACTIVE) dan error validasi dibiarkan untuk view', async () => {
    http.defaults.adapter = async (config) =>
      fail(config, 422, { code: 'EXAM_EVENT_NOT_ACTIVE', message: 'Event ujian belum aktif' })
    const domain = await http.post('/schedules', {}).catch((e) => e)
    expect(domain.notified).toBeUndefined()
    expect(errorSummary(domain)).toBe('Event ujian tidak aktif')

    http.defaults.adapter = async (config) =>
      fail(config, 400, {
        message: 'Validasi gagal',
        errors: [{ field: 'name', message: 'wajib diisi' }],
      })
    const validation = await http.post('/users', {}).catch((e) => e)
    expect(validation.fieldErrors).toEqual({ name: 'wajib diisi' })
    expect(validation.notified).toBeUndefined()
    expect(notices).toHaveLength(0)
  })

  it('useNotify().error melewati error yang sudah ditampilkan terpusat', () => {
    const notify = useNotify()
    const handled = new ApiError({ status: 403, code: PRODUCT_INACTIVE, message: PRODUCT_MSG })
    reportApiError(handled)
    notify.error(handled)
    expect(toastAdd).not.toHaveBeenCalled()

    const domain = new ApiError({
      status: 422,
      code: 'PARTICIPANT_NOT_REGISTERED',
      message: 'Siswa belum terdaftar pada event',
    })
    notify.error(domain)
    expect(toastAdd).toHaveBeenLastCalledWith(
      expect.objectContaining({
        severity: 'warn',
        summary: 'Peserta belum terdaftar',
        detail: 'Siswa belum terdaftar pada event',
      }),
    )

    notify.error(new ApiError({ status: 500, message: 'Terjadi kesalahan pada server' }))
    expect(toastAdd).toHaveBeenLastCalledWith(
      expect.objectContaining({ severity: 'error', summary: 'Gagal' }),
    )
  })
})

describe('http client: token yang tidak boleh di-refresh (impersonasi)', () => {
  afterEach(() => {
    http.defaults.adapter = originalAdapter
    setAuthHandlers({ canRefresh: () => true, onTokenRejected: () => Promise.resolve() })
  })

  it('401 tidak memicu refresh; onTokenRejected dipanggil sekali dan request tidak diulang', async () => {
    let token = 'imp'
    const refreshTokens = vi.fn()
    const onUnauthorized = vi.fn()
    const onTokenRejected = vi.fn(async () => {
      token = 'platform'
    })
    setAuthHandlers({
      getAccessToken: () => token,
      refreshTokens,
      onUnauthorized,
      canRefresh: () => token !== 'imp',
      onTokenRejected,
    })
    http.defaults.adapter = vi.fn(async (config) =>
      config.headers.Authorization === 'Bearer platform'
        ? ok(config)
        : fail(config, 401, { message: 'Sesi impersonasi sudah dihentikan' }),
    )

    const results = await Promise.allSettled([http.get('/students'), http.get('/classes')])

    expect(results.every((r) => r.status === 'rejected')).toBe(true)
    expect(results[0].reason.status).toBe(401)
    expect(refreshTokens).not.toHaveBeenCalled()
    expect(onUnauthorized).not.toHaveBeenCalled()
    expect(onTokenRejected).toHaveBeenCalledTimes(1)
    // Tidak ada pengulangan dengan token platform.
    expect(http.defaults.adapter).toHaveBeenCalledTimes(2)
  })
})
