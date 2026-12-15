import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { createMemoryHistory, createRouter } from 'vue-router'
import { http } from '@/shared/api/http'
import EventInvoicesTab from '../components/EventInvoicesTab.vue'

vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: vi.fn() }) }))

const invoice = (id, kind, quantity) => ({
  id,
  number: `INV/2026/12/${id}`,
  kind,
  ref_id: 'ev1',
  quantity,
  unit_price: 2000,
  amount: quantity * 2000,
  status: 'paid',
  issued_at: '2026-12-01T08:00:00+07:00',
})

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => vi.restoreAllMocks())

it('tab Tagihan memakai filter exam_event_id dan menautkan ke detail invoice', async () => {
  const get = vi.spyOn(http, 'get').mockResolvedValue({
    data: {
      data: [invoice('0002', 'exam_event_addon', 1), invoice('0001', 'exam_event', 40)],
      meta: { total: 2, total_pages: 1 },
    },
  })
  const Blank = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: Blank },
      { path: '/billing', name: 'billing', component: Blank },
      { path: '/billing/invoices/:id', name: 'invoice-detail', component: Blank },
    ],
  })
  const wrapper = mount(EventInvoicesTab, {
    props: { event: { id: 'ev1', status: 'active' }, schoolId: 's1' },
    global: { plugins: [router, PrimeVue] },
  })
  await flushPromises()

  expect(get).toHaveBeenCalledTimes(1)
  expect(get).toHaveBeenCalledWith('/billing/invoices', {
    params: { page: 1, limit: 100, school_id: 's1', exam_event_id: 'ev1' },
  })
  expect(wrapper.text()).toContain('Peserta awal')
  expect(wrapper.text()).toContain('Peserta tambahan')
  expect(wrapper.text()).toContain('Lunas')
  expect(wrapper.findAll('a.link-strong').map((a) => a.attributes('href'))).toEqual([
    '/billing/invoices/0002?school_id=s1',
    '/billing/invoices/0001?school_id=s1',
  ])
})
