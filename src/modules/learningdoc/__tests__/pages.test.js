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
import RequirementsPanel from '../components/RequirementsPanel.vue'
import routes from '../routes'

const toast = { add: vi.fn() }
vi.mock('primevue/usetoast', () => ({ useToast: () => toast }))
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

const SEMESTER = {
  id: 'sem1',
  academic_year_id: 'y1',
  academic_year_name: '2026/2027',
  term: 1,
  start_date: '2026-07-13',
  end_date: '2026-12-19',
  is_active: true,
}
const PROTA = { id: 'dt1', code: 'PROTA', name: 'Program Tahunan', scope: 'subject' }
const MODUL = { id: 'dt2', code: 'MODUL', name: 'Modul Ajar', scope: 'class' }
const MTK = { id: 'mtk', code: 'MTK', name: 'Matematika' }
const IND = { id: 'ind', code: 'IND', name: 'Bahasa Indonesia' }
const SARI = { id: 't1', name: 'Bu Sari', username: '1985' }
const BUDI = { id: 't2', name: 'Pak Budi', username: '1986' }

const obligation = (extra) => ({
  doc_type: PROTA,
  required: true,
  due_date: '2026-08-15',
  overdue: false,
  teacher: SARI,
  subject: MTK,
  grade_level: 10,
  classes: ['X-1', 'X-2'],
  status: 'pending',
  submission_id: null,
  version: 0,
  file_count: 0,
  review_note: null,
  ...extra,
})
const submission = (extra) => ({
  id: 'sub1',
  doc_type: PROTA,
  teacher: SARI,
  subject: MTK,
  grade_level: 10,
  status: 'submitted',
  version: 1,
  file_count: 1,
  submitted_at: '2026-07-20T03:00:00Z',
  review_note: null,
  ...extra,
})
const PDF = {
  media_id: 'f1',
  original_name: 'prota.pdf',
  mime_type: 'application/pdf',
  size_bytes: 2048,
  uploaded_at: '2026-07-20T02:00:00Z',
}
const DOCX = {
  ...PDF,
  media_id: 'f2',
  original_name: 'modul.docx',
  mime_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}
const detail = (extra) => submission({ files: [PDF], history: [], ...extra })

let api
let get
let post
let put
let del
let wrapper
let router

function login({ role = 'school_admin', active = true, permissions } = {}) {
  const auth = useAuthStore()
  const full = { view: true, create: true, update: true, delete: true }
  auth.accessToken = 'tok'
  auth.user = { id: 'u1', name: 'Pengguna', school: { id: 's1', name: 'SMA 1' } }
  auth.permissions =
    permissions ??
    (role === 'teacher'
      ? { my_learning_docs: full }
      : {
          learning_doc_types: full,
          learning_doc_review: { view: true, update: true },
          learning_doc_recap: { view: true },
        })
  useProductStore().statuses = { admin: { product: 'admin', active, state: 'active' } }
}
async function open(path) {
  await router.push(path)
  wrapper = mount(RouterView, {
    attachTo: document.body,
    global: {
      plugins: [router, PrimeVue],
      stubs: { teleport: true, transition: false, BaseChart: true },
    },
  })
  await flushPromises()
}
const byId = (id) => wrapper.find(`[data-testid="${id}"]`)
const click = async (target) => {
  await (typeof target === 'string' ? byId(target) : target).trigger('click')
  await flushPromises()
}
const label = (text) => wrapper.find(`[aria-label="${text}"]`)
const disabled = (target) => target.element.disabled
const ok = (data) => ({ data: { data } })

beforeEach(() => {
  setActivePinia(createPinia())
  localStorage.clear()
  toast.add.mockClear()
  asked.mockClear()
  answer = true
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  router = createRouter({ history: createMemoryHistory(), routes })
  api = { '/semesters': [SEMESTER], '/semesters/active': SEMESTER }
  get = vi.spyOn(http, 'get').mockImplementation(async (url) => {
    const body = api[url]
    if (body instanceof Error) throw body
    if (body === undefined) throw new ApiError({ status: 404, message: `GET tak terduga: ${url}` })
    return { data: { data: body }, headers: {} }
  })
  post = vi.spyOn(http, 'post')
  put = vi.spyOn(http, 'put')
  del = vi.spyOn(http, 'delete')
  login()
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.unstubAllGlobals()
})

