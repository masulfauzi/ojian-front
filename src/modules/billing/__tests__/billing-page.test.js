import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { createMemoryHistory, createRouter } from 'vue-router'
import { ApiError } from '@/shared/api/errors'
import { http } from '@/shared/api/http'
import { seriousViolations } from '@/shared/testing/axe'
import * as downloads from '@/shared/utils/download'
import { useAuthStore } from '@/modules/auth'
import {
  downloadInvoicePdf,
  getInvoice,
  listEventInvoices,
  listInvoices,
  requestSubscription,
  toProductStatus,
} from '../api/billing.api'
import InvoiceList from '../components/InvoiceList.vue'
import ProductCard from '../components/ProductCard.vue'
import SubscribeDialog from '../components/SubscribeDialog.vue'
import routes from '../routes'
import { useProductStore } from '../stores/product.store'
import {
  isOverdue,
  lastValidDate,
  ownDate,
  semesterEntitlement,
  subscriptionBill,
} from '../utils/subscription'
import BillingPage from '../views/BillingPage.vue'
import InvoiceDetailPage from '../views/InvoiceDetailPage.vue'

const toast = { add: vi.fn() }
vi.mock('primevue/usetoast', () => ({ useToast: () => toast }))

const NOW = new Date('2026-12-01T03:00:00Z')
const PLAN = {
  admin: {
    id: 'p1',
    product: 'admin',
    name: 'Administrasi',
    price: 750000,
    limits: { quantity: 'flat' },
  },
  learning: {
    id: 'p2',
    product: 'learning',
    name: 'Pembelajaran',
    price: 4000,
    limits: { quantity: 'active_students', min_quantity: 100 },
  },
  exam: {
    id: 'p3',
    product: 'exam',
    name: 'Ujian',
    price: 2000,
    limits: { quantity: 'participants' },
  },
}
const PRODUCTS = [
  { product: 'core', active: true, state: 'free' },
  { product: 'admin', active: false, state: 'none', plan: PLAN.admin },
  { product: 'learning', active: false, state: 'expired', plan: PLAN.learning },
  {
    product: 'exam',
    active: true,
    state: 'per_event',
    exam_trial_available: true,
    exam_trial_max_participants: 50,
    plan: PLAN.exam,
  },
]
const YEAR = {
  id: 'y1',
  name: '2026/2027',
  start_date: '2026-07-13',
  end_date: '2027-06-19',
  semesters: [
    {
      id: 'sem1',
      academic_year_id: 'y1',
      term: 1,
      term_name: 'Ganjil',
      start_date: '2026-07-13',
      end_date: '2026-12-19',
      is_active: true,
    },
  ],
}
const INVOICE = {
  id: 'i1',
  school_name: 'SMA 1',
  number: 'INV/2026/12/0001',
  kind: 'subscription',
  ref_id: 'e1',
  quantity: 412,
  unit_price: 4000,
  amount: 1648000,
  status: 'unpaid',
  issued_at: '2026-12-01T08:00:00+07:00',
  due_at: '2026-12-15T08:00:00+07:00',
  paid_at: null,
  void_reason: null,
  items: [
    {
      description: 'Pembelajaran semester Ganjil',
      quantity: 412,
      unit_price: 4000,
      amount: 1648000,
    },
  ],
}
// Sengaja berbeda dari nilai bawaan backend: halaman tidak boleh punya rekening cadangan.
const INSTRUCTIONS = {
  bank_name: 'BANK UJI',
  account_number: '9876-54-321',
  account_holder: 'Yayasan Uji',
  confirmation_contact: '0899-0000-1111',
  confirmation_email: 'bayar@uji.test',
  notes: 'Cantumkan nomor invoice.',
}

let api
let get
let post
let wrapper

