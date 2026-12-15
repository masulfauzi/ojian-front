import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { ApiError } from '@/shared/api/errors'
import { http } from '@/shared/api/http'
import { seriousViolations } from '@/shared/testing/axe'
import { useAuthStore } from '@/modules/auth'
import { canAccessRoute } from '../router/guards'

vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: vi.fn() }) }))
vi.mock('primevue/useconfirm', () => ({ useConfirm: () => ({ require: vi.fn() }) }))

const routes = Object.values(
  import.meta.glob('@/modules/*/routes.js', { eager: true, import: 'default' }),
).flat()

const expand = (text) =>
  Object.fromEntries(
    text
      .trim()
      .split(/\s+/)
      .map((item) => {
        const [code, rights] = item.split(':')
        const can = (letter) => rights.includes(letter)
        return [code, { view: can('L'), create: can('T'), update: can('U'), delete: can('H') }]
      }),
  )
// Salinan matriks migrasi 000055.
const ROLES = {
  principal: expand(`dashboard:L academic_years:L classes:L subjects:L students:L
    curriculum_structure:L teaching_assignments:L additional_duties:L workload_recap:L
    learning_doc_types:L learning_doc_review:LU learning_doc_recap:L teaching_schedules:L
    journal_reports:L attendance_reports:L exam_events:L exam_schedules:L exam_results:L`),
  vice_principal_curriculum: expand(`dashboard:L academic_years:L classes:L subjects:L
    curriculum_structure:LTUH teaching_assignments:LTUH additional_duties:LTUH workload_recap:LU
    learning_doc_types:LTUH learning_doc_review:LU learning_doc_recap:L teaching_schedules:LTUH
    journal_reports:L`),
}

const SEMESTER = {
  id: 'sem1',
  academic_year_id: 'y1',
  academic_year_name: '2026/2027',
  term: 1,
  start_date: '2026-07-13',
  end_date: '2026-12-31',
  is_active: true,
}
const X1 = { id: 'c1', name: 'X-1', grade_level: 10, academic_year_id: 'y1', student_count: 1 }
const MTK = { id: 'mtk', code: 'MTK', name: 'Matematika', is_active: true }
const SARI = { id: 't1', name: 'Bu Sari', username: '1985' }
const PROTA = {
  id: 'dt1',
  code: 'PROTA',
  name: 'Program Tahunan',
  scope: 'subject',
  is_active: true,
}
const STUDENT = { id: 'st1', student_id: 'st1', name: 'Siti', nis: '1', status: 'active' }
const EVENT = {
  id: 'ev1',
  name: 'PAS',
  category: 'final',
  status: 'active',
  classes: [X1],
  starts_on: '2026-12-16',
  ends_on: '2026-12-20',
  timezone: 'Asia/Jakarta',
}
const SCHEDULE = {
  id: 'sc1',
  title: 'Sesi 1',
  exam_id: 'ex1',
  exam_title: 'PAS Matematika',
  exam_event_id: 'ev1',
  exam_event_name: 'PAS',
  exam_event_status: 'active',
  semester_id: 'sem1',
  status: 'published',
  category: 'main',
  starts_at: '2026-12-16T01:00:00Z',
  ends_at: '2026-12-16T03:00:00Z',
  timezone: 'Asia/Jakarta',
  duration_minutes: 60,
  max_attempts: 1,
  result_visibility: 'manual',
  review_visibility: 'hidden',
  score_policy: 'best',
  can_edit: false,
  classes: [X1],
}
const SUBMISSION = {
  id: 'sub1',
  doc_type: PROTA,
  teacher: SARI,
  subject: MTK,
  grade_level: 10,
  status: 'submitted',
  version: 1,
  file_count: 0,
  files: [],
  history: [],
}
const COUNTS = { required: 1, submitted: 1, completion_percent: 0, progress_percent: 100 }
const PAIR = { class_id: 'c1', subject_id: 'mtk', allocated: 4, assigned: 2, status: 'under' }
const ASSIGNMENT = { teacher: SARI, class: X1, subject: MTK, hours_per_week: 2, role: 'main' }
const ATTENDANCE = { present: 1, late: 0, excused: 0, sick: 0, absent: 0 }
const RESULTS = {
  score_policy: 'best',
  passing_score: 75,
  summary: { participants: 1, submitted: 1, pending_grading: 1 },
  items: [{ ...STUDENT, class_name: 'X-1', attempt_id: 'a1', grading_status: 'pending' }],
}

