import { describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/api/errors'
import { EVENT_NOT_ACTIVE_MESSAGE, isEventNotActive, startErrorMessage } from '../utils/startError'

describe('startErrorMessage', () => {
  it('event tidak aktif dikenali dari kode, bukan dari teks pesan', () => {
    const coded = new ApiError({ status: 409, message: 'x', code: 'EXAM_EVENT_NOT_ACTIVE' })
    const plain = new ApiError({ status: 400, message: 'Event ujian tidak aktif' })
    expect(isEventNotActive(coded)).toBe(true)
    expect(startErrorMessage(coded)).toBe(EVENT_NOT_ACTIVE_MESSAGE)
    expect(isEventNotActive(plain)).toBe(false)
    expect(startErrorMessage(plain)).toBe('Event ujian tidak aktif')
  })

  it('penolakan lain tetap memakai pesannya sendiri', () => {
    expect(startErrorMessage(new ApiError({ status: 400, message: 'Ujian belum dimulai' }))).toBe(
      'Ujian belum dimulai',
    )
    expect(
      startErrorMessage(
        new ApiError({ status: 422, message: 'v', fieldErrors: { token: 'token salah' } }),
      ),
    ).toBe('token salah')
    expect(startErrorMessage(new ApiError({ status: 429, message: 'v' }))).toContain(
      'Tunggu satu menit',
    )
  })
})
