import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import { useForm } from 'vee-validate'
import { h } from 'vue'
import FormInputNumber from '../form/FormInputNumber.vue'

let form
let wrapper
async function render(props = {}, initial = null) {
  wrapper = mount(
    {
      setup() {
        form = useForm({ initialValues: { jp: initial } })
        return () => h(FormInputNumber, { name: 'jp', label: 'JP', min: 1, max: 40, ...props })
      },
    },
    { attachTo: document.body, global: { plugins: [PrimeVue] } },
  )
  // Vue mengabaikan event yang tidak lebih baru dari pemasangan listener.
  await new Promise((resolve) => setTimeout(resolve, 5))
  return wrapper.find('input')
}
async function type(input, text) {
  for (const key of text) await input.trigger('keypress', { key })
}
const paste = (input, text) => input.trigger('paste', { clipboardData: { getData: () => text } })
async function leave(input) {
  await input.trigger('blur')
  await flushPromises()
}

afterEach(() => wrapper.unmount())

describe('FormInputNumber bilangan bulat', () => {
  it.each(['1.2', '1,2', '1.25'])('%s diketik: tetap 1, bukan digabung', async (text) => {
    const input = await render()
    await type(input, text)
    expect(input.element.value).toBe('1')
    expect(wrapper.text()).toContain('Hanya bilangan bulat')
    await leave(input)
    expect(form.values.jp).toBe(1)
  })

  it('pemisah di awal: isian tetap kosong', async () => {
    const input = await render()
    await type(input, '.5')
    await leave(input)
    expect(form.values.jp).toBeNull()
  })

  it('setelah menghapus, angka bisa diketik lagi', async () => {
    const input = await render()
    await type(input, '1.2')
    await input.trigger('keydown', { key: 'Backspace', code: 'Backspace' })
    await type(input, '24')
    expect(input.element.value).toBe('24')
    expect(wrapper.text()).not.toContain('Hanya bilangan bulat')
    await leave(input)
    expect(form.values.jp).toBe(24)
  })

  it('teks terpilih diganti angka baru', async () => {
    const input = await render({}, 3)
    await type(input, '.')
    input.element.setSelectionRange(0, 1)
    await type(input, '7')
    expect(input.element.value).toBe('7')
  })

  it('papan ketik ponsel: teks masuk tanpa keypress', async () => {
    const input = await render()
    for (const text of ['1', '1.', '12']) {
      input.element.value = text
      await input.trigger('input')
    }
    expect(input.element.value).toBe('1')
    await leave(input)
    expect(form.values.jp).toBe(1)
  })

  it('tempelan: bilangan bulat diterima, yang berpemisah ditolak', async () => {
    const input = await render()
    await paste(input, '1.2')
    expect(input.element.value).toBe('')
    await paste(input, ' 12 ')
    expect(input.element.value).toBe('12')
  })

  it('bilangan bulat biasa dan batas maksimal tidak berubah', async () => {
    const input = await render()
    await type(input, '45')
    await leave(input)
    expect(form.values.jp).toBe(40)
  })
})

describe('FormInputNumber desimal', () => {
  it.each(['1.5', '1,5'])('%s tetap satu setengah', async (text) => {
    const input = await render({ maxFractionDigits: 1 })
    await type(input, text)
    expect(input.element.value).toBe('1,5')
    await leave(input)
    expect(form.values.jp).toBe(1.5)
  })
})
