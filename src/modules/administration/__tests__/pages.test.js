import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { ApiError } from '@/shared/api/errors'
import { http } from '@/shared/api/http'
import { seriousViolations } from '@/shared/testing/axe'
import * as downloads from '@/shared/utils/download'
import { useAuthStore } from '@/modules/auth'
import { useProductStore } from '@/modules/billing'
import AssignmentFormDialog from '../components/AssignmentFormDialog.vue'
import CopyDialog from '../components/CopyDialog.vue'
import DutyDialog from '../components/DutyDialog.vue'
import DutyTypeDialog from '../components/DutyTypeDialog.vue'
import ImportDialog from '../components/ImportDialog.vue'
import SkDialog from '../components/SkDialog.vue'
import routes from '../routes'

const toast = { add: vi.fn() }
vi.mock('primevue/usetoast', () => ({ useToast: () => toast }))
// Jawaban dialog konfirmasi; null = belum pernah ditanya.
let answer = true
const asked = vi.fn()
vi.mock('primevue/useconfirm', () => ({
  useConfirm: () => ({
    require: (options) => {
      asked(options)
      if (answer) options.accept()
      else options.reject()
    },
  }),
}))

const SEMESTERS = [
  {
    id: 'sem1',
    academic_year_id: 'y1',
    term: 1,
    start_date: '2026-07-13',
    end_date: '2026-12-19',
    is_active: true,
  },
  { id: 'sem2', academic_year_id: 'y1', term: 2, start_date: '2027-01-04', end_date: '2027-06-19' },
]
const YEARS = [
  { id: 'y1', name: '2026/2027', semesters: SEMESTERS },
  { id: 'y0', name: '2025/2026', semesters: [] },
]
const MTK = { id: 'mtk', code: 'MTK', name: 'Matematika', is_active: true }
const IND = { id: 'ind', code: 'IND', name: 'Bahasa Indonesia', is_active: true }
const X1 = { id: 'c1', name: 'X-1', grade_level: 10 }
const X2 = { id: 'c2', name: 'X-2', grade_level: 10 }
const SARI = { id: 't1', name: 'Bu Sari', username: '1985' }
const MATRIX = {
  classes: [X1, X2],
  subjects: [IND, MTK],
  cells: [
    {
      class_id: 'c1',
      subject_id: 'mtk',
      allocated: 4,
      assigned: 2,
      status: 'under',
      teachers: [{ id: 't1', name: 'Bu Sari', hours: 2, role: 'main' }],
    },
    {
      class_id: 'c1',
      subject_id: 'ind',
      allocated: 4,
      assigned: 0,
      status: 'unassigned',
      teachers: [],
    },
    {
      class_id: 'c2',
      subject_id: 'mtk',
      allocated: 4,
      assigned: 4,
      status: 'complete',
      teachers: [],
    },
  ],
}
const ASSIGNMENT = {
  id: 'as1',
  teacher: SARI,
  class: X1,
  subject: MTK,
  hours_per_week: 2,
  role: 'main',
  notes: null,
}
const paged = (data) => ({ data, meta: { total: data.length, total_pages: 1 } })

let api
let get
let post
let put
let del
let wrapper
let router

function login({ role = 'school_admin', active = true } = {}) {
  const auth = useAuthStore()
  const full = { view: true, create: true, update: true, delete: true }
  auth.accessToken = 'tok'
  auth.user = { id: 'u1', name: 'Admin', school: { id: 's1', name: 'SMA 1' } }
  const admin = [
    'curriculum_structure',
    'teaching_assignments',
    'additional_duties',
    'academic_years',
    'classes',
    'subjects',
    'roles',
    'users',
  ]
  auth.permissions =
    role === 'teacher'
      ? { my_teaching_load: { view: true } }
      : {
          ...Object.fromEntries(admin.map((code) => [code, full])),
          workload_recap: { view: true, update: true },
        }
  useProductStore().statuses = { admin: { product: 'admin', active, state: 'active' } }
}

