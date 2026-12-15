import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { pushNotice } from '@/shared/utils/notices'
import { useAuthStore } from '@/modules/auth'
import AppNotices from '../components/AppNotices.vue'

const toast = { add: vi.fn(), remove: vi.fn() }
vi.mock('primevue/usetoast', () => ({ useToast: () => toast }))

const action = { label: 'Aktifkan', to: '/billing' }
let wrapper

beforeEach(() => {
  toast.add.mockClear()
  setActivePinia(createPinia())
  const component = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component },
      { path: '/billing', component, meta: { menuCode: 'billing' } },
    ],
  })
  wrapper = mount(AppNotices, { global: { plugins: [router], stubs: { Toast: true } } })
})
afterEach(() => wrapper.unmount())

describe('AppNotices', () => {
  it.each([
    ['tanpa hak Tagihan (pimpinan, guru): tanpa tombol', {}, null],
    ['dengan hak Tagihan: tombol tampil', { billing: { view: true } }, action],
  ])('%s', (_name, permissions, expected) => {
    useAuthStore().permissions = permissions
    pushNotice({ summary: 'Produk belum aktif', detail: 'x', action })
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ action: expected }))
  })
})
