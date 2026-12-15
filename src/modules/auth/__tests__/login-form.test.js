import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import LoginForm from '../components/LoginForm.vue'

// Rantai lengkap: skema Zod → adaptor @vee-validate/zod → vee-validate → pesan di form.
let wrapper
const render = (submit) => {
  wrapper = mount(LoginForm, {
    props: { submit },
    attachTo: document.body,
    global: { plugins: [PrimeVue] },
  })
}
const send = async () => {
  await wrapper.find('form').trigger('submit')
  await vi.waitFor(async () => {
    await flushPromises()
    expect(wrapper.find('button[type="submit"]').element.disabled).toBe(false)
  })
}

afterEach(() => wrapper.unmount())

describe('LoginForm', () => {
  it('kosong: pesan Zod berbahasa Indonesia tampil dan submit tidak dipanggil', async () => {
    const submit = vi.fn()
    render(submit)
    await send()
    await vi.waitFor(() => expect(wrapper.text().match(/wajib diisi/g)).toHaveLength(2))
    expect(submit).not.toHaveBeenCalled()
  })

  it('melewati batas karakter: ditolak', async () => {
    const submit = vi.fn()
    render(submit)
    const [login, password] = wrapper.findAll('input')
    await login.setValue('guru')
    await password.setValue('x'.repeat(73))
    await send()
    await vi.waitFor(() => expect(wrapper.text()).toContain('maksimal 72 karakter'))
    expect(submit).not.toHaveBeenCalled()
  })

  it('valid: submit menerima nilai hasil transformasi skema', async () => {
    const submit = vi.fn().mockResolvedValue()
    render(submit)
    const [login, password] = wrapper.findAll('input')
    await login.setValue('  guru01  ')
    await password.setValue('rahasia123')
    await send()
    await vi.waitFor(() =>
      expect(submit).toHaveBeenCalledWith({ login: 'guru01', password: 'rahasia123' }),
    )
  })
})