const global = () => ({
  plugins: [router, PrimeVue],
  stubs: { teleport: true, transition: false },
})
async function open(path) {
  await router.push(path)
  wrapper = mount(RouterView, { attachTo: document.body, global: global() })
  await flushPromises()
}
async function render(component, props) {
  wrapper = mount(component, {
    props: { visible: false, ...props },
    attachTo: document.body,
    global: global(),
  })
  await wrapper.setProps({ visible: true })
  await flushPromises()
}
const byId = (id) => wrapper.find(`[data-testid="${id}"]`)
const button = (label) => wrapper.findAll('button').find((b) => b.text() === label)
const submit = async () => {
  await wrapper.find('form').trigger('submit')
  await vi.waitFor(async () => {
    await flushPromises()
    // Dialog tertutup (berhasil) atau tombol aktif lagi (gagal).
    const button = wrapper.find('button[type="submit"]')
    expect(button.exists() && button.element.disabled).toBe(false)
  })
}
const pickFile = async (name = 'tugas.xlsx') => {
  const input = wrapper.find('input[type="file"]')
  Object.defineProperty(input.element, 'files', {
    value: [new File(['x'], name)],
    configurable: true,
  })
  await input.trigger('change')
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-07-20T03:00:00Z'))
  setActivePinia(createPinia())
  localStorage.clear()
  toast.add.mockClear()
  asked.mockClear()
  answer = true
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  // Textarea PrimeVue memakai ResizeObserver.
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  router = createRouter({
    history: createMemoryHistory(),
    routes: [...routes, { path: '/lain', name: 'lain', component: { template: '<p>lain</p>' } }],
  })
  api = {
    '/academic-years': paged(YEARS),
    '/classes': paged([X1, X2]),
    '/subjects': paged([MTK, IND]),
    '/roles': paged([{ id: 'r1', code: 'teacher', name: 'Guru', is_active: true }]),
    '/users': paged([{ id: 't1', name: 'Bu Sari', username: '1985' }]),
    '/curriculum-allocations': {
      data: {
        items: [
          { id: 'a1', grade_level: 10, subject: MTK, hours_per_week: 4 },
          { id: 'a2', grade_level: 10, subject: IND, hours_per_week: 3 },
        ],
      },
    },
    '/teaching-assignments/matrix': { data: MATRIX },
    '/teaching-assignments': { data: { items: [ASSIGNMENT] } },
    '/duty-types': {
      data: [{ id: 'd1', name: 'Wali Kelas', default_equivalent_hours: 2, is_active: true }],
    },
    '/additional-duties': { data: { items: [] } },
  }
  get = vi.spyOn(http, 'get').mockImplementation(async (url) => {
    const body = api[url]
    if (body instanceof Error) throw body
    if (!body) throw new ApiError({ status: 404, message: `GET tak terduga: ${url}` })
    return { data: body, headers: {} }
  })
  post = vi.spyOn(http, 'post').mockResolvedValue({ data: { data: ASSIGNMENT } })
  put = vi.spyOn(http, 'put').mockResolvedValue({ data: { data: ASSIGNMENT } })
  del = vi.spyOn(http, 'delete').mockResolvedValue({ data: {} })
  login()
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.useRealTimers()
})