function login(permissions = {}) {
  const auth = useAuthStore()
  const full = { view: true, create: true, update: true, delete: true }
  auth.accessToken = 'tok'
  auth.user = { id: 'u1', name: 'Budi', school: { id: 's1', name: 'SMA 1' } }
  auth.permissions = {
    billing: { view: true, create: true, update: false, delete: false },
    academic_years: full,
    students: full,
    exam_events: full,
    ...permissions,
  }
}

const Blank = { template: '<div />' }
async function render(component, path, props) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/billing', name: 'billing', component: Blank },
      { path: '/billing/invoices/:id', name: 'invoice-detail', component: Blank },
      { path: '/exam-events', name: 'exam-events', component: Blank },
      { path: '/exam-events/:id', name: 'exam-event-detail', component: Blank },
    ],
  })
  await router.push(path)
  wrapper = mount(component, {
    props,
    attachTo: document.body,
    global: {
      plugins: [router, PrimeVue],
      stubs: { teleport: true, transition: false },
    },
  })
  await flushPromises()
  return { wrapper, router }
}
const byId = (id) => wrapper.find(`[data-testid="${id}"]`)
const card = (product) => wrapper.find(`[data-testid="product-card-${product}"]`)
const calls = (url) => get.mock.calls.filter(([u]) => u === url)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  setActivePinia(createPinia())
  toast.add.mockClear()
  // PrimeVue (Select, Paginator) membaca matchMedia.
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  api = {
    '/billing/products': { data: PRODUCTS },
    '/billing/invoices': {
      data: [INVOICE],
      meta: { page: 1, limit: 10, total: 25, total_pages: 3 },
    },
    '/billing/invoices/i1': { data: INVOICE },
    '/billing/entitlements': { data: [], meta: { total: 0, total_pages: 0 } },
    '/billing/payment-instructions': { data: INSTRUCTIONS },
    '/academic-years': { data: [YEAR], meta: { total: 1, total_pages: 1 } },
    '/students': { data: [], meta: { total: 412, total_pages: 412 } },
  }
  get = vi.spyOn(http, 'get').mockImplementation(async (url) => {
    const body = api[url]
    if (body instanceof Error) throw body
    if (!body) throw new Error(`GET tak terduga: ${url}`)
    return { data: body, headers: {} }
  })
  post = vi.spyOn(http, 'post')
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.useRealTimers()
})

describe('util langganan', () => {
  it('tanggal mengikuti zona sekolah; batas akhir eksklusif', () => {
    expect(ownDate('2026-12-20T00:00:00+09:00')).toBe('2026-12-20')
    expect(ownDate('2026-12-19T15:00:00Z')).toBe('2026-12-19')
    expect(lastValidDate('2026-12-20T00:00:00+07:00')).toBe('2026-12-19')
    expect(ownDate(null)).toBeNull()
  })

  it('subscriptionBill: tarif tetap, per siswa, minimum, jumlah tidak diketahui', () => {
    expect(subscriptionBill(PLAN.admin)).toMatchObject({ quantity: 1, total: 750000 })
    expect(subscriptionBill(PLAN.learning, 412)).toMatchObject({
      quantity: 412,
      total: 1648000,
      minimumApplied: false,
    })
    expect(subscriptionBill(PLAN.learning, 100).minimumApplied).toBe(false)
    expect(subscriptionBill(PLAN.learning, 99)).toMatchObject({
      quantity: 100,
      total: 400000,
      minimumApplied: true,
    })
    expect(subscriptionBill(PLAN.learning, null)).toMatchObject({ quantity: null, total: null })
  })

  it('semesterEntitlement mencocokkan produk dan semester', () => {
    const paid = { product: 'admin', semesterId: 'sem1' }
    const list = [{ product: 'learning', semesterId: null }, paid]
    expect(semesterEntitlement(list, 'admin', { id: 'sem1' })).toBe(paid)
    expect(semesterEntitlement(list, 'admin', { id: 'sem2' })).toBeNull()
    expect(semesterEntitlement(list, 'learning', { id: 'sem1' })).toBeNull()
    expect(semesterEntitlement(list, 'admin', null)).toBeNull()
  })

  it('lewat jatuh tempo hanya untuk invoice belum dibayar', () => {
    const now = Date.parse('2026-12-16T00:00:00Z')
    expect(isOverdue({ status: 'unpaid', dueAt: INVOICE.due_at }, now)).toBe(true)
    expect(isOverdue({ status: 'paid', dueAt: INVOICE.due_at }, now)).toBe(false)
    expect(isOverdue({ status: 'unpaid', dueAt: INVOICE.due_at }, NOW.getTime())).toBe(false)
  })
})

