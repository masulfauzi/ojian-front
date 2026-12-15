import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { useAuthStore } from '@/modules/auth'
import * as billingApi from '../api/billing.api'
import { toProductStatus } from '../api/billing.api'
import { daysUntil, statusesFromMenus, useProductStore } from '../stores/product.store'
import { useProductGuard } from '../composables/useProductGuard'
import ProductLockedBanner from '../components/ProductLockedBanner.vue'
import SubscriptionBanner from '../components/SubscriptionBanner.vue'

vi.mock('../api/billing.api', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, fetchProducts: vi.fn() }
})

const push = vi.fn()
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))

const NOW = new Date('2026-12-15T00:00:00Z')
const inDays = (n) => new Date(NOW.getTime() + n * 86400000).toISOString()

const API_PRODUCTS = [
  { product: 'core', active: true, state: 'free' },
  {
    product: 'admin',
    active: false,
    state: 'expired',
    valid_until: null,
    grace_until: null,
  },
  {
    product: 'learning',
    active: true,
    state: 'trial',
    valid_until: inDays(10),
    current: {
      id: 'e1',
      product: 'learning',
      status: 'active',
      source: 'trial',
      valid_from: inDays(-20),
      valid_until: inDays(10),
    },
  },
  {
    product: 'exam',
    active: true,
    state: 'per_event',
    exam_trial_available: true,
    exam_trial_max_participants: 50,
    plan: {
      id: 'p1',
      product: 'exam',
      code: 'exam',
      name: 'Ujian',
      billing_mode: 'per_participant',
      price: 2500,
    },
  },
]

const full = { view: true, create: true, update: true, delete: true }

function loginAs({
  school = { id: 's1', code: 'sma1', name: 'SMA 1' },
  permissions = {},
  menus = [],
} = {}) {
  const auth = useAuthStore()
  auth.accessToken = 'tok'
  auth.user = { id: 'u1', name: 'Budi', school }
  auth.activeRole = { id: 'r1', code: 'school_admin', name: 'Admin' }
  auth.roles = [auth.activeRole]
  auth.permissions = permissions
  auth.menus = menus
  auth.initialized = true
  return auth
}

describe('billing: pemetaan & util', () => {
  it('toProductStatus memetakan ProductStatusResponse', () => {
    const exam = toProductStatus(API_PRODUCTS[3])
    expect(exam).toMatchObject({
      product: 'exam',
      active: true,
      state: 'per_event',
      examTrialAvailable: true,
      examTrialMaxParticipants: 50,
      plan: { billingMode: 'per_participant', price: 2500 },
    })
    const learning = toProductStatus(API_PRODUCTS[2])
    expect(learning.current).toMatchObject({ source: 'trial', status: 'active' })
    expect(learning.pending).toBeNull()
  })

  it('daysUntil membulatkan ke atas, minimal 0', () => {
    const now = NOW.getTime()
    expect(daysUntil(inDays(10), now)).toBe(10)
    expect(daysUntil(new Date(now + 3600_000).toISOString(), now)).toBe(1)
    expect(daysUntil(inDays(-2), now)).toBe(0)
    expect(daysUntil(null, now)).toBeNull()
  })

  it('statusesFromMenus: produk dengan menu terkunci tidak aktif', () => {
    const result = statusesFromMenus([
      {
        type: 'group',
        product: 'learning',
        locked: true,
        children: [{ type: 'page', product: 'learning', locked: true, children: [] }],
      },
      { type: 'page', product: 'exam', locked: false, children: [] },
    ])
    expect(result.learning.active).toBe(false)
    expect(result.exam.active).toBe(true)
    expect(result.admin.active).toBe(true)
  })
})

