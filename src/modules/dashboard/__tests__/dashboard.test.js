import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { ApiError } from '@/shared/api/errors'
import { http } from '@/shared/api/http'
import { seriousViolations } from '@/shared/testing/axe'
import { useAuthStore } from '@/modules/auth'
import { useProductStore } from '@/modules/billing'
import { monthInSemester, shortages } from '../utils/summary'

const routes = Object.values(
  import.meta.glob('@/modules/*/routes.js', { eager: true, import: 'default' }),
).flat()

const SEMESTER = {
  id: 'sem1',
  academic_year_id: 'y1',
  academic_year_name: '2026/2027',
  term: 1,
  start_date: '2026-07-13',
  end_date: '2026-12-31',
  is_active: true,
}
const MTK = { id: 'mtk', code: 'MTK', name: 'Matematika' }
const classroom = (n) => ({ id: `c${n}`, name: `X-${n}`, grade_level: 10 })
const pair = (n, status, allocated, assigned) => ({
  class: classroom(n),
  subject: MTK,
  allocated,
  assigned,
  teachers: assigned ? 1 : 0,
  status,
})
const submission = (id, teacher) => ({
  id,
  doc_type: { id: 'd', code: 'PROTA', name: 'Program Tahunan', scope: 'subject' },
  teacher,
  subject: MTK,
  grade_level: 10,
  status: 'submitted',
  submitted_at: '2026-12-10T03:00:00Z',
})

const ATTENDANCE = '/attendance/summary/today'
const COMPLETENESS = '/learning-docs/completeness'
const VALIDATION = '/teaching-assignments/validation'
const JOURNALS = '/journals'
const QUEUE = '/learning-docs/submissions'
const ACTIVE = '/semesters/active'

let api
const defaults = () => ({
  [ACTIVE]: SEMESTER,
  [ATTENDANCE]: {
    date: '2026-12-16',
    is_school_day: true,
    classes: [
      { class_id: 'c1', total: 30, present: 24, late: 3, excused: 1, sick: 1, not_yet: 1 },
      { class_id: 'c2', total: 10, present: 2, late: 1, absent: 2, not_yet: 5 },
    ],
  },
  [COMPLETENESS]: {
    school: {
      required: 8,
      approved: 3,
      submitted: 2,
      revision: 1,
      overdue: 4,
      completion_percent: 37.5,
    },
  },
  [VALIDATION]: {
    summary: { pairs: 12, complete: 5, unassigned: 4, under: 1, over: 1, no_allocation: 1 },
    items: [
      pair(6, 'under', 4, 3),
      ...[1, 2, 3, 4].map((n) => pair(n, 'unassigned', 4, 0)),
      pair(7, 'over', 2, 4),
      pair(8, 'no_allocation', null, 2),
    ],
  },
  [JOURNALS]: {
    items: [
      {
        id: 'j1',
        journal_date: '2026-12-15',
        class: classroom(1),
        subject: MTK,
        teacher: { id: 't1', name: 'Bu Sari' },
      },
    ],
    total: 21,
  },
  [QUEUE]: {
    items: [
      submission('s1', { id: 't1', name: 'Bu Sari' }),
      submission('s2', { id: 'u1', name: 'Pimpinan' }),
    ],
  },
})

const PRINCIPAL_MENUS = [
  'dashboard',
  'attendance_reports',
  'learning_doc_recap',
  'learning_doc_review',
  'teaching_assignments',
  'journal_reports',
]
const VICE_MENUS = PRINCIPAL_MENUS.filter((code) => code !== 'attendance_reports')
const permissions = (menus) => Object.fromEntries(menus.map((code) => [code, { view: true }]))

let wrapper
let router
let auth

const setRole = (code) => (auth.activeRole = { id: `role-${code}`, code, name: code })
function login(code, menus) {
  auth.accessToken = 'tok'
  auth.user = { id: 'u1', name: 'Pimpinan', school: { id: 's1', name: 'SMA 1' } }
  setRole(code)
  auth.permissions = permissions(menus)
}
async function settle() {
  await flushPromises()
  await vi.dynamicImportSettled()
  await flushPromises()
}
async function open() {
  await router.push('/dashboard')
  wrapper = mount(RouterView, {
    attachTo: document.body,
    global: { plugins: [router, PrimeVue], directives: { tooltip: {} } },
  })
  await settle()
}
const card = (name) => wrapper.find(`[data-testid="card-${name}"]`)
const cards = () =>
  wrapper.findAll('[data-testid^="card-"]').map((c) => c.attributes('data-testid').slice(5))
const text = (name) =>
  card(name)
    .findAll('h2, p, li, a')
    .map((el) => el.text().replace(/\s+/g, ' '))
    .join(' ')
const href = (name) => card(name).find('a').attributes('href')
const calls = (url) => http.get.mock.calls.filter(([u]) => u === url)
const urls = () => http.get.mock.calls.map(([u]) => u).sort()

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-16T03:00:00Z'))
  setActivePinia(createPinia())
  auth = useAuthStore()
  router = createRouter({ history: createMemoryHistory(), routes })
  api = defaults()
  vi.spyOn(http, 'get').mockImplementation(async (url) => {
    const data = await api[url]
    if (data instanceof Error) throw data
    if (!data) throw new ApiError({ status: 403, message: `Ditolak: ${url}` })
    return { data: { data, meta: { total: data.total ?? 0 } } }
  })
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.useRealTimers()
})

