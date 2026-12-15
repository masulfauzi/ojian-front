import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { ApiError } from '@/shared/api/errors'
import { http } from '@/shared/api/http'
import { seriousViolations } from '@/shared/testing/axe'
import { ROLE_SCHOOL_ADMIN, useAuthStore } from '@/modules/auth'
import PlanFormDialog from '../components/PlanFormDialog.vue'
import routes from '../routes'

const toast = { add: vi.fn() }
vi.mock('primevue/usetoast', () => ({ useToast: () => toast }))
const asked = vi.fn()
vi.mock('primevue/useconfirm', () => ({
  useConfirm: () => ({
    require: (options) => {
      asked(options)
      options.accept()
    },
  }),
}))
// jsdom tidak punya canvas.
vi.mock('@/shared/components/BaseChart.vue', () => ({
  default: { props: ['data'], template: '<pre data-testid="chart">{{ data.datasets }}</pre>' },
}))

const SUMMARY = {
  id: 's1',
  code: '20100001',
  name: 'SMA Uji',
  education_level: 'SMA',
  is_active: true,
  created_at: '2026-12-01T08:00:00+07:00',
  products: [],
  trial: { status: 'none', ends_at: null, exam_trial_available: false },
  students: 3,
  teachers: 2,
  unpaid_invoices: 0,
  unpaid_total: 0,
}
const SCHOOL = {
  ...SUMMARY,
  timezone: 'Asia/Jakarta',
  entitlements: [],
  invoices: [],
  exam_events: { by_status: {}, recent: [] },
  usage: { year: 2026 },
}
const INVOICE = {
  id: 'i1',
  school_id: 's1',
  school_name: 'SMA Uji',
  number: 'INV/2026/12/0001',
  kind: 'subscription',
  ref_id: 'e1',
  quantity: 100,
  unit_price: 4000,
  amount: 400000,
  status: 'unpaid',
  issued_at: '2026-12-10T08:00:00+07:00',
  due_at: '2026-12-24T08:00:00+07:00',
  items: [{ description: 'Pembelajaran Ganjil', quantity: 100, unit_price: 4000, amount: 400000 }],
}
const PENDING = {
  id: 'e1',
  school_id: 's1',
  school_name: 'SMA Uji',
  product: 'learning',
  valid_from: '2026-07-13T00:00:00+07:00',
  valid_until: '2027-01-01T00:00:00+07:00',
  status: 'pending',
  source: 'payment',
}
const SEEDED = {
  bank_name: 'BANK CONTOH',
  account_number: '0000000000',
  account_holder: 'NAMA PEMILIK REKENING',
  confirmation_contact: '08xx-xxxx-xxxx',
  confirmation_email: null,
  notes: 'Placeholder — ubah di Konsol Platform',
  updated_at: '2026-12-14T08:00:00Z',
}
const DASHBOARD = {
  generated_at: '2026-12-15T03:00:00Z',
  schools: { total: 25, active: 24, inactive: 1, trial: 6 },
  paying: { admin: 10, learning: 8, exam: 12 },
  revenue: {
    month_start: '2026-12-01T00:00:00+07:00',
    semester_start: '2026-07-01T00:00:00+07:00',
    month: 2500000,
    semester: 18000000,
    month_by_product: { exam: 2500000 },
    semester_by_product: { admin: 8000000, exam: 10000000 },
  },
  unpaid: { count: 4, total: 1600000, overdue_count: 1, overdue_total: 400000 },
  exams: { active_now: 3, upcoming: 5, participants_next: 4200 },
  expiring: [{ ...PENDING, status: 'active' }],
}
const EVENT = {
  id: 'ev1',
  school_id: 's1',
  school_name: 'SMA Uji',
  name: 'PAS',
  category: 'final',
  status: 'active',
  starts_on: '2026-12-16',
  ends_on: '2026-12-17',
  participants: 640,
}
const CALENDAR = {
  from: '2026-12-01',
  to: '2026-12-31',
  timezone: 'Asia/Jakarta',
  events: [EVENT],
  days: [
    {
      date: '2026-12-16',
      schedules: 1,
      schools: 1,
      participants: 640,
      peak_concurrent: 640,
      peak_hour: '2026-12-16T07:00:00+07:00',
      hours: [{ hour: '2026-12-16T07:00:00+07:00', schedules: 1, participants: 640 }],
    },
  ],
  peak: { date: '2026-12-16', hour: '2026-12-16T07:00:00+07:00', participants: 640 },
}
const paged = (data) => ({ data, meta: { total: data.length, total_pages: 1 } })
const rupiah = (text) => text.replace(/Rp\s/g, 'Rp')

let api
let post
let put
let patch
let wrapper
let router
let auth