describe('Perangkat Saya', () => {
  const item = 'obligation-dt1:mtk:10'
  const pick = async (...files) => {
    const input = wrapper.find('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: files, configurable: true })
    await input.trigger('change')
    await flushPromises()
  }
  const pdf = (name) => new File(['%PDF'], name)
  beforeEach(() => {
    login({ role: 'teacher' })
    api['/learning-docs/me'] = {
      summary: { required: 3, pending: 2, revision: 1, approved: 0, overdue: 1 },
      items: [
        obligation(),
        obligation({
          doc_type: MODUL,
          class: { id: 'c1', name: 'X-1' },
          classes: undefined,
          status: 'revision',
          overdue: true,
          submission_id: 'sub2',
          file_count: 1,
          review_note: 'Lengkapi asesmen',
        }),
        obligation({ subject: IND, required: false, due_date: null, status: 'approved' }),
      ],
    }
  })

  it('kewajiban per mapel-tingkat dengan status, batas waktu, dan catatan revisi', async () => {
    await open('/my-learning-docs')
    expect(await seriousViolations(document.body)).toEqual([])
    expect(get).toHaveBeenCalledWith('/learning-docs/me', { params: { semester_id: 'sem1' } })
    expect(wrapper.findAll('h2').map((h) => h.text())).toEqual([
      'Matematika · Tingkat 10 (X-1, X-2)',
      'Bahasa Indonesia · Tingkat 10 (X-1, X-2)',
    ])
    expect(byId(item).text()).toContain('Belum dikumpulkan')
    expect(byId(item).text()).toContain('Batas 15 Agustus 2026')
    const revision = byId('obligation-dt2:mtk:c1').text()
    expect(revision).toContain('Kelas X-1')
    expect(revision).toContain('Perlu revisi')
    expect(revision).toContain('Lewat batas')
    expect(revision).toContain('Lengkapi asesmen')
    expect(byId('obligation-dt1:ind:10').text()).toContain('Opsional')
    expect(byId('obligation-dt1:ind:10').text()).toContain('Tanpa batas waktu')

    await router.push('/my-learning-docs?show=overdue')
    await flushPromises()
    expect(wrapper.findAll('.doc-item')).toHaveLength(1)
  })

  it('unggah beberapa berkas satu per satu, yang tidak valid ditolak, lalu ajukan', async () => {
    await open('/my-learning-docs')
    await click(item)
    expect(disabled(byId('doc-submit'))).toBe(true)
    post.mockResolvedValueOnce(ok(detail({ status: 'pending', version: 0 })))
    post.mockResolvedValueOnce(ok(detail({ status: 'pending', version: 0, files: [PDF, DOCX] })))
    await pick(pdf('prota.pdf'), pdf('lama.doc'), pdf('modul.docx'))

    expect(post).toHaveBeenCalledTimes(2)
    const [url, form, config] = post.mock.calls[0]
    expect(url).toBe('/learning-docs/me/files')
    expect(config.params).toEqual({ semester_id: 'sem1' })
    expect(Object.fromEntries(form)).toMatchObject({
      doc_type_id: 'dt1',
      subject_id: 'mtk',
      grade_level: '10',
    })
    expect(form.has('class_id')).toBe(false)
    expect(byId('doc-files').text()).toContain('modul.docx')
    expect(byId('doc-upload-errors').text()).toContain('lama.doc')

    post.mockResolvedValueOnce(ok(detail()))
    await wrapper.find('textarea').setValue(' Mohon diperiksa ')
    await click('doc-submit')
    expect(post).toHaveBeenLastCalledWith('/learning-docs/me/submissions/sub1/submit', {
      note: 'Mohon diperiksa',
    })
    expect(byId('doc-submit').exists()).toBe(false)
  })

  it('satuan per kelas mengirim class_id', async () => {
    api['/learning-docs/me/submissions/sub2'] = detail({ id: 'sub2', status: 'revision' })
    await open('/my-learning-docs')
    await click('obligation-dt2:mtk:c1')
    post.mockResolvedValue(ok(detail({ id: 'sub2', status: 'revision' })))
    await pick(pdf('a.pdf'))
    const form = post.mock.calls[0][1]
    expect(form.get('class_id')).toBe('c1')
    expect(form.has('grade_level')).toBe(false)
  })

  it('berkas ditolak server: yang lain lanjut; terkunci: sisanya berhenti', async () => {
    await open('/my-learning-docs')
    await click(item)
    const unsupported = 'Isi berkas tidak sesuai dengan ekstensi .pdf'
    post.mockRejectedValueOnce(new ApiError({ status: 415, message: unsupported }))
    post.mockRejectedValueOnce(
      new ApiError({ status: 409, code: 'LEARNING_DOC_LOCKED', message: 'Sedang diverifikasi' }),
    )
    await pick(pdf('1.pdf'), pdf('2.pdf'), pdf('3.pdf'))
    expect(post).toHaveBeenCalledTimes(2)
    const errors = byId('doc-upload-errors').text()
    expect(errors).toContain(unsupported)
    expect(errors).toContain('2.pdf: Sedang diverifikasi')
    expect(errors).toContain('3.pdf: Belum diunggah')
  })

  it('revisi: catatan dan riwayat tampil, hapus berkas, ajukan ulang', async () => {
    api['/learning-docs/me/submissions/sub2'] = detail({
      id: 'sub2',
      status: 'revision',
      review_note: 'Lengkapi asesmen',
      reviewer: { id: 'a', name: 'Pak Admin' },
      files: [PDF, DOCX],
      history: [
        {
          action: 'submit',
          version: 1,
          actor: SARI,
          note: null,
          created_at: '2026-07-20T03:00:00Z',
        },
        {
          action: 'revision',
          version: 1,
          actor: { id: 'a', name: 'Pak Admin' },
          note: 'Lengkapi asesmen',
          created_at: '2026-07-21T03:00:00Z',
        },
      ],
    })
    await open('/my-learning-docs')
    await click('obligation-dt2:mtk:c1')
    expect(byId('doc-review-note').text()).toContain('Catatan Pak Admin: Lengkapi asesmen')
    // Terbaru di atas.
    expect(wrapper.findAll('.doc-history li').map((li) => li.find('strong').text())).toEqual([
      'Diminta revisi',
      'Diajukan',
    ])
    del.mockResolvedValue(ok(detail({ id: 'sub2', status: 'revision' })))
    await click(label('Hapus modul.docx'))
    expect(asked).toHaveBeenCalledOnce()
    expect(del).toHaveBeenCalledWith('/learning-docs/me/submissions/sub2/files/f2')
    expect(byId('doc-files').text()).not.toContain('modul.docx')
    expect(byId('doc-submit').text()).toBe('Ajukan ulang')
  })

  it('produk tidak aktif: isi tetap terbaca, unggah, hapus, dan ajukan nonaktif', async () => {
    login({ role: 'teacher', active: false })
    api['/learning-docs/me/submissions/sub2'] = detail({ id: 'sub2', status: 'revision' })
    await open('/my-learning-docs')
    await click('obligation-dt2:mtk:c1')
    expect(byId('doc-files').text()).toContain('prota.pdf')
    expect(disabled(byId('doc-upload'))).toBe(true)
    expect(disabled(byId('doc-submit'))).toBe(true)
    expect(disabled(label('Hapus prota.pdf'))).toBe(true)
    expect(disabled(wrapper.find('input[type="file"]'))).toBe(true)
  })
})

describe('Verifikasi Perangkat', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('%PDF')))
    URL.createObjectURL = vi.fn(() => 'blob:pratinjau')
    URL.revokeObjectURL = vi.fn()
    api['/learning-docs/submissions'] = {
      items: [
        submission(),
        submission({ id: 'sub2', teacher: BUDI, subject: IND }),
        submission({ id: 'sub3', status: 'approved' }),
      ],
    }
    api['/learning-docs/submissions/sub1'] = detail({ files: [DOCX, PDF] })
    api['/learning-docs/submissions/sub1/files/f1/url'] = { url: 'https://minio/f1?sig' }
  })
  const rows = () => wrapper.findAll('tbody tr')

  it('antrean: bawaan yang menunggu; filter guru dan status dari isinya', async () => {
    await open('/learning-doc-review')
    expect(await seriousViolations(document.body)).toEqual([])
    expect(get).toHaveBeenCalledWith('/learning-docs/submissions', {
      params: { semester_id: 'sem1', status: 'submitted,revision,approved,pending' },
    })
    expect(rows()).toHaveLength(2)
    await router.push('/learning-doc-review?teacher_id=t2')
    await flushPromises()
    expect(rows()).toHaveLength(1)
    expect(rows()[0].text()).toContain('Pak Budi')
    await router.push('/learning-doc-review?status=all')
    await flushPromises()
    expect(rows()).toHaveLength(3)
  })

  it('detail: PDF pertama dipratinjau dari isi berkas; Office hanya diunduh', async () => {
    await open('/learning-doc-review')
    await click(label('Periksa Program Tahunan Bu Sari Matematika · Tingkat 10'))
    expect(router.currentRoute.value.query.doc).toBe('sub1')
    expect(fetch).toHaveBeenCalledWith('https://minio/f1?sig')
    expect(URL.createObjectURL.mock.calls[0][0].type).toBe('application/pdf')
    expect(byId('file-preview').find('iframe').attributes('src')).toBe('blob:pratinjau')

    await click(byId('review-files').find('button'))
    expect(byId('file-preview').find('iframe').exists()).toBe(false)
    expect(byId('file-preview').text()).toContain('Unduh berkas')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:pratinjau')
  })

  it('pratinjau gagal: tetap bisa diunduh', async () => {
    fetch.mockRejectedValue(new TypeError('CORS'))
    await open('/learning-doc-review?doc=sub1')
    expect(byId('file-preview').text()).toContain('Pratinjau tidak dapat dimuat')
    expect(byId('file-preview').text()).toContain('Unduh berkas')
  })

  it('minta revisi wajib bercatatan; terima tanpa catatan', async () => {
    await open('/learning-doc-review?doc=sub1')
    await click('review-revision')
    expect(post).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Catatan wajib diisi')
    await wrapper.find('textarea').setValue('Lengkapi asesmen')
    post.mockResolvedValue(ok(detail({ status: 'revision', review_note: 'Lengkapi asesmen' })))
    await click('review-revision')
    expect(post).toHaveBeenCalledWith('/learning-docs/submissions/sub1/revision', {
      note: 'Lengkapi asesmen',
    })
    // Menunggu guru: tidak ada aksi lagi, antrean dimuat ulang.
    expect(byId('review-approve').exists()).toBe(false)
    expect(get.mock.calls.filter(([url]) => url === '/learning-docs/submissions')).toHaveLength(2)
  })

  it('terima, lalu buka ulang dengan alasan', async () => {
    await open('/learning-doc-review?doc=sub1')
    post.mockResolvedValueOnce(ok(detail({ status: 'approved' })))
    await click('review-approve')
    expect(post).toHaveBeenCalledWith('/learning-docs/submissions/sub1/approve', { note: '' })
    await click('review-reopen')
    expect(post).toHaveBeenCalledOnce()
    await wrapper.find('textarea').setValue('Salah semester')
    post.mockResolvedValueOnce(ok(detail({ status: 'revision' })))
    await click('review-reopen')
    expect(post).toHaveBeenLastCalledWith('/learning-docs/submissions/sub1/reopen', {
      note: 'Salah semester',
    })
  })

  it('sudah diproses peninjau lain: pesan backend dan status terbaru', async () => {
    await open('/learning-doc-review?doc=sub1')
    const message = 'Hanya perangkat yang sudah diajukan yang dapat diverifikasi'
    post.mockRejectedValue(
      new ApiError({ status: 409, code: 'LEARNING_DOC_STATUS_INVALID', message }),
    )
    api['/learning-docs/submissions/sub1'] = detail({ status: 'approved' })
    await click('review-approve')
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ detail: message }))
    expect(byId('review-reopen').exists()).toBe(true)
  })

  it('perangkat sendiri: tombol nonaktif dengan penjelasan, di antrean ditandai', async () => {
    useAuthStore().user = { id: 't1', name: 'Bu Sari', school: { id: 's1' } }
    await open('/learning-doc-review')
    expect(label('Lihat Program Tahunan Bu Sari Matematika · Tingkat 10').exists()).toBe(true)
    expect(wrapper.text()).toContain('Perangkat Anda')
    await router.push('/learning-doc-review?doc=sub1')
    await flushPromises()
    expect(byId('review-own').text()).toContain('Verifikasi harus dilakukan peninjau lain')
    for (const id of ['review-approve', 'review-revision']) {
      expect(disabled(byId(id))).toBe(true)
      expect(byId(id).attributes('aria-describedby')).toBe(byId('review-own').attributes('id'))
    }
    expect(wrapper.find('textarea').exists()).toBe(false)
    // Kolom kanan saja: axe tidak bisa memeriksa iframe pratinjau di jsdom.
    expect(await seriousViolations(byId('review-own').element.parentElement)).toEqual([])
    wrapper.unmount()
    api['/learning-docs/submissions/sub1'] = detail({ status: 'approved' })
    await open('/learning-doc-review?doc=sub1')
    expect(disabled(byId('review-reopen'))).toBe(true)
    expect(post).not.toHaveBeenCalled()
  })

  it('LEARNING_DOC_SELF_REVIEW dari backend: pesan tampil dan tombol ikut terkunci', async () => {
    await open('/learning-doc-review?doc=sub1')
    expect(byId('review-own').exists()).toBe(false)
    const message = 'Anda tidak dapat memverifikasi perangkat milik sendiri'
    post.mockRejectedValue(new ApiError({ status: 403, code: 'LEARNING_DOC_SELF_REVIEW', message }))
    await click('review-approve')
    expect(toast.add).toHaveBeenCalledWith(
      expect.objectContaining({ summary: 'Perangkat Anda sendiri', detail: message }),
    )
    expect(byId('review-own').exists()).toBe(true)
    expect(disabled(byId('review-approve'))).toBe(true)
  })

  it('produk tidak aktif: tombol nonaktif; tanpa hak ubah: tanpa tombol', async () => {
    login({ active: false })
    await open('/learning-doc-review?doc=sub1')
    expect(disabled(byId('review-approve'))).toBe(true)
    expect(disabled(byId('review-revision'))).toBe(true)
    wrapper.unmount()
    // Hak dari menu, bukan dari kode role.
    login({ permissions: { learning_doc_review: { view: true } } })
    await open('/learning-doc-review?doc=sub1')
    expect(wrapper.text()).toContain('prota.pdf')
    expect(byId('review-approve').exists()).toBe(false)
  })
})