describe('product store', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    setActivePinia(createPinia())
    vi.clearAllMocks()
    billingApi.fetchProducts.mockResolvedValue(API_PRODUCTS.map(toProductStatus))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('pengguna sekolah dengan hak billing: dimuat dari API', async () => {
    loginAs({ permissions: { billing: full } })
    const store = useProductStore()

    await store.load()

    expect(billingApi.fetchProducts).toHaveBeenCalledTimes(1)
    expect(store.source).toBe('api')
    expect(store.isActive('admin')).toBe(false)
    expect(store.isActive('learning')).toBe(true)
    expect(store.isActive('core')).toBe(true)
    expect(store.status('learning').state).toBe('trial')
    expect(store.examTrial).toEqual({ maxParticipants: 50 })
  })

  it('notices: trial dengan sisa hari, langganan ≤ 14 hari, masa tenggang', async () => {
    billingApi.fetchProducts.mockResolvedValue(
      [
        {
          product: 'admin',
          active: true,
          state: 'active',
          valid_until: inDays(14),
          pending: { id: 'x', status: 'pending', source: 'payment' },
        },
        { product: 'learning', active: true, state: 'trial', valid_until: inDays(10) },
        { product: 'exam', active: true, state: 'per_event' },
      ].map(toProductStatus),
    )
    loginAs({ permissions: { billing: full } })
    const store = useProductStore()
    await store.load()

    expect(store.notices).toEqual([
      expect.objectContaining({
        product: 'admin',
        kind: 'expiring',
        daysLeft: 14,
        hasPending: true,
      }),
      expect.objectContaining({ product: 'learning', kind: 'trial', daysLeft: 10 }),
    ])

    billingApi.fetchProducts.mockResolvedValue(
      [
        { product: 'admin', active: true, state: 'active', valid_until: inDays(40) },
        { product: 'learning', active: true, state: 'grace', grace_until: inDays(3) },
      ].map(toProductStatus),
    )
    await store.refresh()
    expect(store.notices).toEqual([
      expect.objectContaining({ product: 'learning', kind: 'grace', daysLeft: 3 }),
    ])
  })

  it('pengguna platform (tanpa sekolah): semua produk aktif tanpa request', async () => {
    loginAs({ school: null, permissions: { billing: full } })
    const store = useProductStore()
    await store.load()
    expect(billingApi.fetchProducts).not.toHaveBeenCalled()
    expect(store.source).toBe('platform')
    expect(['core', 'admin', 'learning', 'exam'].every(store.isActive)).toBe(true)
    expect(store.notices).toEqual([])
  })

  it('tanpa hak billing (guru): diturunkan dari gembok menu', async () => {
    loginAs({
      menus: [{ type: 'page', path: '/journals', product: 'learning', locked: true, children: [] }],
    })
    const store = useProductStore()
    await store.load()
    expect(billingApi.fetchProducts).not.toHaveBeenCalled()
    expect(store.source).toBe('menus')
    expect(store.isActive('learning')).toBe(false)
    expect(store.isActive('admin')).toBe(true)
  })

  it('API gagal: jatuh ke gembok menu dan error disimpan', async () => {
    billingApi.fetchProducts.mockRejectedValue(new Error('jaringan'))
    loginAs({
      permissions: { billing: full },
      menus: [{ type: 'page', product: 'admin', locked: true, children: [] }],
    })
    const store = useProductStore()
    await store.load()
    expect(store.source).toBe('menus')
    expect(store.error).toBeInstanceOf(Error)
    expect(store.isActive('admin')).toBe(false)
  })

  it('belum login: status dikosongkan; produk belum dimuat dianggap aktif', async () => {
    const store = useProductStore()
    await store.load()
    expect(store.loaded).toBe(false)
    expect(store.isActive('learning')).toBe(true)
  })

  it('hasil request lama diabaikan bila ada load baru', async () => {
    loginAs({ permissions: { billing: full } })
    let resolveFirst
    billingApi.fetchProducts
      .mockImplementationOnce(() => new Promise((r) => (resolveFirst = r)))
      .mockResolvedValueOnce([toProductStatus({ product: 'admin', active: true, state: 'active' })])
    const store = useProductStore()
    const first = store.load()
    await store.refresh()
    resolveFirst([toProductStatus({ product: 'admin', active: false, state: 'expired' })])
    await first
    expect(store.isActive('admin')).toBe(true)
  })
})