describe('billing.api', () => {
  it('route sama dengan path menu backend dan butuh hak lihat', () => {
    expect(routes[0]).toMatchObject({ path: '/billing', meta: { menuCode: 'billing' } })
    expect(routes[1].meta.menuCode).toBe('billing')
  })

  it('langganan mengirim product dan semester_id', async () => {
    post.mockResolvedValue({
      data: { data: { entitlement: { id: 'e1', status: 'pending' }, invoice: INVOICE } },
    })
    const result = await requestSubscription({ product: 'learning', semesterId: 'sem1' })
    expect(post).toHaveBeenCalledWith('/billing/subscriptions', {
      product: 'learning',
      semester_id: 'sem1',
    })
    expect(result.entitlement.status).toBe('pending')
    expect(result.invoice).toMatchObject({ id: 'i1', amount: 1648000 })
  })

  it('filter daftar hanya dikirim bila terisi', async () => {
    const { items, meta } = await listInvoices({ status: 'paid', kind: 'exam_event', page: 2 })
    expect(get).toHaveBeenCalledWith('/billing/invoices', {
      params: { page: 2, limit: 10, status: 'paid', kind: 'exam_event' },
    })
    expect(items[0].items[0]).toMatchObject({ quantity: 412, unitPrice: 4000 })
    expect(meta.total).toBe(25)
  })

  it('invoice event memakai exam_event_id dan membaca semua halaman', async () => {
    api['/billing/invoices'] = { data: [INVOICE], meta: { total: 2, total_pages: 2 } }
    expect(await listEventInvoices('ev1', { schoolId: 's1' })).toHaveLength(2)
    expect(calls('/billing/invoices').map(([, o]) => o.params)).toEqual([
      { page: 1, limit: 100, school_id: 's1', exam_event_id: 'ev1' },
      { page: 2, limit: 100, school_id: 's1', exam_event_id: 'ev1' },
    ])
  })

  it('PDF diunduh sebagai blob; nama dari header atau nomor invoice', async () => {
    const blob = new Blob(['%PDF'])
    get.mockResolvedValueOnce({ data: blob, headers: {} })
    const invoice = { id: 'i1', number: INVOICE.number }
    expect(await downloadInvoicePdf(invoice)).toEqual({ blob, filename: 'INV-2026-12-0001.pdf' })
    expect(get).toHaveBeenCalledWith(
      '/billing/invoices/i1/pdf',
      expect.objectContaining({ responseType: 'blob' }),
    )
    get.mockResolvedValueOnce({
      data: blob,
      headers: { 'content-disposition': 'attachment; filename="dari-server.pdf"' },
    })
    expect((await downloadInvoicePdf(invoice)).filename).toBe('dari-server.pdf')
  })

  it('error PDF: pesan backend dibaca dari blob', async () => {
    const data = new Blob([JSON.stringify({ message: 'Invoice tidak ditemukan' })])
    get.mockRejectedValueOnce(
      new ApiError({ status: 404, message: 'x', cause: { response: { data } } }),
    )
    await expect(downloadInvoicePdf({ id: 'i1', number: 'A' })).rejects.toThrow(
      'Invoice tidak ditemukan',
    )
  })

  it('detail invoice', async () => {
    expect(await getInvoice('i1')).toMatchObject({ number: 'INV/2026/12/0001', status: 'unpaid' })
  })
})