function login(rights = { view: true, create: true, update: true, delete: true }) {
  auth = useAuthStore()
  auth.accessToken = 'tok'
  auth.user = { id: 'p1', name: 'Pusat', school: null }
  auth.permissions = Object.fromEntries(
    [...new Set(routes.map((r) => r.meta.menuCode)), 'platform_audit_logs', 'users'].map((code) => [
      code,
      rights,
    ]),
  )
}

async function open(path) {
  await router.push(path)
  wrapper = mount(RouterView, {
    attachTo: document.body,
    global: {
      plugins: [router, PrimeVue],
      stubs: { teleport: true, transition: false },
      directives: { tooltip: {} },
    },
  })
  await flushPromises()
}
const byId = (id) => wrapper.find(`[data-testid="${id}"]`)
const click = async (id) => {
  await byId(id).trigger('click')
  await flushPromises()
}
const submit = async (selector, done) => {
  await wrapper.find(selector).trigger('submit')
  await vi.waitFor(async () => {
    await flushPromises()
    done()
  })
}
const note = async (text) => {
  await wrapper.find('#note-dialog-text').setValue(text)
  await click('note-confirm')
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-15T03:00:00Z'))
  setActivePinia(createPinia())
  localStorage.clear()
  sessionStorage.clear()
  toast.add.mockClear()
  asked.mockClear()
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      ...routes,
      {
        path: '/platform/audit-logs',
        name: 'platform-audit-logs',
        component: { template: '<p/>' },
      },
    ],
  })
  api = {
    '/platform/dashboard': { data: DASHBOARD },
    '/platform/schools': paged([SUMMARY]),
    '/platform/schools/s1': { data: SCHOOL },
    '/platform/payment-instructions': { data: SEEDED },
    '/platform/entitlements': paged([PENDING]),
    '/platform/exam-calendar': { data: CALENDAR },
    '/billing/invoices/i1': { data: INVOICE },
    '/schools': paged([SUMMARY]),
    '/roles': paged([{ id: 'r-admin', code: ROLE_SCHOOL_ADMIN, name: 'Admin', is_active: true }]),
    '/users': paged([{ id: 'u1', name: 'Admin Uji', username: 'uji', email: 'a@uji.id' }]),
  }
  vi.spyOn(http, 'get').mockImplementation(async (url) => {
    const body = api[url]
    if (body instanceof Error) throw body
    if (!body) throw new ApiError({ status: 404, message: `GET tak terduga: ${url}` })
    return { data: body, headers: {} }
  })
  post = vi.spyOn(http, 'post')
  put = vi.spyOn(http, 'put')
  patch = vi.spyOn(http, 'patch')
  login()
})
afterEach(() => {
  wrapper?.unmount()
  vi.useRealTimers()
})

describe('dasbor platform', () => {
  it('menampilkan angka, pendapatan per produk, dan langganan yang akan berakhir', async () => {
    await open('/platform/dashboard')
    expect(byId('dash-schools').text()).toMatch(/Semua sekolah25.*Aktif24.*Nonaktif1/)
    expect(byId('dash-paying').text()).toMatch(/Administrasi10.*Pembelajaran8.*Ujian12/)
    expect(rupiah(byId('dash-unpaid').text())).toContain('Rp400.0001 invoice')
    expect(JSON.parse(byId('chart').text())).toMatchObject([
      { label: 'Bulan ini', data: [0, 0, 2500000] },
      { label: 'Semester ini', data: [8000000, 0, 10000000] },
    ])
    // Batas akhir eksklusif 1 Januari → hari terakhir 31 Desember.
    expect(byId('dash-expiring').text()).toContain('31 Des 2026')
  })

  it('gagal dimuat: pesan tampil, bukan halaman kosong', async () => {
    api['/platform/dashboard'] = new ApiError({ status: 500, message: 'Server sibuk' })
    await open('/platform/dashboard')
    expect(wrapper.text()).toContain('Server sibuk')
  })
})

describe('sekolah', () => {
  it('filter di URL dikirim ke server', async () => {
    await open('/platform/schools?is_active=false&trial=active&has_unpaid=true&sort=unpaid')
    expect(http.get).toHaveBeenCalledWith('/platform/schools', {
      params: {
        page: 1,
        limit: 10,
        is_active: false,
        trial: 'active',
        has_unpaid: true,
        sort: 'unpaid',
      },
    })
  })

  it('nonaktifkan: akibat dijelaskan, alasan wajib, status diperbarui', async () => {
    patch.mockResolvedValue({ data: { data: { ...SCHOOL, is_active: false } } })
    await open('/platform/schools/s1')
    await click('school-toggle')
    expect(byId('school-effect').text()).toContain('3 siswa, 2 guru')
    await note('  ')
    expect(patch).not.toHaveBeenCalled()
    await note(' Permintaan sekolah ')
    expect(patch).toHaveBeenCalledWith('/platform/schools/s1', {
      is_active: false,
      reason: 'Permintaan sekolah',
    })
    expect(byId('school-toggle').text()).toBe('Aktifkan')
    expect(byId('school-impersonate').element.disabled).toBe(true)
  })

  it('tanpa hak ubah: tidak ada tombol status maupun impersonasi', async () => {
    login({ view: true })
    await open('/platform/schools/s1')
    expect(byId('school-status').exists()).toBe(true)
    expect(byId('school-toggle').exists()).toBe(false)
    expect(byId('school-impersonate').exists()).toBe(false)
  })
})

