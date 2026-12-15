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
  'attendance_records',
  'attendance_leaves',
  'attendance_settings',
  'my_attendance',
  'my_leaves',
]
const LEAVE = {
  id: 'l1',
  student: { id: 'st1', name: 'Andi', nis: '1', class_name: 'X-1' },
  leave_type: 'sick',
  start_date: '2026-07-20',
  end_date: '2026-07-20',
  days: 1,
  reason: 'Demam',
  status: 'pending',
}
const list = (data) => ({ data, meta: { total: data.length, total_pages: 1 } })
const API = {
  '/attendance/records': list([
    { student_id: 'st1', name: 'Andi', nis: '1', class_name: 'X-1', status: 'late' },
  ]),
  '/attendance/unassigned-students': { data: [] },
  '/leaves': list([LEAVE]),
  '/leaves/me': list([LEAVE]),
  '/leaves/l1': { data: LEAVE },
  '/attendance/settings': {
    data: {
      timezone: 'Asia/Jakarta',
      work_days: [1, 2, 3, 4, 5],
      opens_at: '06:00',
      on_time_until: '07:00',
      closes_at: '09:00',
    },
  },
  '/attendance/today': {
    data: { date: '2026-07-20', is_school_day: true, state: 'open', window: {} },
  },
  '/attendance/me/monthly': { data: { month: '2026-07', summary: {}, days: [] } },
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
  it('Data Presensi: koreksi dan hapus', async () => {
    await open('/attendance', { active })
    expect(disabled(label('Koreksi presensi'))).toBe(!active)
    expect(disabled(label('Hapus presensi'))).toBe(!active)
  })

  it('Persetujuan Izin: detail bisa dibuka, keputusan mengikuti produk', async () => {
    await open('/attendance/leaves', { active })
    await find('tbody tr').trigger('click')
    await flushPromises()
    expect(disabled(id('leave-approve'))).toBe(!active)
    expect(disabled(id('leave-reject'))).toBe(!active)
    expect(disabled('#approve-note')).toBe(!active)
  })

  it('Pengaturan Presensi: isian terkunci bila produk tidak aktif', async () => {
    await open('/attendance/settings', { active })
    expect(disabled('input[name="opensAt"]')).toBe(!active)
    await find('input[name="opensAt"]').setValue('06:15')
    await flushPromises()
    expect(disabled(id('attendance-settings-save'))).toBe(!active)
  })

  it('Izin Saya: ajukan dan batalkan; tautan ?new=1 tidak membuka form terkunci', async () => {
    await open('/my-leaves?new=1', { active })
    expect(disabled(id('leave-add'))).toBe(!active)
    expect(wrapper.findComponent({ name: 'LeaveFormDialog' }).props('visible')).toBe(active)
    await find(label('Detail izin')).trigger('click')
    await flushPromises()
    expect(disabled(id('leave-cancel'))).toBe(!active)
  })

  it('Presensi Saya: panel kamera tidak dibuka bila produk tidak aktif', async () => {
    await open('/my-attendance', { active })
    expect(wrapper.find('.checkin-panel').exists()).toBe(active)
    expect(wrapper.find(id('checkin-locked')).exists()).toBe(!active)
  })
})