describe('Struktur Kurikulum', () => {
  const type = (id, value) => byId(id).setValue(value)

  it('menyimpan hanya perubahan lewat bulk untuk tahun terpilih', async () => {
    await open('/curriculum-structure')
    expect(byId('total-10').text()).toBe('7')
    expect(byId('curriculum-save').element.disabled).toBe(true)

    await type('jp-10-mtk', '5')
    expect(byId('curriculum-dirty').text()).toContain('1 perubahan')
    expect(byId('total-10').text()).toBe('8')
    post.mockResolvedValue({ data: { data: { saved: 1 } } })
    await byId('curriculum-save').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/curriculum-allocations/bulk', {
      academic_year_id: 'y1',
      items: [{ grade_level: 10, subject_id: 'mtk', hours_per_week: 5 }],
    })
    expect(byId('curriculum-dirty').exists()).toBe(false)
  })

  it('isian tidak valid mengunci simpan; error backend tampil di selnya', async () => {
    await open('/curriculum-structure')
    await type('jp-10-mtk', '99')
    expect(wrapper.text()).toContain('bilangan bulat 1–40')
    expect(byId('curriculum-save').element.disabled).toBe(true)

    await type('jp-10-mtk', '6')
    post.mockRejectedValue(
      new ApiError({
        status: 400,
        message: 'Validasi gagal',
        fieldErrors: { 'items[0].subject_id': 'mata pelajaran nonaktif' },
      }),
    )
    await byId('curriculum-save').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('mata pelajaran nonaktif')
    // Isian tidak hilang.
    expect(byId('jp-10-mtk').element.value).toBe('6')
  })

  it('perubahan belum disimpan: pindah halaman atau tahun harus dikonfirmasi', async () => {
    await open('/curriculum-structure')
    await type('jp-10-mtk', '5')
    answer = false
    await router.push('/lain')
    expect(router.currentRoute.value.path).toBe('/curriculum-structure')
    await router.push('/curriculum-structure?year=y0')
    expect(router.currentRoute.value.query.year).toBeUndefined()
    expect(byId('jp-10-mtk').element.value).toBe('5')
    expect(asked).toHaveBeenCalledTimes(2)

    answer = true
    await router.push('/lain')
    expect(router.currentRoute.value.path).toBe('/lain')
  })

  it('produk tidak aktif: isian dan simpan nonaktif', async () => {
    login({ active: false })
    await open('/curriculum-structure')
    expect(byId('jp-10-mtk').element.disabled).toBe(true)
    expect(byId('curriculum-save').element.disabled).toBe(true)
  })
})

describe('Pembagian Tugas Mengajar', () => {
  it('matriks: status berupa teks, guru, dan JP; jumlah masalah di tab validasi', async () => {
    await open('/teaching-assignments')
    expect(byId('cell-c1-mtk').text()).toContain('Kurang 2 JP')
    expect(byId('cell-c1-mtk').text()).toContain('Bu Sari · 2 JP')
    expect(byId('cell-c1-ind').text()).toContain('Belum ada guru')
    expect(byId('cell-c2-mtk').text()).toContain('Pas')
    expect(byId('cell-c2-ind').text()).toContain('Tidak diajarkan')
    expect(wrapper.text()).toContain('Validasi (2)')
    expect(get).toHaveBeenCalledWith('/teaching-assignments/matrix', {
      params: { semester_id: 'sem1' },
    })
  })

  it('klik sel: daftar guru; tambah guru terisi sisa JP dan peran tim', async () => {
    await open('/teaching-assignments')
    await byId('cell-c1-mtk').trigger('click')
    await flushPromises()
    expect(get).toHaveBeenCalledWith('/teaching-assignments', {
      params: { semester_id: 'sem1', class_id: 'c1', subject_id: 'mtk' },
    })
    expect(wrapper.find('[aria-label="Ubah Bu Sari"]').exists()).toBe(true)
    await byId('cell-add').trigger('click')
    await flushPromises()
    const form = wrapper.findComponent(AssignmentFormDialog)
    expect(form.props('initial')).toMatchObject({
      classId: 'c1',
      subjectId: 'mtk',
      hoursPerWeek: 2,
      role: 'team',
    })
    expect(form.props('hoursHint')).toBe('Sisa 2 dari 4 JP.')
  })

  it('produk tidak aktif: tombol tulis nonaktif, matriks dan pratinjau tetap bisa dibuka', async () => {
    login({ active: false })
    await open('/teaching-assignments')
    expect(byId('assignment-add').element.disabled).toBe(true)
    await byId('cell-c1-mtk').trigger('click')
    await flushPromises()
    expect(byId('cell-add').element.disabled).toBe(true)
    expect(wrapper.find('[aria-label="Ubah Bu Sari"]').element.disabled).toBe(true)
    expect(wrapper.find('[aria-label="Hapus Bu Sari"]').element.disabled).toBe(true)
    expect(wrapper.findComponent(ImportDialog).props('canWrite')).toBe(false)
    expect(wrapper.findComponent(CopyDialog).props('canWrite')).toBe(false)
  })

  it('daftar: filter dikirim ke backend, hapus setelah konfirmasi', async () => {
    await open('/teaching-assignments?view=list&class_id=c1&grade=10')
    expect(get).toHaveBeenCalledWith('/teaching-assignments', {
      params: { semester_id: 'sem1', class_id: 'c1', grade_level: 10 },
    })
    await wrapper.find('[aria-label="Hapus Bu Sari Matematika X-1"]').trigger('click')
    await flushPromises()
    expect(asked).toHaveBeenCalledOnce()
    expect(del).toHaveBeenCalledWith('/teaching-assignments/as1', { params: {} })
  })

  it('validasi: ringkasan dan mapel-kelas bermasalah', async () => {
    api['/teaching-assignments/validation'] = {
      data: {
        summary: { pairs: 3, complete: 1, unassigned: 1, under: 1 },
        items: [
          {
            class: X1,
            subject: MTK,
            allocated: 4,
            assigned: 2,
            teachers: 1,
            status: 'under',
            difference: -2,
          },
        ],
      },
    }
    await open('/teaching-assignments?view=validation')
    expect(await seriousViolations(document.body)).toEqual([])
    expect(byId('validation-complete').text()).toBe('1')
    expect(byId('validation-no_allocation').text()).toBe('0')
    expect(wrapper.text()).toContain('Kurang 2 JP')
    await wrapper.find('[aria-label="Atur guru Matematika X-1"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[aria-label="Ubah Bu Sari"]').exists()).toBe(true)
  })
})

