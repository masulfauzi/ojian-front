import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { ApiError } from '@/shared/api/errors'
import { http } from '@/shared/api/http'
import { useAuthStore } from '@/modules/auth'
import { useTeacherOptions } from '../composables/useTeacherOptions'

const DATA = [{ id: 't1', name: 'Bu Sari', username: '1985' }]
let get

beforeEach(() => {
  setActivePinia(createPinia())
  get = vi.spyOn(http, 'get').mockResolvedValue({ data: { data: DATA } })
})
const allow = (...codes) =>
  (useAuthStore().permissions = Object.fromEntries(codes.map((c) => [c, { view: true }])))

describe('useTeacherOptions', () => {
  it.each([
    'classes',
    'teaching_assignments',
    'additional_duties',
    'teaching_schedules',
    'journal_reports',
  ])('cukup hak lihat %s, tanpa menu users dan roles', async (code) => {
    allow(code)
    const { teachers, available } = useTeacherOptions(ref(null), ref(true))
    await flushPromises()
    expect(get.mock.calls).toEqual([['/teachers/options', { params: {} }]])
    expect(teachers.value).toEqual([{ value: 't1', label: 'Bu Sari', username: '1985' }])
    expect(available.value).toBe(true)
  })

  it('tanpa hak: endpoint tidak dipanggil', async () => {
    allow('students')
    const { available } = useTeacherOptions(ref(null), ref(true))
    await flushPromises()
    expect(get).not.toHaveBeenCalled()
    expect(available.value).toBe(false)
  })

  it('pengguna platform: menunggu sekolah dipilih lalu mengirim school_id', async () => {
    allow('classes')
    const scope = ref(null)
    const ready = ref(false)
    useTeacherOptions(scope, ready)
    await flushPromises()
    expect(get).not.toHaveBeenCalled()
    scope.value = 's1'
    ready.value = true
    await flushPromises()
    expect(get.mock.calls).toEqual([['/teachers/options', { params: { school_id: 's1' } }]])
  })

  it('gagal dimuat: pilihan guru tidak tersedia sampai dimuat ulang', async () => {
    allow('classes')
    get.mockRejectedValueOnce(new ApiError({ status: 500, message: 'x' }))
    const { available, reload } = useTeacherOptions(ref(null), ref(true))
    await flushPromises()
    expect(available.value).toBe(false)
    await reload()
    expect(available.value).toBe(true)
  })

  it('jawaban sekolah sebelumnya tidak menimpa sekolah yang baru', async () => {
    allow('classes')
    let first
    get.mockImplementationOnce(() => new Promise((resolve) => (first = resolve)))
    const scope = ref('s1')
    const { teachers } = useTeacherOptions(scope, ref(true))
    get.mockResolvedValueOnce({ data: { data: [{ id: 't2', name: 'Pak Budi', username: '1' }] } })
    scope.value = 's2'
    await flushPromises()
    first({ data: { data: DATA } })
    await flushPromises()
    expect(teachers.value.map((t) => t.value)).toEqual(['t2'])
  })
})