// [endpoint, menu yang cukup salah satu (routes.go backend), isi]. Tanpa menu = cukup login.
const ENDPOINTS = [
  [/^\/semesters(\/active)?$/, null, [SEMESTER]],
  [
    /^\/academic-years$/,
    ['academic_years'],
    [
      {
        id: 'y1',
        name: '2026/2027',
        start_date: '2026-07-13',
        end_date: '2027-06-30',
        is_active: true,
        semesters: [SEMESTER],
      },
    ],
  ],
  [/^\/classes$/, ['classes'], [X1]],
  [/^\/classes\/c1$/, ['classes'], X1],
  [/^\/classes\/c1\/students$/, ['classes'], [STUDENT]],
  [/^\/subjects$/, ['subjects'], [MTK]],
  [/^\/students$/, ['students'], [STUDENT]],
  [
    /^\/teachers\/options$/,
    [
      'classes',
      'teaching_assignments',
      'additional_duties',
      'teaching_schedules',
      'journal_reports',
    ],
    [SARI],
  ],
  [
    /^\/curriculum-allocations$/,
    ['curriculum_structure'],
    { items: [{ id: 'al1', grade_level: 10, hours_per_week: 4, subject: MTK }] },
  ],
  [
    /^\/teaching-assignments\/matrix$/,
    ['teaching_assignments'],
    { classes: [X1], subjects: [MTK], cells: [{ ...PAIR, teachers: [] }] },
  ],
  [
    /^\/teaching-assignments\/validation$/,
    ['teaching_assignments'],
    { summary: { pairs: 1, under: 1 }, items: [{ ...PAIR, class: X1, subject: MTK, teachers: 1 }] },
  ],
  [
    /^\/teaching-assignments\/realization$/,
    ['teaching_assignments'],
    { until: '2026-12-16', effective_weeks: 1, items: [], mismatches: [], unassigned_journals: [] },
  ],
  [/^\/teaching-assignments$/, ['teaching_assignments'], [{ id: 'as1', ...ASSIGNMENT }]],
  [
    /^\/duty-types$/,
    ['additional_duties'],
    [{ id: 'd1', name: 'Wali Kelas', default_equivalent_hours: 2, is_active: true }],
  ],
  [
    /^\/additional-duties$/,
    ['additional_duties'],
    [{ id: 'ad1', name: 'Wali Kelas', teacher: SARI, equivalent_hours: 2 }],
  ],
  [
    /^\/workload$/,
    ['workload_recap'],
    { thresholds: { min: 24, max: 40 }, summary: { teachers: 1 }, items: [] },
  ],
  [/^\/learning-doc-types$/, ['learning_doc_types'], [PROTA]],
  [
    /^\/learning-doc-requirements$/,
    ['learning_doc_types'],
    { items: [{ doc_type: PROTA, is_required: true, is_active: true, due_date: '2026-12-20' }] },
  ],
  [/^\/learning-docs\/submissions$/, ['learning_doc_review'], { items: [SUBMISSION] }],
  [/^\/learning-docs\/submissions\/sub1$/, ['learning_doc_review'], SUBMISSION],
  [
    /^\/learning-docs\/completeness$/,
    ['learning_doc_recap'],
    { school: COUNTS, by_teacher: [{ teacher: SARI, ...COUNTS }] },
  ],
  [
    /^\/schedules$/,
    ['teaching_schedules'],
    {
      items: [
        {
          id: 'sl1',
          class: X1,
          subject: MTK,
          teacher: SARI,
          day_of_week: 1,
          day_name: 'Senin',
          period_from: 1,
          period_to: 2,
          source: 'manual',
        },
      ],
    },
  ],
  [
    /^\/journals$/,
    ['journal_reports'],
    {
      items: [
        {
          id: 'j1',
          class: X1,
          subject: MTK,
          teacher: SARI,
          journal_date: '2026-12-14',
          period_from: 1,
          period_to: 2,
          topic: 'Eksponen',
        },
      ],
    },
  ],
  [
    /^\/attendance\/summary\/today$/,
    ['attendance_reports'],
    {
      date: '2026-12-16',
      is_school_day: true,
      classes: [{ class_id: 'c1', class_name: 'X-1', total: 1, ...ATTENDANCE }],
    },
  ],
  [
    /^\/attendance\/reports\/class$/,
    ['attendance_reports'],
    {
      class_id: 'c1',
      class_name: 'X-1',
      month: '2026-12',
      students: [{ ...STUDENT, ...ATTENDANCE }],
    },
  ],
  [/^\/exam-events$/, ['exam_events'], [EVENT]],
  [/^\/exam-events\/ev1$/, ['exam_events'], EVENT],
  [/^\/exam-events\/ev1\/students$/, ['exam_events'], [STUDENT]],
  [/^\/exam-schedules$/, ['exam_schedules'], [SCHEDULE]],
  [/^\/exam-schedules\/sc1$/, ['exam_schedules'], SCHEDULE],
  [/^\/exam-schedules\/sc1\/participants$/, ['exam_schedules'], [STUDENT]],
  [/^\/exam-schedules\/sc1\/results$/, ['exam_results'], RESULTS],
]