describe('Realisasi JP', () => {
  const REPORT = {
    until: '2026-07-20',
    effective_weeks: 1.2,
    summary: { planned_hours: 2.4, realized_hours: 2, percent: 83.3 },
    items: [
      {
        assignment_id: 'as1',
        teacher: SARI,
        class: X1,
        subject: MTK,
        role: 'main',
        hours_per_week: 2,
        planned_hours: 2.4,
        realized_hours: 2,
        meetings: 1,
        percent: 83.3,
        scheduled_hours_per_week: 0,
        schedule_status: 'unscheduled',
      },
    ],
    schedule_mismatches: [
      {
        teacher: SARI,
        class: X1,
        subject: MTK,
        assigned_hours_per_week: 2,
        scheduled_hours_per_week: 0,
        status: 'unscheduled',
      },
      {
        teacher: { id: 't2', name: 'Pak Budi' },
        class: X2,
        subject: IND,
        assigned_hours_per_week: 0,
        scheduled_hours_per_week: 3,
        status: 'unassigned',
      },
    ],
    unassigned_journals: [
      { teacher: SARI, class: X2, subject: IND, realized_hours: 4, meetings: 2 },
    ],
  }
  const calls = () => get.mock.calls.filter(([url]) => url.endsWith('/realization'))

  it('rencana dan terlaksana per tugas, jadwal tidak cocok, jurnal tanpa tugas', async () => {
    // Laporan hanya membaca: tetap terbuka saat produk tidak aktif.
    login({ active: false })
    api['/teaching-assignments/realization'] = { data: REPORT }
    await open('/teaching-assignments?view=realization')
    expect(calls()).toEqual([
      ['/teaching-assignments/realization', { params: { semester_id: 'sem1' } }],
    ])
    expect(byId('realization-percent').text()).toBe('83,3%')
    expect(byId('realization-basis').text()).toContain('1,2 minggu')
    const row = byId('realization-items').find('tbody tr').text()
    expect(row).toContain('2,4 JP')
    expect(row).toContain('1 pertemuan')
    expect(byId('realization-mismatches').text()).toContain('Belum dijadwalkan')
    expect(byId('realization-mismatches').text()).toContain('Tanpa tugas')
    expect(byId('realization-unassigned').text()).toContain('4 JP (2 pertemuan)')

    await wrapper.find('[aria-label="Cari realisasi"]').setValue('budi')
    expect(byId('realization-mismatches').findAll('tbody tr')).toHaveLength(1)
    expect(byId('realization-unassigned').exists()).toBe(false)
  })

  it('tanggal dikirim bila di dalam semester, diabaikan bila di luar', async () => {
    api['/teaching-assignments/realization'] = { data: REPORT }
    await open('/teaching-assignments?view=realization&until=2026-07-18')
    expect(calls().at(-1)[1].params).toEqual({ semester_id: 'sem1', until: '2026-07-18' })
    await router.push('/teaching-assignments?view=realization&until=2025-01-01')
    await flushPromises()
    expect(calls().at(-1)[1].params).toEqual({ semester_id: 'sem1' })
  })

  it('gagal dimuat: pesan backend dan coba lagi', async () => {
    api['/teaching-assignments/realization'] = new ApiError({ status: 500, message: 'Gangguan' })
    await open('/teaching-assignments?view=realization')
    expect(wrapper.text()).toContain('Gangguan')
    api['/teaching-assignments/realization'] = { data: REPORT }
    await button('Coba lagi').trigger('click')
    await flushPromises()
    expect(byId('realization-percent').text()).toBe('83,3%')
  })
})