describe('useProductGuard', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    billingApi.fetchProducts.mockResolvedValue(API_PRODUCTS.map(toProductStatus))
    loginAs({ permissions: { billing: full } })
    await useProductStore().load()
  })

  it('produk tidak aktif: canWrite false dengan alasan', () => {
    const guard = useProductGuard('admin')
    expect(guard.active.value).toBe(false)
    expect(guard.canWrite.value).toBe(false)
    expect(guard.reason.value).toMatch(/Produk Administrasi belum aktif/)
    expect(guard.state.value).toBe('expired')
  })

  it('produk aktif / core: canWrite true tanpa alasan', () => {
    expect(useProductGuard('learning').canWrite.value).toBe(true)
    expect(useProductGuard('core').reason.value).toBeNull()
  })

  it('menerima ref dan bereaksi saat produk berganti', async () => {
    const product = ref('learning')
    const guard = useProductGuard(product)
    expect(guard.canWrite.value).toBe(true)
    product.value = 'admin'
    await nextTick()
    expect(guard.canWrite.value).toBe(false)
  })
})

describe('banner produk & langganan', () => {
  const stubs = { Message: { template: '<div class="msg"><slot /></div>' } }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    setActivePinia(createPinia())
    sessionStorage.clear()
    push.mockClear()
    billingApi.fetchProducts.mockResolvedValue(API_PRODUCTS.map(toProductStatus))
    loginAs({ permissions: { billing: full } })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('ProductLockedBanner tampil untuk produk tidak aktif dan tombol menuju /billing', async () => {
    await useProductStore().load()
    const locked = mount(ProductLockedBanner, { props: { product: 'admin' }, global: { stubs } })
    expect(locked.find('[data-testid="product-locked-banner"]').exists()).toBe(true)
    await locked.find('[data-testid="product-activate"]').trigger('click')
    expect(push).toHaveBeenCalledWith('/billing')

    const active = mount(ProductLockedBanner, { props: { product: 'learning' }, global: { stubs } })
    expect(active.find('[data-testid="product-locked-banner"]').exists()).toBe(false)
  })

  it('ProductLockedBanner tanpa hak billing: tanpa tombol, dengan petunjuk', async () => {
    await useProductStore().load()
    const wrapper = mount(ProductLockedBanner, {
      props: { product: 'admin', showAction: false },
      global: { stubs },
    })
    expect(wrapper.find('[data-testid="product-activate"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Hubungi admin sekolah')
  })

  it('SubscriptionBanner menampilkan sisa trial dan bisa ditutup per sesi', async () => {
    await useProductStore().load()
    const wrapper = mount(SubscriptionBanner, { global: { stubs } })
    expect(wrapper.text()).toContain(
      'Masa uji coba Pembelajaran berlaku sampai 24 Desember 2026 (sisa 10 hari)',
    )

    await wrapper.find('[data-testid="subscription-banner-close"]').trigger('click')
    expect(wrapper.find('[data-testid="subscription-banner"]').exists()).toBe(false)

    // Tetap tertutup saat komponen dibuat ulang (sesi yang sama).
    const again = mount(SubscriptionBanner, { global: { stubs } })
    expect(again.find('[data-testid="subscription-banner"]').exists()).toBe(false)
  })

  it('SubscriptionBanner: hari terakhir berlaku di zona sekolah, sama dengan kartu tagihan', async () => {
    // Batas eksklusif 20 Desember 00.00 WIT = 19 Desember 15.00 UTC; hari terakhir 19 Desember.
    billingApi.fetchProducts.mockResolvedValue(
      [
        {
          product: 'admin',
          active: true,
          state: 'active',
          valid_until: '2026-12-19T15:00:00Z',
          current: { id: 'e1', product: 'admin', valid_until: '2026-12-20T00:00:00+09:00' },
        },
        {
          product: 'learning',
          active: true,
          state: 'grace',
          grace_until: '2026-12-18T00:00:00+09:00',
        },
      ].map(toProductStatus),
    )
    await useProductStore().load()
    const text = mount(SubscriptionBanner, { global: { stubs } }).text()
    expect(text).toContain('Langganan Administrasi berlaku sampai 19 Desember 2026 (sisa 5 hari)')
    expect(text).toContain('Masa tenggang Pembelajaran berlaku sampai 17 Desember 2026')
  })
})