describe('Kepala Sekolah', () => {
  beforeEach(() => login('principal', PRINCIPAL_MENUS))

  it('empat kartu, satu permintaan tiap sumber, lolos axe', async () => {
    await open()
    expect(wrapper.text()).toContain('Pimpinan!')
    expect(cards()).toEqual(['attendance', 'completeness', 'pairs', 'journals'])
    expect(urls()).toEqual([ATTENDANCE, JOURNALS, COMPLETENESS, ACTIVE, VALIDATION].sort())
    expect(await seriousViolations(wrapper.element.parentElement)).toEqual([])
  })

  it('kehadiran dijumlahkan dari semua kelas', async () => {
    await open()
    expect(text('attendance')).toContain('75%')
    expect(text('attendance')).toContain('30 dari 40 siswa hadir, termasuk 4 terlambat')
    expect(text('attendance')).toContain('Belum presensi: 6')
    expect(text('attendance')).toContain('Izin / sakit: 2')
    expect(text('attendance')).toContain('Alpa: 2')
    expect(href('attendance')).toBe('/attendance/reports')
  })

  it('kelengkapan, kelas-mapel tanpa guru, dan jurnal menaut ke semester yang sama', async () => {
    await open()
    expect(text('completeness')).toContain('37,5%')
    expect(text('completeness')).toContain('3 dari 8 perangkat wajib diterima')
    expect(text('completeness')).toContain('Lewat batas: 4')
    expect(href('completeness')).toBe('/learning-doc-recap?semester=sem1')

    expect(text('pairs')).toContain('4 dari 12 pasangan kelas-mapel')
    expect(text('pairs')).toContain('X-1 · Matematika')
    expect(text('pairs')).toContain('dan 1 lainnya')
    expect(text('pairs')).not.toContain('X-6')
    expect(href('pairs')).toBe('/teaching-assignments?view=validation&semester=sem1')

    expect(text('journals')).toContain('21 jurnal pada Desember 2026')
    expect(text('journals')).toContain('15 Des 2026 · Bu Sari · X-1 Matematika')
    expect(href('journals')).toBe('/journal-reports?month=2026-12&semester=sem1')
    expect(calls(JOURNALS)[0][1].params).toMatchObject({
      month: '2026-12',
      semester_id: 'sem1',
      limit: 3,
    })
  })

  it('bulan di luar semester aktif: jurnal dihitung untuk seluruh semester', async () => {
    api[ACTIVE] = { ...SEMESTER, end_date: '2026-11-30' }
    await open()
    expect(text('journals')).toContain('21 jurnal pada semester ini')
    expect(calls(JOURNALS)[0][1].params).not.toHaveProperty('month')
    expect(href('journals')).toBe('/journal-reports?semester=sem1')
  })

  it('keadaan kosong dijelaskan, bukan angka nol yang menyesatkan', async () => {
    api[ATTENDANCE] = { date: '2026-12-20', is_school_day: false, classes: [] }
    api[COMPLETENESS] = { school: { required: 0 } }
    api[VALIDATION] = { summary: { pairs: 0 }, items: [] }
    api[JOURNALS] = { items: [], total: 0 }
    await open()
    expect(text('attendance')).toContain('Hari ini bukan hari sekolah')
    expect(text('completeness')).toContain('Belum ada perangkat wajib')
    expect(text('pairs')).toContain('Struktur kurikulum atau kelas belum diisi')
    expect(text('journals')).toContain('Belum ada guru yang mengisi jurnal')
    expect(wrapper.text()).not.toContain('%')
  })

  it('tanpa semester aktif: kartu per semester tidak memanggil datanya', async () => {
    api[ACTIVE] = new ApiError({ status: 404, message: 'Belum ada semester aktif' })
    await open()
    for (const name of ['completeness', 'pairs', 'journals'])
      expect(text(name)).toContain('Belum ada semester aktif')
    expect(urls()).toEqual([ATTENDANCE, ACTIVE].sort())
    expect(href('completeness')).toBe('/learning-doc-recap')
  })

  it('satu kartu gagal: kartu lain tetap tampil dan bisa dicoba lagi', async () => {
    api[COMPLETENESS] = new ApiError({ status: 500, message: 'Server sibuk' })
    await open()
    expect(card('completeness').find('[role="alert"]').text()).toContain('Server sibuk')
    expect(text('pairs')).toContain('4 dari 12')
    expect(await seriousViolations(wrapper.element.parentElement)).toEqual([])

    api[COMPLETENESS] = defaults()[COMPLETENESS]
    await card('completeness').find('button').trigger('click')
    await settle()
    expect(text('completeness')).toContain('37,5%')
    expect(calls(VALIDATION)).toHaveLength(1)
    expect(calls(ACTIVE)).toHaveLength(1)
  })

  it('semester aktif gagal dimuat: coba lagi mengulang permintaannya', async () => {
    api[ACTIVE] = new ApiError({ status: 500, message: 'Server sibuk' })
    await open()
    expect(text('attendance')).toContain('75%')
    expect(card('pairs').find('[role="alert"]').exists()).toBe(true)
    api[ACTIVE] = SEMESTER
    await card('pairs').find('button').trigger('click')
    await settle()
    expect(text('pairs')).toContain('4 dari 12')
  })

  it('selama memuat: status dibacakan, tanpa angka', async () => {
    api[ATTENDANCE] = new Promise(() => {})
    await open()
    expect(card('attendance').attributes('aria-busy')).toBe('true')
    expect(card('attendance').find('[role="status"]').text()).toContain('Memuat Kehadiran')
    expect(text('completeness')).toContain('37,5%')
  })

  it('hak lihat dicabut: kartunya hilang dan endpointnya tidak dipanggil', async () => {
    login('principal', ['dashboard', 'journal_reports'])
    await open()
    expect(cards()).toEqual(['journals'])
    expect(urls()).toEqual([JOURNALS, ACTIVE].sort())
  })

  it('produk tidak aktif: data tetap tampil dengan keterangan', async () => {
    useProductStore().statuses = { learning: { active: false, state: 'expired' } }
    await open()
    expect(text('attendance')).toContain('Produk Pembelajaran belum aktif')
    expect(text('attendance')).toContain('75%')
    expect(text('completeness')).not.toContain('belum aktif')
  })
})