describe('ProductCard', () => {
  const semester = { id: 'sem1', label: '2026/2027 Ganjil (aktif)' }
  const renderCard = (data, props = {}) =>
    render(ProductCard, '/billing', {
      status: toProductStatus(data),
      semester,
      canSubscribe: true,
      canOpenEvents: true,
      ...props,
    })
  const entitlement = (extra) => ({ id: 'e1', semester_label: 'Ganjil 2026/2027', ...extra })

  it.each([
    ['none', { active: false }, 'Belum berlangganan', 'Belum pernah berlangganan'],
    ['expired', { active: false }, 'Berakhir', 'Data hanya dapat dilihat'],
    [
      'trial',
      { active: true, current: entitlement({ valid_until: '2026-12-11T10:00:00+07:00' }) },
      'Uji coba',
      'sampai 11 Desember 2026 (sisa 10 hari)',
    ],
    [
      'grace',
      { active: true, grace_until: '2026-12-06T00:00:00+07:00' },
      'Masa tenggang',
      'sampai 5 Desember 2026 (sisa 5 hari)',
    ],
  ])('state %s: label, masa berlaku, dan bisa berlangganan', async (state, extra, label, text) => {
    await renderCard({ product: 'learning', state, plan: PLAN.learning, ...extra })
    expect(byId('product-state').text()).toBe(label)
    expect(byId('product-validity').text()).toContain(text)
    expect(byId('product-price').text()).toContain('Rp4.000 per siswa aktif per semester')
    expect(byId('product-price').text()).toContain('minimal 100 siswa')
    await byId('product-subscribe').trigger('click')
    expect(wrapper.emitted('subscribe')).toHaveLength(1)
  })

  it('aktif untuk semester ini: tanggal terakhir berlaku, tanpa tombol langganan', async () => {
    await renderCard(
      {
        product: 'admin',
        active: true,
        state: 'active',
        plan: PLAN.admin,
        valid_until: '2026-12-19T17:00:00Z',
        current: entitlement({ semester_id: 'sem1', valid_until: '2026-12-20T00:00:00+07:00' }),
      },
      { subscription: { semesterId: 'sem1' } },
    )
    expect(byId('product-validity').text()).toContain('Berlaku sampai 19 Desember 2026')
    expect(byId('product-validity').text()).toContain('Semester Ganjil 2026/2027')
    expect(byId('product-subscribe').exists()).toBe(false)
  })

  it('langganan semester lain masih berlaku: semester ini tetap bisa diajukan', async () => {
    await renderCard({
      product: 'admin',
      active: true,
      state: 'active',
      plan: PLAN.admin,
      current: entitlement({ semester_id: 'lama', valid_until: '2026-12-20T00:00:00+07:00' }),
    })
    expect(byId('product-subscribe').exists()).toBe(true)
  })

  it('menunggu pembayaran: tombol ke invoice, bukan langganan baru', async () => {
    const { router } = await renderCard({
      product: 'admin',
      active: false,
      state: 'none',
      plan: PLAN.admin,
      pending: entitlement({ status: 'pending', invoice_id: 'i1' }),
    })
    expect(byId('product-pending').text()).toContain('menunggu pembayaran')
    expect(byId('product-subscribe').exists()).toBe(false)
    await byId('product-invoice').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/billing/invoices/i1')
  })

  it('tanpa hak create: tanpa tombol; tanpa semester aktif atau paket: tombol nonaktif', async () => {
    const data = { product: 'admin', active: false, state: 'none', plan: PLAN.admin }
    await renderCard(data, { canSubscribe: false })
    expect(byId('product-subscribe').exists()).toBe(false)
    wrapper.unmount()
    await renderCard(data, { semester: null })
    expect(byId('product-subscribe').element.disabled).toBe(true)
    expect(byId('product-blocked').text()).toContain('Aktifkan semester')
    wrapper.unmount()
    await renderCard({ ...data, plan: undefined })
    expect(byId('product-blocked').text()).toContain('Belum ada paket')
  })

  it('ujian: per event, jatah gratis, tautan ke event ujian', async () => {
    const { router } = await renderCard(PRODUCTS[3])
    expect(wrapper.text()).toContain('ditagih per event')
    expect(byId('product-price').text()).toBe('Rp2.000 per peserta')
    expect(byId('product-exam-trial').text()).toContain('50 peserta')
    expect(byId('product-subscribe').exists()).toBe(false)
    await byId('product-events').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/exam-events')
  })
})