const SHARED = [
  '/dashboard',
  '/academic-years',
  '/classes',
  '/classes/c1',
  '/subjects',
  '/curriculum-structure',
  '/teaching-assignments',
  '/teaching-assignments?view=list',
  '/teaching-assignments?view=validation',
  '/teaching-assignments?view=realization',
  '/additional-duties',
  '/additional-duties?view=types',
  '/workload-recap',
  '/learning-doc-types',
  '/learning-doc-types?view=semester',
  '/learning-doc-review',
  '/learning-doc-review?doc=sub1',
  '/learning-doc-recap',
  '/schedules',
  '/journal-reports',
]
const PRINCIPAL_ONLY = [
  '/students',
  '/attendance/reports',
  '/attendance/reports?tab=class',
  '/exam-events',
  '/exam-events/ev1',
  '/exam-events/ev1?tab=schedules',
  '/exam-events/ev1?tab=invoices',
  '/exam-schedules',
  '/exam-schedules/sc1',
  '/exam-results',
  '/exam-results/sc1',
  '/exam-results/sc1?tab=grading',
  '/exam-results/sc1?tab=analysis',
]

let wrapper
let router
let refused
let auth

function login(role, user = { id: 'u1' }) {
  auth = useAuthStore()
  auth.accessToken = 'tok'
  auth.user = { name: 'Pimpinan', school: { id: 's1', name: 'SMA 1' }, ...user }
  auth.activeRole = { id: 'r', code: role, name: role }
  auth.permissions = ROLES[role]
}
async function open(path) {
  await router.push(path)
  wrapper = mount(RouterView, {
    attachTo: document.body,
    global: {
      plugins: [router, PrimeVue],
      directives: { tooltip: {} },
      stubs: { teleport: true, transition: false, BaseChart: true },
    },
  })
  await flushPromises()
  await vi.dynamicImportSettled()
  await flushPromises()
}
const buttons = () =>
  wrapper
    .findAll('button')
    .filter((b) => !b.element.disabled)
    .map((b) => b.attributes('aria-label') || b.text())
const WRITE =
  /^(tambah|ubah|hapus|simpan|batalkan|impor|salin|muat preset|buat|ajukan|aktifkan|atur|publikasikan|perpanjang|remedial|sinkronkan|kenaikan|pengaturan|bentuk|pindahkan|keluarkan|nilai ulang)/i

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-16T03:00:00Z'))
  setActivePinia(createPinia())
  localStorage.clear()
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  router = createRouter({ history: createMemoryHistory(), routes })
  refused = []
  vi.spyOn(http, 'get').mockImplementation(async (url) => {
    const [, menus, data] = ENDPOINTS.find(([pattern]) => pattern.test(url)) ?? []
    if (!data || (menus && !menus.some((code) => auth.can(code)))) {
      refused.push(url)
      throw new ApiError({ status: 403, message: `Ditolak: ${url}` })
    }
    const body = url === '/semesters/active' ? SEMESTER : data
    return { data: { data: body, meta: { total: 1, total_pages: 1, page: 1, limit: 100 } } }
  })
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.useRealTimers()
})

