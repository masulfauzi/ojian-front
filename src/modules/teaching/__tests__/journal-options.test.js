import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import Select from 'primevue/select'
import Tooltip from 'primevue/tooltip'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { http } from '@/shared/api/http'
import { useAuthStore } from '@/modules/auth'
import JournalFormDialog from '../components/JournalFormDialog.vue'
import JournalTable from '../components/JournalTable.vue'
import { getJournalOptions, toJournal } from '../api/journal.api'
import routes from '../routes'
import { assignedClasses, assignedSubjects, isOutside } from '../utils/assignedPairs'

const toast = { add: vi.fn() }
vi.mock('primevue/usetoast', () => ({ useToast: () => toast }))
vi.mock('primevue/useconfirm', () => ({ useConfirm: () => ({ require: vi.fn() }) }))

const X1 = { id: 'c1', name: 'X-1' }
const X2 = { id: 'c2', name: 'X-2' }
const MTK = { id: 'mtk', name: 'Matematika' }
const IPA = { id: 'ipa', name: 'IPA' }
const IND = { id: 'ind', name: 'Bahasa Indonesia' }
const PAIRS = [
  { class: X1, subject: MTK },
  { class: X1, subject: IPA },
  { class: X2, subject: MTK },
]
const ALL = {
  classOptions: ['c1', 'c2', 'c3'].map((value) => ({ value, label: value })),
  subjectOptions: ['mtk', 'ipa', 'ind'].map((value) => ({ value, label: value })),
}
const WARNING = 'Kelas dan mapel ini tidak ada di pembagian tugas mengajar Anda pada semester ini'
const JOURNAL = {
  id: 'j1',
  journal_date: '2026-07-20',
  period_from: 1,
  period_to: 2,
  class: X1,
  subject: IND,
  topic: 'Teks laporan',
  editable: true,
  outside_assignment: true,
  warning: WARNING,
}