describe('SubscribeDialog', () => {
  const semester = { id: 'sem1', label: 'Ganjil', startDate: '2026-07-13', endDate: '2026-12-19' }
  const open = (product) =>
    render(SubscribeDialog, '/billing', {
      visible: true,
      semester,
      status: toProductStatus(PRODUCTS.find((p) => p.product === product)),
    })

  it('per siswa: kuantitas × harga = total dari siswa aktif', async () => {
    await open('learning')
    expect(calls('/students')[0][1].params).toEqual({ page: 1, limit: 1, status: 'active' })
    expect(byId('subscribe-quantity').text()).toBe('412 siswa')
    expect(byId('subscribe-total').text()).toBe('412 × Rp4.000 = Rp1.648.000')
    expect(byId('subscribe-minimum').exists()).toBe(false)
  })

  it('di bawah minimum: ditagih minimum dengan penjelasan', async () => {
    api['/students'].meta.total = 30
    await open('learning')
    expect(byId('subscribe-quantity').text()).toBe('30 siswa')
    expect(byId('subscribe-total').text()).toBe('100 × Rp4.000 = Rp400.000')
    expect(byId('subscribe-minimum').text()).toContain('minimal 100 siswa')
  })

  it('tarif tetap: tidak membaca data siswa', async () => {
    await open('admin')
    expect(byId('subscribe-total').text()).toBe('1 × Rp750.000 = Rp750.000')
    expect(calls('/students')).toHaveLength(0)
  })

  it('jumlah siswa tidak dapat dibaca: total tidak ditampilkan', async () => {
    api['/students'] = new ApiError({ status: 403, message: 'ditolak' })
    await open('learning')
    expect(byId('subscribe-total').exists()).toBe(false)
    expect(byId('subscribe-unknown').exists()).toBe(true)
  })

  it('konfirmasi mengirim payload sekali; error backend ditampilkan', async () => {
    await open('admin')
    expect(post).not.toHaveBeenCalled()
    post.mockRejectedValueOnce(new ApiError({ status: 409, message: 'Sudah ada langganan' }))
    await byId('subscribe-confirm').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Sudah ada langganan')
    expect(wrapper.emitted('subscribed')).toBeUndefined()

    post.mockResolvedValueOnce({ data: { data: { entitlement: null, invoice: INVOICE } } })
    await byId('subscribe-confirm').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenLastCalledWith('/billing/subscriptions', {
      product: 'admin',
      semester_id: 'sem1',
    })
    expect(wrapper.emitted('subscribed')[0][0].invoice.id).toBe('i1')
  })
})