describe.each([
  ['principal', [...SHARED, ...PRINCIPAL_ONLY]],
  ['vice_principal_curriculum', SHARED],
])('%s', (role, paths) => {
  it.each(paths)('%s: tanpa panggilan ditolak, tanpa tautan buntu, lolos axe', async (path) => {
    login(role)
    expect(canAccessRoute(router.resolve(path), auth)).toBe(true)
    await open(path)
    expect(wrapper.find('h1').exists()).toBe(true)
    expect(refused).toEqual([])
    const blocked = wrapper
      .findAll('a[href^="/"]')
      .map((a) => a.attributes('href'))
      .filter((href) => !canAccessRoute(router.resolve(href), auth))
    expect(blocked).toEqual([])
    if (role === 'principal') {
      expect(buttons().filter((label) => WRITE.test(label))).toEqual([])
    }
    expect(await seriousViolations(wrapper.element.parentElement)).toEqual([])
  })
})

describe('Kepala Sekolah', () => {
  beforeEach(() => login('principal'))

  it('rekap presensi semua kelas, bukan hanya perwalian', async () => {
    await open('/attendance/reports?tab=class')
    expect(wrapper.text()).toContain('rekap bulanan per kelas')
    expect(wrapper.text()).not.toContain('perwalian')
    expect(http.get).toHaveBeenCalledWith('/attendance/reports/class', expect.anything())
    expect(wrapper.text()).toContain('Siti')
  })

  it('hasil ujian: tab Penilaian tidak ada walau lewat tautan', async () => {
    await open('/exam-results/sc1?tab=grading')
    expect(wrapper.findAll('[role="tab"]').map((t) => t.text())).toEqual(['Rekap nilai'])
    expect(wrapper.text()).toContain('Nilai belum dipublikasikan ke siswa')
    expect(wrapper.text()).toContain('menunggu penilaian manual')
    expect(wrapper.text()).not.toContain('Buka tab')
  })

  it('jadwal ujian: nama paket tanpa tautan; daftar tanpa filter Jadwal saya', async () => {
    await open('/exam-schedules/sc1')
    expect(wrapper.text()).toContain('PAS Matematika')
    expect(wrapper.find('a[href^="/exams"]').exists()).toBe(false)
    wrapper.unmount()
    await open('/exam-schedules')
    expect(wrapper.text()).not.toContain('Jadwal saya')
  })

  it('struktur kurikulum dan batas waktu perangkat berupa teks', async () => {
    await open('/curriculum-structure')
    expect(wrapper.find('[data-testid="jp-text-10-mtk"]').text()).toBe('4')
    expect(wrapper.findAll('table input')).toHaveLength(0)
    wrapper.unmount()
    await open('/learning-doc-types?view=semester')
    expect(wrapper.findAll('table input')).toHaveLength(0)
    expect(wrapper.text()).toContain('Diminta')
    expect(wrapper.text()).toContain('20 Desember 2026')
  })
})

describe('Wakasek Kurikulum', () => {
  it('mengatur tugas mengajar dengan pilihan guru tanpa hak pengguna', async () => {
    login('vice_principal_curriculum')
    await open('/teaching-assignments?view=validation')
    expect(buttons()).toEqual(expect.arrayContaining(['Tambah', 'Atur guru Matematika X-1']))
    expect(http.get).toHaveBeenCalledWith('/teachers/options', expect.anything())
  })
})

it('guru: rekap presensi tetap hanya kelas perwalian dan tab Penilaian tetap ada', async () => {
  ROLES.teacher = expand('classes:L attendance_reports:L exam_schedules:LTUH exam_results:LU')
  ENDPOINTS.push([/^\/grading\/queue$/, ['exam_results'], []])
  login('teacher')
  await open('/attendance/reports?tab=class')
  expect(wrapper.text()).toContain('Anda belum menjadi wali kelas')
  wrapper.unmount()
  await open('/exam-results/sc1?tab=grading')
  expect(wrapper.findAll('[role="tab"]').map((t) => t.text())).toContain('Penilaian 1')
  expect(http.get).toHaveBeenCalledWith('/grading/queue', expect.anything())
})
