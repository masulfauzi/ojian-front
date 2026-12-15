import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { http } from '@/shared/api/http'
import { seriousViolations } from '@/shared/testing/axe'
import UserFormDialog from '../components/UserFormDialog.vue'

vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: vi.fn() }) }))

const role = (id, code, name, extra) => ({
  id,
  code,
  name,
  is_system: true,
  is_active: true,
  ...extra,
})
const ROLES = [
  role('r1', 'super_admin', 'Super Admin'),
  role('r2', 'teacher', 'Guru'),
  role('r3', 'principal', 'Kepala Sekolah'),
  role('r4', 'vice_principal_curriculum', 'Wakasek Kurikulum'),
  role('r5', 'piket', 'Piket', { school_id: 's1', is_system: false, description: 'Guru piket' }),
]
const user = (...ids) => ({
  name: 'Bu Kepala',
  username: '196801011990031001',
  email: null,
  schoolId: 's1',
  isActive: true,
  roles: ids.map((id) => ({ id, isDefault: false })),
})
let wrapper

beforeEach(() => {
  setActivePinia(createPinia())
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  vi.spyOn(http, 'get').mockResolvedValue({ data: { data: ROLES, meta: { total: 5 } } })
})
afterEach(() => wrapper.unmount())

async function open(props) {
  const submit = vi.fn()
  wrapper = mount(UserFormDialog, {
    props: { visible: false, defaultSchoolId: 's1', submit, ...props },
    attachTo: document.body,
    global: { plugins: [PrimeVue], stubs: { teleport: true, transition: false } },
  })
  await wrapper.setProps({ visible: true })
  await flushPromises()
  return submit
}
const byId = (id) => wrapper.find(`[data-testid="${id}"]`)

describe('UserFormDialog: role pimpinan', () => {
  it('keterangan role yang dipilih dan saran role Guru; tersimpan tanpa email', async () => {
    const submit = await open({ user: user('r3') })
    expect(byId('role-descriptions').text()).toContain('Kepala Sekolah')
    expect(byId('role-descriptions').text()).toContain('laporan seluruh sekolah')
    expect(byId('leader-teacher-hint').text()).toContain('tambahkan role Guru')
    expect(await seriousViolations(wrapper.element)).toEqual([])
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(submit).toHaveBeenCalled())
    expect(submit.mock.calls[0][0]).toMatchObject({ roleIds: ['r3'], email: null })
  })

  it('pimpinan yang juga Guru: tanpa saran; role kustom memakai deskripsinya', async () => {
    await open({ user: user('r4', 'r2', 'r5') })
    expect(byId('leader-teacher-hint').exists()).toBe(false)
    expect(byId('role-descriptions').text()).toContain('Piket: Guru piket')
  })

  it('pilihan role menampilkan keterangan; super admin tidak ditawarkan', async () => {
    await open()
    await wrapper.find('.p-multiselect').trigger('click')
    await flushPromises()
    const options = wrapper.findAll('[role="option"]').map((o) => o.text())
    expect(options).toHaveLength(4)
    expect(options.find((t) => t.startsWith('Wakasek Kurikulum'))).toContain('pembagian tugas')
  })
})