describe('Rekap Kelengkapan', () => {
  const counts = {
    required: 4,
    pending: 1,
    submitted: 1,
    revision: 0,
    approved: 2,
    overdue: 1,
    completion_percent: 50,
    progress_percent: 75,
  }
  beforeEach(() => {
    api['/learning-docs/completeness'] = {
      today: '2026-08-20',
      school: counts,
      by_teacher: [{ teacher: SARI, ...counts }],
      by_subject: [{ subject: MTK, ...counts }],
      by_doc_type: [{ doc_type: PROTA, due_date: '2026-08-15', ...counts }],
    }
  })

  it('sekolah, per guru, per jenis, jumlah terlambat, dan grafik', async () => {
    await open('/learning-doc-recap')
    expect(await seriousViolations(document.body)).toEqual([])
    expect(byId('recap-percent').text()).toBe('50%')
    expect(byId('recap-overdue').text()).toBe('1')
    expect(byId('recap-table').text()).toContain('Bu Sari')
    const chart = wrapper.findComponent({ name: 'BaseChart' })
    expect(chart.props('data').labels).toEqual(['Bu Sari'])
    const approved = chart.props('data').datasets.find((d) => d.label === 'Diterima')
    expect(approved.data).toEqual([2])
    await router.push('/learning-doc-recap?by=type')
    await flushPromises()
    expect(byId('recap-table').text()).toContain('batas 15 Agustus 2026')
  })

  it('ekspor Excel tetap bisa saat produk tidak aktif', async () => {
    login({ active: false })
    const blob = new Blob(['x'])
    api['/learning-docs/completeness/export'] = null
    const save = vi.spyOn(downloads, 'downloadBlob').mockImplementation(() => {})
    await open('/learning-doc-recap')
    get.mockResolvedValueOnce({ data: blob, headers: {} })
    await click('recap-export')
    expect(get).toHaveBeenLastCalledWith(
      '/learning-docs/completeness/export',
      expect.objectContaining({ params: { semester_id: 'sem1' }, responseType: 'blob' }),
    )
    expect(save.mock.calls[0][0]).toBe(blob)
    expect(save.mock.calls[0][1]).toMatch(/^rekap-perangkat_.*2026-2027.*\.xlsx$/)
  })

  it('tanpa kewajiban wajib: penjelasan, bukan 0%', async () => {
    api['/learning-docs/completeness'] = { school: {} }
    await open('/learning-doc-recap')
    expect(wrapper.text()).toContain('Belum ada perangkat wajib')
  })
})