describe('Wakasek Kurikulum', () => {
  beforeEach(() => login('vice_principal_curriculum', VICE_MENUS))

  it('kekurangan JP dan antrean verifikasi, lolos axe', async () => {
    await open()
    expect(cards()).toEqual(['hours', 'queue'])
    expect(urls()).toEqual([QUEUE, ACTIVE, VALIDATION].sort())
    // 4 × 4 JP tanpa guru + 1 JP kurang; kelebihan dan tanpa alokasi tidak mengurangi.
    expect(text('hours')).toContain('17 JP')
    expect(text('hours')).toContain('4 kelas-mapel belum ada guru, 1 kurang JP')
    expect(text('hours')).toContain('dan 2 lainnya')
    expect(href('hours')).toBe('/teaching-assignments?view=validation&semester=sem1')

    expect(card('queue').find('.dashboard-card__value').text()).toBe('2')
    expect(text('queue')).toContain('sejak 10 Des 2026')
    expect(text('queue')).toContain('1 di antaranya milik Anda')
    expect(calls(QUEUE)[0][1].params).toEqual({ semester_id: 'sem1', status: 'submitted' })
    expect(href('queue')).toBe('/learning-doc-review?semester=sem1')
    expect(await seriousViolations(wrapper.element.parentElement)).toEqual([])
  })

  it('semua beres', async () => {
    api[VALIDATION] = { summary: { pairs: 3, complete: 3 }, items: [] }
    api[QUEUE] = { items: [] }
    await open()
    expect(text('hours')).toContain('Tidak ada kekurangan JP')
    expect(text('queue')).toContain('Tidak ada perangkat yang menunggu verifikasi')
  })
})

it.each(['teacher', 'school_admin', 'student', 'super_admin'])(
  '%s: hanya sapaan, tanpa permintaan data',
  async (role) => {
    login(role, PRINCIPAL_MENUS)
    await open()
    expect(wrapper.text()).toContain('Gunakan menu di samping')
    expect(cards()).toEqual([])
    expect(http.get).not.toHaveBeenCalled()
  },
)

it('ganti role: kartu menunggu hak akses role baru, data role lama tidak muncul', async () => {
  login('teacher', ['dashboard', 'attendance_reports'])
  await open()
  setRole('principal')
  await settle()
  expect(cards()).toEqual([])
  expect(http.get).not.toHaveBeenCalled()

  auth.permissions = permissions(PRINCIPAL_MENUS)
  await settle()
  expect(cards()).toEqual(['attendance', 'completeness', 'pairs', 'journals'])

  setRole('vice_principal_curriculum')
  auth.permissions = permissions(VICE_MENUS)
  await settle()
  expect(cards()).toEqual(['hours', 'queue'])
  expect(text('hours')).toContain('17 JP')

  setRole('teacher')
  auth.permissions = permissions(['dashboard'])
  await settle()
  expect(cards()).toEqual([])
})

it('monthInSemester dan shortages', () => {
  const semester = { startDate: '2026-07-13', endDate: '2026-12-19' }
  expect(monthInSemester(semester, '2026-07')).toBe('2026-07')
  expect(monthInSemester(semester, '2026-12')).toBe('2026-12')
  expect(monthInSemester(semester, '2027-01')).toBe('')
  expect(monthInSemester(semester, '2026-06')).toBe('')
  const empty = shortages({ summary: { pairs: 0, unassigned: 0, under: 0 }, items: [] })
  expect(empty).toMatchObject({ pairs: 0, missingHours: 0, items: [] })
})