describe('BillingPage', () => {
  it('menyegarkan store saat dibuka, menampilkan kartu dan invoice sesuai filter URL', async () => {
    login()
    await render(BillingPage, '/billing?status=unpaid&kind=subscription&page=2')
    expect(calls('/billing/products')).toHaveLength(1)
    expect(card('admin').exists() && card('learning').exists() && card('exam').exists()).toBe(true)
    expect(card('core').exists()).toBe(false)
    expect(calls('/billing/invoices')[0][1].params).toEqual({
      page: 2,
      limit: 10,
      status: 'unpaid',
      kind: 'subscription',
    })
    expect(byId('invoice-list').text()).toContain('INV/2026/12/0001')
    expect(byId('invoice-list').text()).toContain('Rp1.648.000')
  })

  it('filter dan halaman ditulis ke URL lalu daftar dimuat ulang', async () => {
    login()
    const { router } = await render(BillingPage, '/billing?page=3')
    const list = wrapper.findComponent(InvoiceList)
    list.vm.$emit('update', { status: 'paid', page: 1 })
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ status: 'paid' })
    expect(calls('/billing/invoices').at(-1)[1].params).toEqual({
      page: 1,
      limit: 10,
      status: 'paid',
    })
  })

  it('kembali ke tab menyegarkan status produk dan invoice', async () => {
    login()
    await render(BillingPage, '/billing')
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(calls('/billing/products')).toHaveLength(2)
    expect(calls('/billing/invoices')).toHaveLength(2)
  })

  it('berlangganan: store disegarkan lalu pindah ke invoice', async () => {
    login()
    const { router } = await render(BillingPage, '/billing')
    post.mockResolvedValue({ data: { data: { entitlement: { id: 'e1' }, invoice: INVOICE } } })
    await card('admin').find('[data-testid="product-subscribe"]').trigger('click')
    await flushPromises()
    await byId('subscribe-confirm').trigger('click')
    await flushPromises()
    expect(calls('/billing/products')).toHaveLength(2)
    expect(router.currentRoute.value.fullPath).toBe('/billing/invoices/i1')
  })

  it('sudah lunas tetapi trial berakhir lebih lambat: tidak menawarkan langganan lagi', async () => {
    login()
    api['/billing/products'] = {
      data: [
        {
          product: 'learning',
          active: true,
          state: 'trial',
          plan: PLAN.learning,
          current: { id: 't', source: 'trial', valid_until: '2026-12-31T10:00:00+07:00' },
        },
      ],
    }
    api['/billing/entitlements'].data = [
      {
        id: 'e1',
        product: 'learning',
        status: 'active',
        source: 'payment',
        semester_id: 'sem1',
        semester_label: 'Ganjil 2026/2027',
        valid_until: '2026-12-20T00:00:00+07:00',
      },
    ]
    await render(BillingPage, '/billing')
    expect(card('learning').find('[data-testid="product-subscribe"]').exists()).toBe(false)
    expect(byId('product-subscription').text()).toContain(
      'Langganan semester Ganjil 2026/2027 sudah aktif sampai 19 Desember 2026',
    )
  })

  it('hanya hak lihat: tanpa tombol berlangganan', async () => {
    login({ billing: { view: true, create: false, update: false, delete: false } })
    await render(BillingPage, '/billing')
    expect(card('admin').exists()).toBe(true)
    expect(byId('product-subscribe').exists()).toBe(false)
  })

  it('status produk gagal dimuat: pesan dan coba lagi, bukan kartu "aktif"', async () => {
    login()
    api['/billing/products'] = new ApiError({ status: 500, message: 'Kesalahan server' })
    await render(BillingPage, '/billing')
    expect(byId('product-error').text()).toContain('Kesalahan server')
    expect(card('admin').exists()).toBe(false)
  })

  it('pengguna platform: status sekolah terpilih, tanpa tombol berlangganan', async () => {
    login()
    useAuthStore().user = { id: 'u0', name: 'Super', school: null }
    api['/schools'] = { data: [], meta: {} }
    await render(BillingPage, '/billing?school_id=s9')
    expect(calls('/billing/products')[0][1].params).toEqual({ school_id: 's9' })
    expect(calls('/billing/invoices')[0][1].params.school_id).toBe('s9')
    expect(card('admin').exists()).toBe(true)
    expect(byId('product-subscribe').exists()).toBe(false)
  })
})