describe('AssignmentFormDialog', () => {
  const initial = {
    teacherId: 't1',
    classId: 'c1',
    subjectId: 'mtk',
    hoursPerWeek: 3,
    role: 'main',
  }

  it.each([
    ['ALLOCATION_EXCEEDED', 422, 'JP per minggu'],
    ['MAIN_TEACHER_EXISTS', 409, 'Peran'],
    ['ASSIGNMENT_EXISTS', 409, 'Guru'],
    ['NOT_A_TEACHER', 422, 'Guru'],
  ])('%s tampil di field yang sesuai dengan pesan backend', async (code, status, label) => {
    const message = `pesan ${code}`
    const save = vi.fn().mockRejectedValue(new ApiError({ status, code, message }))
    await render(AssignmentFormDialog, { initial, submit: save })
    await submit()
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ hoursPerWeek: 3, role: 'main' }))
    const field = wrapper.findAll('.form-field').find((f) => f.text().includes(message))
    expect(field.find('label').text()).toContain(label)
    expect(toast.add).not.toHaveBeenCalled()
  })
})

describe('ImportDialog', () => {
  const REPORT = {
    applied: false,
    total: 2,
    created: 1,
    failed: 1,
    rows: [
      { row: 2, teacher: '1985', class: 'X-1', subject: 'MTK', status: 'created', message: '' },
      {
        row: 3,
        teacher: '',
        class: 'X-9',
        subject: 'MTK',
        status: 'failed',
        message: 'guru: wajib diisi',
      },
    ],
  }
  const props = (extra) => ({
    loadTemplate: vi.fn(),
    preview: vi.fn().mockResolvedValue(REPORT),
    apply: vi.fn().mockResolvedValue({ ...REPORT, applied: true }),
    ...extra,
  })

  it('pratinjau menampilkan error per baris, lalu simpan berkas yang sama', async () => {
    const p = props()
    await render(ImportDialog, p)
    expect(byId('import-preview').element.disabled).toBe(true)
    await pickFile('tugas.xls')
    expect(wrapper.text()).toContain('File harus berformat .xlsx')
    await pickFile()
    await byId('import-preview').trigger('click')
    await flushPromises()
    expect(p.apply).not.toHaveBeenCalled()
    expect(byId('import-summary').text()).toContain('1 siap disimpan')
    expect(byId('import-summary').text()).toContain('1 gagal')
    expect(wrapper.text()).toContain('guru: wajib diisi')

    expect(byId('import-apply').text()).toBe('Simpan 1 baris')
    await byId('import-apply').trigger('click')
    await flushPromises()
    expect(p.apply.mock.calls[0][0]).toBe(p.preview.mock.calls[0][0])
    expect(wrapper.emitted('applied')).toHaveLength(1)
    expect(byId('import-summary').text()).toContain('1 tersimpan')
  })

  it('semua baris gagal atau produk tidak aktif: tidak bisa disimpan', async () => {
    await render(ImportDialog, props({ canWrite: false }))
    await pickFile()
    await byId('import-preview').trigger('click')
    await flushPromises()
    expect(byId('import-apply').element.disabled).toBe(true)
    wrapper.unmount()

    const none = { ...REPORT, created: 0, failed: 2 }
    await render(ImportDialog, props({ preview: vi.fn().mockResolvedValue(none) }))
    await pickFile()
    await byId('import-preview').trigger('click')
    await flushPromises()
    expect(byId('import-apply').element.disabled).toBe(true)
  })
})