describe('masuk sebagai admin', () => {
  const ME = {
    user: { id: 'u1', name: 'Admin Uji', school: { id: 's1', code: 'x', name: 'SMA Uji' } },
    active_role: { id: 'r-admin', code: ROLE_SCHOOL_ADMIN, name: 'Admin Sekolah' },
    roles: [],
    impersonation: { impersonator_user_id: 'p1', session_id: 'sess' },
  }

  it('alasan pendek ditolak; berhasil memakai sesi sekolah lalu kembali ke sesi platform', async () => {
    Object.assign(api, {
      '/auth/me': { data: ME },
      '/auth/menus': { data: [] },
      '/auth/permissions': { data: [] },
    })
    post.mockImplementation(async (url) => ({
      data: {
        data:
          url === '/platform/impersonate'
            ? {
                access_token: 'imp',
                access_token_expires_at: '2026-12-15T03:30:00Z',
                session_id: 'sess',
              }
            : { session_id: 'sess' },
      },
    }))
    await open('/platform/schools/s1')
    await click('school-impersonate')
    // Satu-satunya admin langsung terpilih.
    expect(http.get).toHaveBeenCalledWith('/users', {
      params: expect.objectContaining({ school_id: 's1', role_id: 'r-admin', is_active: true }),
    })
    await wrapper.find('textarea').setValue('abc')
    await submit('#impersonate-form', () =>
      expect(wrapper.find('#impersonate-form').text()).toContain('minimal 5 karakter'),
    )
    expect(post).not.toHaveBeenCalled()

    await wrapper.find('textarea').setValue('bantu atur semester')
    await submit('#impersonate-form', () => expect(auth.impersonationReady).toBe(true))
    expect(post).toHaveBeenCalledWith('/platform/impersonate', {
      school_id: 's1',
      user_id: 'u1',
      reason: 'bantu atur semester',
    })
    expect(auth.accessToken).toBe('imp')
    expect(auth.user.school.name).toBe('SMA Uji')

    await auth.stopImpersonation()
    expect(auth.accessToken).toBe('tok')
    expect(auth.user.name).toBe('Pusat')
    expect(auth.isImpersonating).toBe(false)
  })

  it('sekolah tanpa admin aktif: dijelaskan dan tidak bisa dikirim', async () => {
    api['/users'] = paged([])
    await open('/platform/schools/s1')
    await click('school-impersonate')
    expect(byId('impersonate-empty').exists()).toBe(true)
    expect(byId('impersonate-submit').element.disabled).toBe(true)
  })
})

describe('invoice', () => {
  it('tandai lunas: akibat disebut, waktu dan bukti dikirim tanpa penyedia', async () => {
    post.mockResolvedValue({ data: { data: { ...INVOICE, status: 'paid', provider: 'manual' } } })
    await open('/platform/invoices/i1')
    await click('invoice-paid-open')
    expect(byId('paid-effect').text()).toContain('Produk Pembelajaran langsung aktif untuk SMA Uji')
    await wrapper.find('#mark-paid-form input[name="providerRef"]').setValue(' TRF-1 ')
    await submit('#mark-paid-form', () => expect(post).toHaveBeenCalled())
    const [url, body] = post.mock.calls[0]
    expect(url).toBe('/platform/invoices/i1/mark-paid')
    expect(Object.keys(body).sort()).toEqual(['paid_at', 'provider_ref'])
    expect(body.provider_ref).toBe('TRF-1')
    expect(Date.parse(body.paid_at)).toBe(Date.parse('2026-12-15T03:00:00Z'))
    // Sudah lunas: tidak bisa ditandai atau dibatalkan lagi.
    expect(byId('invoice-paid-open').exists()).toBe(false)
    expect(byId('invoice-void-open').exists()).toBe(false)
  })

  it('bukti transfer ganda: error tampil di isiannya, dialog tetap terbuka', async () => {
    post.mockRejectedValue(
      new ApiError({ status: 409, message: 'provider_ref sudah dipakai invoice lain' }),
    )
    await open('/platform/invoices/i1')
    await click('invoice-paid-open')
    await submit('#mark-paid-form', () =>
      expect(wrapper.find('#mark-paid-form').text()).toContain('sudah dipakai invoice lain'),
    )
  })

  it('batalkan: alasan dikirim; 409 memuat ulang status terbaru', async () => {
    post.mockImplementation(async () => {
      api['/billing/invoices/i1'] = { data: { ...INVOICE, status: 'paid' } }
      throw new ApiError({ status: 409, message: 'Hanya invoice yang belum lunas' })
    })
    await open('/platform/invoices/i1')
    await click('invoice-void-open')
    expect(byId('void-effect').text()).toContain('Pengajuan langganan ikut dibatalkan')
    await note('Salah hitung')
    expect(post).toHaveBeenCalledWith('/platform/invoices/i1/void', { reason: 'Salah hitung' })
    expect(byId('invoice-void-open').exists()).toBe(false)
  })
})

