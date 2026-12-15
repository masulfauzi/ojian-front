import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { ApiError } from '@/shared/api/errors'
import { http } from '@/shared/api/http'
import { useAuthStore } from '@/modules/auth'
import { useProductStore } from '@/modules/billing'
import routes from '../routes'

vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: vi.fn() }) }))
vi.mock('primevue/useconfirm', () => ({ useConfirm: () => ({ require: vi.fn() }) }))

const MENUS = [
  'my_journals',
  'my_schedule',
  'teaching_schedules',
  'journal_settings',
  'classes',
  'users',
  'roles',
]
const SEMESTER = {
  id: 'sem1',
  academic_year_id: 'y1',
  academic_year_name: '2026/2027',
  term: 1,
  start_date: '2026-07-13',
  end_date: '2026-12-19',
  is_active: true,
}
const REFS = { class: { id: 'c1', name: 'X-1' }, subject: { id: 'mtk', name: 'Matematika' } }
// 20 Juli 2026 = Senin.
const SLOT = {
  id: 'sl1',
  ...REFS,
  teacher: { id: 't1', name: 'Bu Sari' },
  day_of_week: 1,
  day_name: 'Senin',
  period_from: 1,
  period_to: 2,
  source: 'manual',
}
const JOURNAL = {
  id: 'j1',
  ...REFS,
  journal_date: '2026-07-17',
  period_from: 1,
  period_to: 2,
  topic: 'Eksponen',
  editable: true,
}
const list = (data) => ({ data, meta: { total: data.length, total_pages: 1 } })
const items = (data) => ({ data: { items: data }, meta: { total: data.length } })
const API = {
  '/semesters': { data: [SEMESTER] },
  '/semesters/active': { data: SEMESTER },
  '/classes': list([{ id: 'c1', name: 'X-1', grade_level: 10 }]),
  '/subjects': list([{ id: 'mtk', code: 'MTK', name: 'Matematika', is_active: true }]),
  '/roles': list([{ id: 'r1', code: 'teacher', name: 'Guru', is_active: true }]),
  '/users': list([{ id: 't1', name: 'Bu Sari', username: '1985' }]),
  '/journals/me': items([JOURNAL]),
  '/journals/options': { data: { source: 'free' } },
  '/schedules/me': items([SLOT]),
  '/schedules': items([SLOT]),
  '/journal-settings': {
    data: { max_period: 10, edit_window_days: 7, schedule_min_occurrences: 2 },
  },
}

let api
let router
let wrapper

async function open(path, { active }) {
  const auth = useAuthStore()
  const full = { view: true, create: true, update: true, delete: true }
  auth.accessToken = 'tok'
  auth.user = { id: 'u1', name: 'Budi', school: { id: 's1', name: 'SMA 1' } }
  auth.permissions = Object.fromEntries(MENUS.map((code) => [code, full]))
  useProductStore().statuses = { learning: { product: 'learning', active, state: 'expired' } }
  await router.push(path)
  wrapper = mount(RouterView, {
    attachTo: document.body,
    global: {
      plugins: [router, PrimeVue],
      directives: { tooltip: {} },
      stubs: { teleport: true, transition: false, MapPicker: true },
    },
  })
  await flushPromises()
}
const find = (selector) => {
  const el = wrapper.find(selector)
  expect(el.exists(), selector).toBe(true)
  return el
}
const disabled = (selector) => find(selector).element.disabled
const label = (text) => `[aria-label^="${text}"]`
const id = (name) => `[data-testid="${name}"]`

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-07-20T03:00:00Z'))
  setActivePinia(createPinia())
  localStorage.clear()
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  router = createRouter({ history: createMemoryHistory(), routes })
  api = API
  vi.spyOn(http, 'get').mockImplementation(async (url) => {
    if (!api[url]) throw new ApiError({ status: 404, message: `GET tak terduga: ${url}` })
    return { data: api[url] }
  })
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.useRealTimers()
})

describe.each([
  ['tidak aktif', false],
  ['aktif', true],
])('produk Pembelajaran %s', (_name, active) => {
  it('Jurnal Mengajar: tambah, isi cepat, ubah, dan hapus', async () => {
    await open('/journals', { active })
    expect(disabled(id('journal-add'))).toBe(!active)
    expect(disabled('.today-slot')).toBe(!active)
    expect(disabled(label('Ubah jurnal'))).toBe(!active)
    expect(disabled(label('Hapus jurnal'))).toBe(!active)
    // Melihat tetap bisa.
    expect(disabled(label('Siswa X-1'))).toBe(false)
  })

  it.each(['/my-schedule', '/schedules'])(
    '%s: slot bisa dibuka, simpan dan hapus mengikuti produk',
    async (path) => {
      await open(path, { active })
      expect(disabled(id('slot-add'))).toBe(!active)
      await find('.timetable__slot').trigger('click')
      await flushPromises()
      expect(disabled(id('slot-save'))).toBe(!active)
      expect(disabled(id('slot-remove'))).toBe(!active)
    },
  )

  it('Pengaturan Jurnal: isian terkunci bila produk tidak aktif', async () => {
    await open('/journal-settings', { active })
    expect(disabled('input[name="reportCity"]')).toBe(!active)
    await find('input[name="reportCity"]').setValue('Semarang')
    await flushPromises()
    expect(disabled(id('journal-settings-save'))).toBe(!active)
  })
})