let wrapper
beforeEach(() => {
  toast.add.mockClear()
  localStorage.clear()
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

const global = (plugins = []) => ({
  plugins: [PrimeVue, ...plugins],
  directives: { tooltip: Tooltip },
  stubs: { teleport: true, transition: false },
})
async function open(props) {
  wrapper = mount(JournalFormDialog, {
    props: { visible: false, today: '2026-07-20', submit: vi.fn(), ...ALL, ...props },
    attachTo: document.body,
    global: global(),
  })
  await wrapper.setProps({ visible: true })
  await flushPromises()
}
const select = (index) => wrapper.findAllComponents(Select)[index]
const values = (index) =>
  select(index)
    .props('options')
    .map((o) => o.value)
async function choose(index, value) {
  select(index).vm.$emit('update:modelValue', value)
  await flushPromises()
}
const outside = () => wrapper.find('[data-testid="journal-outside"]').exists()

describe('pasangan tugas mengajar', () => {
  it('pilihan unik per kelas; penilaian di luar tugas', () => {
    expect(assignedClasses(PAIRS).map((o) => o.label)).toEqual(['X-1', 'X-2'])
    expect(assignedSubjects(PAIRS, 'c2')).toEqual([{ value: 'mtk', label: 'Matematika' }])
    expect(isOutside(PAIRS, 'c2', 'ipa')).toBe(true)
    expect(isOutside(PAIRS, 'c2', 'mtk')).toBe(false)
    expect(isOutside(PAIRS, 'c2', null)).toBe(false)
    expect(isOutside([], 'c2', 'ipa')).toBe(false)
  })

  it('source free: daftar kosong', async () => {
    const get = vi.spyOn(http, 'get')
    get.mockResolvedValue({ data: { data: { source: 'assignments', items: PAIRS } } })
    expect(await getJournalOptions({ semesterId: 's1' })).toEqual(PAIRS)
    expect(get).toHaveBeenCalledWith('/journals/options', { params: { semester_id: 's1' } })
    get.mockResolvedValue({ data: { data: { source: 'free', items: [] } } })
    expect(await getJournalOptions()).toEqual([])
  })
})

describe('JournalFormDialog', () => {
  it('tanpa tugas mengajar: pilihan bebas tanpa peringatan', async () => {
    await open({ initial: { classId: 'c3', subjectId: 'ind' } })
    expect(values(0)).toEqual(['c1', 'c2', 'c3'])
    expect(wrapper.text()).not.toContain('di luar tugas mengajar saya')
    expect(outside()).toBe(false)
  })

  it('dengan tugas: mapel mengikuti kelas, mapel tunggal terpilih otomatis', async () => {
    await open({ assignedPairs: PAIRS })
    expect(values(0)).toEqual(['c1', 'c2'])
    await choose(0, 'c1')
    expect(values(1)).toEqual(['mtk', 'ipa'])
    await choose(1, 'ipa')
    await choose(0, 'c2')
    expect(select(1).props('modelValue')).toBe('mtk')
  })

  it('kelas lain boleh dipilih: ada peringatan, tetap bisa disimpan', async () => {
    const submit = vi.fn()
    await open({ assignedPairs: PAIRS, submit })
    await wrapper.find('input[type="checkbox"]').setValue(true)
    await choose(0, 'c3')
    await choose(1, 'ind')
    expect(outside()).toBe(true)
    await wrapper.find('textarea[name="topic"]').setValue('Menggantikan guru piket')
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(submit).toHaveBeenCalled())
    expect(submit.mock.calls[0][0]).toMatchObject({ classId: 'c3', subjectId: 'ind' })
  })

  it('mengubah jurnal di luar tugas: pilihannya tetap terbaca', async () => {
    await open({ assignedPairs: PAIRS, journal: toJournal(JOURNAL) })
    expect(select(1).props('modelValue')).toBe('ind')
    expect(values(1)).toContain('ind')
    expect(outside()).toBe(true)
    // Kembali ke tugas mengajar: mapel yang tidak cocok dikosongkan.
    await wrapper.find('input[type="checkbox"]').setValue(false)
    await flushPromises()
    expect(select(1).props('modelValue')).toBeNull()
  })
})

describe('Jurnal Mengajar', () => {
  it('simpan di luar tugas: berhasil dan peringatan backend ditampilkan; tanda di daftar', async () => {
    setActivePinia(createPinia())
    const auth = useAuthStore()
    auth.accessToken = 'tok'
    auth.user = { id: 't1', name: 'Bu Sari', school: { id: 's1', name: 'SMA 1' } }
    auth.permissions = { my_journals: { view: true, create: true, update: true, delete: true } }
    const semester = {
      id: 'sem1',
      academic_year_id: 'y1',
      academic_year_name: '2026/2027',
      term: 1,
      start_date: '2026-07-13',
      end_date: '2026-12-19',
      is_active: true,
    }
    const api = {
      '/semesters': [semester],
      '/semesters/active': semester,
      '/journals/me': { items: [JOURNAL], semester },
      '/journals/me/summary': {},
      '/journals/options': { source: 'assignments', items: PAIRS },
    }
    vi.spyOn(http, 'get').mockImplementation(async (url) => ({ data: { data: api[url] } }))
    vi.spyOn(http, 'post').mockResolvedValue({ data: { data: JOURNAL } })
    const router = createRouter({ history: createMemoryHistory(), routes })
    await router.push('/journals')
    wrapper = mount(RouterView, { attachTo: document.body, global: global([router]) })
    await flushPromises()
    expect(wrapper.text()).toContain('Di luar tugas mengajar')
    const dialog = wrapper.findComponent(JournalFormDialog)
    expect(dialog.props('assignedPairs')).toEqual(PAIRS)
    await dialog.props('submit')({ classId: 'c1', subjectId: 'ind' })
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success' }))
    expect(toast.add).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'warn', detail: WARNING }),
    )
  })

  it('jurnal sesuai tugas tidak diberi tanda', () => {
    const items = [toJournal({ ...JOURNAL, outside_assignment: undefined, warning: undefined })]
    wrapper = mount(JournalTable, { props: { items, total: 1 }, global: global() })
    expect(wrapper.text()).toContain('Teks laporan')
    expect(wrapper.text()).not.toContain('Di luar tugas mengajar')
  })
})