describe('pengaturan pembayaran', () => {
  it('nilai contoh: peringatan mencolok dan tidak bisa disimpan apa adanya', async () => {
    await open('/platform/payment-settings')
    expect(byId('payment-placeholder').text()).toContain('Nama bank, Nomor rekening')
    await wrapper.find('input[name="bankName"]').setValue('BANK UJI')
    await submit('#payment-settings', () =>
      expect(wrapper.text()).toContain('masih berisi nilai contoh'),
    )
    expect(put).not.toHaveBeenCalled()
  })

  it('simpan setelah konfirmasi menyebut rekeningnya; peringatan hilang', async () => {
    put.mockImplementation(async (_url, body) => ({
      data: { data: { ...body, updated_at: '2026-12-15T03:00:00Z' } },
    }))
    await open('/platform/payment-settings')
    const values = {
      bankName: 'BANK UJI',
      accountNumber: '1234-5678',
      accountHolder: 'PT Uji',
      confirmationContact: '0812-3456-7890',
    }
    for (const [name, value] of Object.entries(values))
      await wrapper.find(`input[name="${name}"]`).setValue(value)
    await wrapper.find('textarea').setValue('')
    await submit('#payment-settings', () => expect(put).toHaveBeenCalled())
    expect(asked.mock.calls[0][0].message).toContain('BANK UJI 1234-5678 a.n. PT Uji')
    expect(put.mock.calls[0][1]).toMatchObject({
      bank_name: 'BANK UJI',
      account_number: '1234-5678',
    })
    expect(byId('payment-placeholder').exists()).toBe(false)
  })
})

describe('form paket', () => {
  it('contoh tagihan mengikuti aturan; minimum dikirim bersama aturannya', async () => {
    const save = vi.fn().mockResolvedValue()
    const plan = {
      id: 'pl1',
      product: 'learning',
      code: 'learning-semester',
      name: 'Pembelajaran per Semester',
      description: null,
      price: 4000,
      limits: { quantity: 'active_students', min_quantity: 100 },
      isActive: true,
    }
    wrapper = mount(PlanFormDialog, {
      attachTo: document.body,
      props: { visible: false, plan, plans: [plan], submit: save },
      global: { plugins: [PrimeVue], stubs: { teleport: true, transition: false } },
    })
    await wrapper.setProps({ visible: true })
    await flushPromises()
    expect(rupiah(byId('plan-examples').text())).toContain('50 siswa aktif: 100 × Rp4.000')
    await submit('#plan-form', () => expect(save).toHaveBeenCalled())
    expect(save.mock.calls[0][0]).toMatchObject({ quantity: 'active_students', minQuantity: 100 })
  })
})

describe('kalender ujian', () => {
  it('event per tanggal, beban ditandai batas atas, klik tanggal menyaring', async () => {
    await open('/platform/exam-calendar')
    expect(http.get).toHaveBeenCalledWith('/platform/exam-calendar', {
      params: { from: '2026-12-01', to: '2026-12-31' },
    })
    expect(byId('day-2026-12-16').text()).toContain('SMA Uji')
    expect(byId('day-2026-12-16').text()).toContain('≤ 640')
    expect(byId('forecast-note').text()).toContain('batas atas')
    expect(byId('load-grid').text()).toContain('07.00')
    await click('day-2026-12-18')
    expect(byId('calendar-events').text()).toContain('Tidak ada event ujian')
  })
})

describe('aksesibilitas (axe)', () => {
  it.each([
    '/platform/dashboard',
    '/platform/schools',
    '/platform/schools/s1',
    '/platform/invoices/i1',
    '/platform/entitlements',
    '/platform/payment-settings',
    '/platform/exam-calendar',
  ])('%s tanpa pelanggaran serius', async (path) => {
    await open(path)
    expect(wrapper.text()).not.toContain('GET tak terduga')
    expect(await seriousViolations(document.body)).toEqual([])
  })
})