describe('CopyDialog', () => {
  const copyItem = (extra) => ({
    teacher: 'Bu Sari',
    sourceClass: 'X-1',
    targetClass: 'X-1',
    subject: 'Matematika',
    hours: 4,
    status: 'copied',
    reason: null,
    message: '',
    dutyName: '',
    equivalentHours: 0,
    ...extra,
  })
  const REPORT = {
    crossYear: true,
    applied: false,
    unmappedClasses: ['X-9'],
    assignments: {
      copied: 1,
      skipped: 1,
      items: [
        copyItem({
          sourceClass: 'X-9',
          targetClass: null,
          status: 'skipped',
          reason: 'class_unmapped',
          message: 'Kelas X-9 tidak ada',
        }),
        copyItem(),
      ],
    },
    duties: {
      copied: 1,
      skipped: 0,
      items: [copyItem({ dutyName: 'Wali Kelas', equivalentHours: 2 })],
    },
  }

  it('pratinjau: yang disalin, dilewati beserta alasan, kelas tanpa pasangan; lalu konfirmasi', async () => {
    const preview = vi.fn().mockResolvedValue(REPORT)
    const apply = vi.fn().mockResolvedValue({ ...REPORT, applied: true })
    await render(CopyDialog, {
      targetLabel: 'Genap',
      sourceOptions: [{ value: 'sem1', label: 'Ganjil' }],
      preview,
      apply,
    })
    expect(byId('copy-apply').exists()).toBe(false)
    await byId('copy-preview').trigger('click')
    await flushPromises()
    expect(preview).toHaveBeenCalledWith({ sourceSemesterId: 'sem1', includeDuties: true })
    expect(byId('copy-summary').text()).toContain('1 tugas mengajar akan disalin')
    expect(byId('copy-summary').text()).toContain('1 dilewati')
    expect(byId('copy-unmapped').text()).toContain('X-9')
    expect(wrapper.text()).toContain('Kelas tidak ada di tahun tujuan')

    expect(byId('copy-apply').text()).toBe('Salin 2 tugas')
    await byId('copy-apply').trigger('click')
    await flushPromises()
    expect(apply).toHaveBeenCalledWith({ sourceSemesterId: 'sem1', includeDuties: true })
    expect(wrapper.emitted('applied')).toHaveLength(1)
    expect(byId('copy-apply').exists()).toBe(false)
  })

  it('mengubah pilihan membatalkan pratinjau lama', async () => {
    await render(CopyDialog, {
      sourceOptions: [{ value: 'sem1', label: 'Ganjil' }],
      preview: vi.fn().mockResolvedValue(REPORT),
      apply: vi.fn(),
    })
    await byId('copy-preview').trigger('click')
    await flushPromises()
    await wrapper.find('input[type="checkbox"]').setValue(false)
    await flushPromises()
    expect(byId('copy-apply').exists()).toBe(false)
    expect(byId('copy-preview').exists()).toBe(true)
  })
})

describe('SkDialog', () => {
  const settings = { principalName: 'Drs. Ahmad', principalNip: '1968', skCity: 'Semarang' }

  it('terisi dari pengaturan dan mengirim isian ke unduhan', async () => {
    const save = vi.spyOn(downloads, 'downloadBlob').mockImplementation(() => {})
    const blob = new Blob(['%PDF'])
    const download = vi.fn().mockResolvedValue({ blob, filename: 'sk.pdf' })
    await render(SkDialog, { loadSettings: async () => settings, download })
    await wrapper.find('input[name="skNumber"]').setValue('421/1')
    await submit()
    expect(download).toHaveBeenCalledWith({
      skNumber: '421/1',
      skDate: '2026-07-20',
      principalName: 'Drs. Ahmad',
      principalNip: '1968',
      city: 'Semarang',
      format: 'pdf',
    })
    expect(save).toHaveBeenCalledWith(blob, 'sk.pdf')
  })

  it('pengaturan gagal dimuat: tetap bisa diunduh; error field tampil di form', async () => {
    const download = vi.fn().mockRejectedValue(
      new ApiError({
        status: 400,
        message: 'Validasi gagal',
        fieldErrors: { skNumber: 'maksimal 100 karakter' },
      }),
    )
    await render(SkDialog, { loadSettings: () => Promise.reject(new Error('403')), download })
    await submit()
    expect(download).toHaveBeenCalled()
    expect(wrapper.text()).toContain('maksimal 100 karakter')
  })
})