describe('Jenis Perangkat', () => {
  const TYPE = { ...PROTA, description: null, is_required: true, sort_order: 10, is_active: true }
  beforeEach(() => {
    api['/learning-doc-types'] = [TYPE, { ...TYPE, ...MODUL, is_active: false }]
    api['/learning-doc-requirements'] = {
      items: [
        { doc_type: PROTA, is_required: true, is_active: true, due_date: null },
        { doc_type: MODUL, is_required: true, is_active: false, due_date: null },
      ],
    }
  })

  it('muat preset: jumlah ditambahkan dan dilewati', async () => {
    await open('/learning-doc-types')
    expect(await seriousViolations(document.body)).toEqual([])
    await click('preset-open')
    await wrapper.findAll('input[type="radio"]')[1].setValue(true)
    post.mockResolvedValue(ok({ created: ['RPP', 'SILABUS'], skipped: ['PROTA'] }))
    await click('preset-apply')
    expect(post).toHaveBeenCalledWith('/learning-doc-types/presets', { preset: 'k13' })
    expect(toast.add.mock.calls[0][0].detail).toContain('2 jenis perangkat ditambahkan, 1 dilewati')
  })

  it('tambah: 409 tampil di kode; ubah satuan yang sudah dipakai tampil di satuan', async () => {
    const save = async (status) => {
      await wrapper.find('form').trigger('submit')
      await vi.waitFor(async () => {
        await flushPromises()
        expect(wrapper.text()).toContain(status)
      })
      return wrapper
        .findAll('.form-field')
        .find((f) => f.text().includes(status))
        .find('label')
        .text()
    }
    await open('/learning-doc-types')
    await click('doc-type-add')
    await wrapper.find('input[name="code"]').setValue('PROTA')
    await wrapper.find('input[name="name"]').setValue('Program Tahunan')
    post.mockRejectedValue(new ApiError({ status: 409, message: 'Kode sudah dipakai' }))
    expect(await save('Kode sudah dipakai')).toContain('Kode')
    expect(post.mock.calls[0][1]).toEqual({
      code: 'PROTA',
      name: 'Program Tahunan',
      description: '',
      scope: 'subject',
      is_required: true,
      sort_order: 20,
      is_active: true,
    })
    wrapper.unmount()

    await open('/learning-doc-types')
    await click(label('Ubah Program Tahunan'))
    put.mockRejectedValue(new ApiError({ status: 409, code: 'IN_USE', message: 'Sudah dipakai' }))
    expect(await save('Sudah dipakai')).toContain('Satuan')
  })

  it('batas waktu: hanya perubahan yang dikirim, jenis nonaktif tidak diatur', async () => {
    await open('/learning-doc-types?view=semester')
    const panel = () => wrapper.findComponent(RequirementsPanel)
    expect(panel().text()).toContain('Program Tahunan')
    expect(panel().text()).not.toContain('Modul Ajar')
    expect(disabled(byId('requirements-save'))).toBe(true)

    panel()
      .findComponent({ name: 'DatePicker' })
      .vm.$emit('update:modelValue', new Date(2026, 7, 15))
    await flushPromises()
    // Belum disimpan: pindah halaman harus dikonfirmasi.
    answer = false
    await router.push('/learning-doc-recap')
    expect(router.currentRoute.value.path).toBe('/learning-doc-types')

    put.mockResolvedValue(
      ok({
        items: [{ doc_type: PROTA, is_required: true, is_active: true, due_date: '2026-08-15' }],
      }),
    )
    await click('requirements-save')
    expect(put).toHaveBeenCalledWith(
      '/learning-doc-requirements',
      { items: [{ doc_type_id: 'dt1', due_date: '2026-08-15', is_active: true }] },
      { params: { semester_id: 'sem1' } },
    )
    expect(disabled(byId('requirements-save'))).toBe(true)
  })

  it('pengecualian semester dikirim sebagai is_active false', async () => {
    await open('/learning-doc-types?view=semester')
    await wrapper.find('input[type="checkbox"]').setValue(false)
    put.mockResolvedValue(ok({ items: [] }))
    await click('requirements-save')
    expect(put.mock.calls[0][1].items).toEqual([
      { doc_type_id: 'dt1', due_date: null, is_active: false },
    ])
  })

  it('produk tidak aktif: semua tombol tulis nonaktif', async () => {
    login({ active: false })
    await open('/learning-doc-types')
    for (const target of [
      byId('preset-open'),
      byId('doc-type-add'),
      label('Ubah Program Tahunan'),
      label('Hapus Program Tahunan'),
    ])
      expect(disabled(target)).toBe(true)
    await router.push('/learning-doc-types?view=semester')
    await flushPromises()
    expect(disabled(wrapper.find('input[type="checkbox"]'))).toBe(true)
    expect(disabled(byId('requirements-save'))).toBe(true)
  })
})