describe('InvoiceDetailPage', () => {
  const open = async (extra = {}) => {
    login()
    api['/billing/invoices/i1'] = { data: { ...INVOICE, ...extra } }
    return render(InvoiceDetailPage, '/billing/invoices/i1')
  }

  it('belum dibayar: rincian, jatuh tempo, dan instruksi pembayaran dari backend', async () => {
    await open()
    expect(byId('invoice-status').text()).toBe('Belum dibayar')
    expect(byId('invoice-due').text()).toBe('15 Desember 2026')
    expect(byId('invoice-paid').exists()).toBe(false)
    expect(byId('invoice-items').text()).toContain('Pembelajaran semester Ganjil')
    expect(byId('invoice-total').text()).toBe('Rp1.648.000')
    expect(byId('payment-bank').text()).toBe('BANK UJI')
    expect(byId('payment-account').text()).toBe('9876-54-321')
    expect(byId('payment-holder').text()).toBe('Yayasan Uji')
    expect(byId('payment-contact').text()).toBe('0899-0000-1111')
    expect(byId('payment-email').text()).toBe('bayar@uji.test')
    expect(byId('payment-notes').text()).toBe('Cantumkan nomor invoice.')
  })

  it('tombol salin menyalin nomor rekening', async () => {
    const writeText = vi.fn().mockResolvedValue()
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    await open()
    await byId('payment-copy').trigger('click')
    await flushPromises()
    vi.unstubAllGlobals()
    expect(writeText).toHaveBeenCalledWith('9876-54-321')
  })

  it('instruksi belum diatur: pesan backend, tanpa rekening cadangan', async () => {
    api['/billing/payment-instructions'] = new ApiError({
      status: 404,
      message: 'Instruksi pembayaran belum diatur',
    })
    await open()
    expect(byId('payment-error').text()).toContain('Instruksi pembayaran belum diatur')
    expect(byId('payment-account').exists()).toBe(false)
  })

  it('lunas: tanggal bayar, tanpa instruksi pembayaran', async () => {
    await open({ status: 'paid', paid_at: '2026-12-03T10:00:00+07:00', provider_ref: 'TRF-1' })
    expect(byId('invoice-status').text()).toBe('Lunas')
    expect(byId('invoice-paid').text()).toBe('3 Desember 2026')
    expect(wrapper.text()).toContain('TRF-1')
    expect(byId('payment-instructions').exists()).toBe(false)
    expect(calls('/billing/payment-instructions')).toHaveLength(0)
  })

  it('dibatalkan: alasan tampil', async () => {
    await open({ status: 'void', voided_at: '2026-12-04T10:00:00+07:00', void_reason: 'Salah' })
    expect(byId('invoice-void').text()).toContain('Salah')
    expect(byId('payment-instructions').exists()).toBe(false)
  })

  it('kembali ke tab setelah dilunasi: invoice dan status produk disegarkan', async () => {
    await open()
    const refresh = vi.spyOn(useProductStore(), 'refresh').mockResolvedValue()
    api['/billing/invoices/i1'] = {
      data: { ...INVOICE, status: 'paid', paid_at: '2026-12-03T10:00:00+07:00' },
    }
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(byId('invoice-status').text()).toBe('Lunas')
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('unduh PDF menyimpan blob dengan nama invoice', async () => {
    const save = vi.spyOn(downloads, 'downloadBlob').mockImplementation(() => {})
    const blob = new Blob(['%PDF'])
    api['/billing/invoices/i1/pdf'] = blob
    await open()
    await byId('invoice-pdf').trigger('click')
    await flushPromises()
    expect(save).toHaveBeenCalledWith(blob, 'INV-2026-12-0001.pdf')
  })

  it('invoice event: tautan ke event', async () => {
    const { router } = await open({ kind: 'exam_event', ref_id: 'ev1' })
    await byId('invoice-event').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/exam-events/ev1')
  })
})

describe('aksesibilitas (axe)', () => {
  it('halaman tagihan dan detail invoice tanpa pelanggaran serius', async () => {
    await render(BillingPage, '/billing')
    expect(await seriousViolations(document.body)).toEqual([])
    wrapper.unmount()
    await render(InvoiceDetailPage, '/billing/invoices/i1', { id: 'i1' })
    expect(await seriousViolations(document.body)).toEqual([])
  })
})