describe('Tugas Tambahan', () => {
  it('IN_USE saat menghapus jenis: pesan backend tampil', async () => {
    const message = 'Jenis tugas tambahan sudah dipakai; nonaktifkan saja'
    del.mockRejectedValue(new ApiError({ status: 409, code: 'IN_USE', message }))
    await open('/additional-duties?view=types')
    await wrapper.find('[aria-label="Hapus Wali Kelas"]').trigger('click')
    await flushPromises()
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ detail: message }))
  })

  it('DUTY_EXISTS tampil di nama tugas', async () => {
    const message = 'Guru ini sudah memegang tugas tambahan dengan nama yang sama'
    const save = vi
      .fn()
      .mockRejectedValue(new ApiError({ status: 409, code: 'DUTY_EXISTS', message }))
    await render(DutyDialog, {
      duty: {
        id: 'x',
        teacher: { id: 't1', name: 'Bu Sari' },
        dutyTypeId: null,
        name: 'Wali',
        equivalentHours: 2,
        notes: '',
      },
      submit: save,
    })
    await submit()
    const field = wrapper.findAll('.form-field').find((f) => f.text().includes(message))
    expect(field.find('label').text()).toContain('Nama tugas')
  })

  it.each([',', '.'])('JP setara 1%s5 dibaca satu setengah, bukan 15', async (separator) => {
    const save = vi.fn()
    await render(DutyTypeDialog, {
      dutyType: { name: 'Wali Kelas', defaultEquivalentHours: null, isActive: true },
      submit: save,
    })
    // Vue mengabaikan event yang tidak lebih baru dari pemasangan listener; jam di test dibekukan.
    vi.setSystemTime(Date.now() + 1000)
    const input = wrapper.find('.p-inputnumber input')
    for (const key of ['1', separator, '5']) await input.trigger('keypress', { key })
    expect(input.element.value).toBe('1,5')
    await input.trigger('blur')
    await submit()
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ defaultEquivalentHours: 1.5 }))
  })

  it('JP setara ditempel 2.5 dibaca dua setengah, bukan 25', async () => {
    await render(DutyTypeDialog, {
      dutyType: { name: 'Wali Kelas', defaultEquivalentHours: null, isActive: true },
      submit: vi.fn(),
    })
    vi.setSystemTime(Date.now() + 1000)
    const input = wrapper.find('.p-inputnumber input')
    await input.trigger('paste', { clipboardData: { getData: () => ' 2.5 ' } })
    await flushPromises()
    expect(input.element.value).toBe('2,5')
  })

  it('produk tidak aktif: tombol nonaktif', async () => {
    login({ active: false })
    await open('/additional-duties?view=types')
    expect(byId('duty-type-add').element.disabled).toBe(true)
    expect(wrapper.find('[aria-label="Ubah Wali Kelas"]').element.disabled).toBe(true)
  })
})

describe('Rekap dan beban saya', () => {
  const load = (name, total, status) => ({
    teacher: { id: name, name, username: name },
    teaching_hours: total,
    duty_hours: 0,
    total_hours: total,
    assignments: 1,
    classes: 1,
    status,
  })
  beforeEach(() => {
    api['/workload'] = {
      data: {
        thresholds: { min_weekly_hours: 24, max_weekly_hours: 40 },
        summary: { teachers: 3, below: 1, ok: 1, above: 1 },
        items: [load('Ani', 10, 'below'), load('Budi', 24, 'ok'), load('Cici', 42, 'above')],
      },
    }
  })

  it('penanda di bawah/sesuai/di atas ambang; filter status', async () => {
    await open('/workload-recap')
    expect(await seriousViolations(document.body)).toEqual([])
    const rows = wrapper.findAll('tbody tr').map((r) => r.text())
    expect(rows[0]).toContain('Di bawah ambang')
    expect(rows[1]).toContain('Sesuai')
    expect(rows[2]).toContain('Di atas ambang')
    expect(byId('thresholds').text()).toContain('24–40')
    await router.push('/workload-recap?status=above')
    await flushPromises()
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
  })

  it('produk tidak aktif: pengaturan nonaktif, ekspor tetap bisa', async () => {
    login({ active: false })
    await open('/workload-recap')
    expect(byId('workload-settings').element.disabled).toBe(true)
    expect(byId('workload-export').element.disabled).toBe(false)
  })

  it('pengaturan: memuat nilai tersimpan dan mengirim semua isian', async () => {
    api['/workload/settings'] = {
      data: {
        min_weekly_hours: 20,
        max_weekly_hours: 36,
        principal_name: 'Drs. Ahmad',
        principal_nip: null,
        sk_city: null,
      },
    }
    await open('/workload-recap')
    await byId('workload-settings').trigger('click')
    await flushPromises()
    await wrapper.find('input[name="skCity"]').setValue('Semarang')
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(put).toHaveBeenCalled())
    expect(put).toHaveBeenCalledWith('/workload/settings', {
      min_weekly_hours: 20,
      max_weekly_hours: 36,
      principal_name: 'Drs. Ahmad',
      principal_nip: '',
      sk_city: 'Semarang',
    })
  })

  it('guru: tugas, tugas tambahan, dan total', async () => {
    login({ role: 'teacher' })
    api['/semesters'] = { data: SEMESTERS }
    api['/semesters/active'] = { data: { ...SEMESTERS[0], academic_year_name: '2026/2027' } }
    api['/workload/me'] = {
      data: {
        ...load('Bu Sari', 2, 'below'),
        duty_hours: 1.5,
        total_hours: 3.5,
        thresholds: { min_weekly_hours: 24, max_weekly_hours: 40 },
        assignments: [ASSIGNMENT],
        duties: [{ id: 'd1', teacher: SARI, name: 'Wali Kelas X-1', equivalent_hours: 1.5 }],
      },
    }
    api['/teaching-assignments/me/realization'] = {
      data: {
        until: '2026-07-20',
        effective_weeks: 1.2,
        summary: { planned_hours: 2.4, realized_hours: 3, percent: 125 },
        items: [
          {
            assignment_id: 'as1',
            planned_hours: 2.4,
            realized_hours: 3,
            meetings: 2,
            percent: 125,
            scheduled_hours_per_week: 1,
            schedule_status: 'under',
          },
        ],
        unassigned_journals: [{ teacher: SARI, class: X2, subject: IND, realized_hours: 4 }],
      },
    }
    await open('/my-teaching-load')
    expect(await seriousViolations(document.body)).toEqual([])
    expect(get).toHaveBeenCalledWith('/teaching-assignments/me/realization', {
      params: { semester_id: 'sem1' },
    })
    expect(byId('my-realization').text()).toContain('125%')
    expect(byId('realization-as1').text()).toContain('Terlaksana 3 dari 2,4 JP (125%), 2 pertemuan')
    expect(wrapper.text()).toContain('Di jadwal 1 JP, tugas 2 JP per minggu')
    expect(byId('my-unassigned').text()).toContain('Bahasa Indonesia X-2 (4 JP)')
    expect(byId('my-teaching').text()).toBe('2')
    expect(byId('my-total').text()).toBe('3,5')
    expect(wrapper.text()).toContain('Di bawah ambang')
    expect(wrapper.text()).toContain('Matematika')
    expect(wrapper.text()).toContain('Wali Kelas X-1')
    expect(button('Tambah')).toBeUndefined()

    // Realisasi gagal: tugas dan total tetap tampil.
    wrapper.unmount()
    api['/teaching-assignments/me/realization'] = new ApiError({ status: 500, message: 'Gangguan' })
    await open('/my-teaching-load')
    expect(byId('my-total').text()).toBe('3,5')
    expect(byId('my-realization').exists()).toBe(false)
    expect(wrapper.text()).toContain('Realisasi JP tidak dapat dimuat: Gangguan')
  })
})

describe('aksesibilitas (axe)', () => {
  it.each([
    '/curriculum-structure',
    '/teaching-assignments',
    '/teaching-assignments?view=list',
    '/additional-duties',
  ])('%s tanpa pelanggaran serius', async (path) => {
    await open(path)
    expect(wrapper.text()).not.toContain('GET tak terduga')
    expect(await seriousViolations(document.body)).toEqual([])
  })
})
