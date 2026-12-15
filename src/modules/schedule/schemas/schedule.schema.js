import { z } from '@/shared/schemas/common'
import { eventRangeText, withinEvent } from '../utils/eventWindow'
import { CATEGORY_OPTIONS } from '../constants'

const isoField = () =>
  z
    .string({ required_error: 'wajib diisi' })
    .min(1, 'wajib diisi')
    .refine((v) => !Number.isNaN(Date.parse(v)), 'waktu tidak valid')

const optionalInt = (min, max) =>
  z
    .number()
    .int()
    .min(min)
    .max(max)
    .nullish()
    .transform((v) => v ?? null)

const afterStart = (v) => !v.startsAt || !v.endsAt || Date.parse(v.endsAt) > Date.parse(v.startsAt)

/** Backend menolak durasi yang melebihi jendela waktu bila batas keras aktif. */
const fitsWindow = (v) =>
  !v.hardDeadline ||
  Date.parse(v.endsAt) <= Date.parse(v.startsAt) ||
  v.durationMinutes <= windowMinutes(v.startsAt, v.endsAt)

/** Jadwal harus di dalam rentang tanggal event (zona waktu sekolah). */
const checkEvent = (event, v, ctx) => {
  if (!event || withinEvent(v.startsAt, v.endsAt, event)) return
  const startOutside = !withinEvent(v.startsAt, v.startsAt, event)
  ctx.addIssue({
    code: z.ZodIssueCode.custom,
    path: [startOutside ? 'startsAt' : 'endsAt'],
    message: `harus di dalam rentang event (${eventRangeText(event)})`,
  })
}

const baseSchema = z
  .object({
    examId: z.string({ required_error: 'wajib diisi' }).min(1, 'wajib diisi'),
    examEventId: z
      .string({ required_error: 'wajib diisi', invalid_type_error: 'wajib diisi' })
      .min(1, 'wajib diisi'),
    title: z.string().trim().min(3).max(200),
    category: z.enum(CATEGORY_OPTIONS.map((c) => c.value)),
    startsAt: isoField(),
    endsAt: isoField(),
    durationMinutes: z
      .number({ required_error: 'wajib diisi', invalid_type_error: 'wajib diisi' })
      .int()
      .min(1)
      .max(600),
    hardDeadline: z.boolean(),
    shuffleQuestions: z.boolean(),
    shuffleOptions: z.boolean(),
    tokenEnabled: z.boolean(),
    tokenLength: z.number().int().min(4).max(10),
    tokenRotateMinutes: optionalInt(1, 240),
    maxAttempts: z.number().int().min(1).max(10),
    scorePolicy: z.enum(['best', 'latest', 'first']),
    passingScore: z
      .number()
      .min(0)
      .max(100)
      .nullish()
      .transform((v) => v ?? null),
    resultVisibility: z.enum(['hidden', 'after_submit', 'after_end', 'manual']),
    reviewVisibility: z.enum(['hidden', 'after_end', 'manual']),
  })
  .refine(afterStart, { path: ['endsAt'], message: 'harus setelah waktu mulai' })
  .refine(fitsWindow, {
    path: ['durationMinutes'],
    message: 'melebihi rentang waktu jadwal; perlebar rentang atau matikan batas keras',
  })

/** @param {(eventId: string) => { startsOn, endsOn, timezone } | null} eventOf */
export const scheduleSchema = (eventOf = () => null) =>
  baseSchema.superRefine((v, ctx) => checkEvent(eventOf(v.examEventId), v, ctx))

const baseRemedialSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    startsAt: isoField(),
    endsAt: isoField(),
    durationMinutes: optionalInt(1, 600),
    threshold: z
      .number()
      .min(0)
      .max(100)
      .nullish()
      .transform((v) => v ?? null),
  })
  .refine(afterStart, { path: ['endsAt'], message: 'harus setelah waktu mulai' })

/** @param {() => { startsOn, endsOn, timezone } | null} eventOf event jadwal asal */
export const remedialSchema = (eventOf = () => null) =>
  baseRemedialSchema.superRefine((v, ctx) => checkEvent(eventOf(), v, ctx))

/** Nilai awal jadwal baru; waktu diisi halaman dari rentang event. */
export const emptySchedule = () => ({
  examId: null,
  examEventId: null,
  title: '',
  category: 'main',
  startsAt: '',
  endsAt: '',
  durationMinutes: 60,
  hardDeadline: true,
  shuffleQuestions: true,
  shuffleOptions: true,
  tokenEnabled: true,
  tokenLength: 6,
  tokenRotateMinutes: 15,
  maxAttempts: 1,
  scorePolicy: 'best',
  passingScore: 75,
  resultVisibility: 'after_end',
  reviewVisibility: 'hidden',
})

/** Menit di antara dua waktu ISO (untuk peringatan durasi > jendela waktu). */
export const windowMinutes = (startsAt, endsAt) => {
  const ms = Date.parse(endsAt) - Date.parse(startsAt)
  return Number.isFinite(ms) ? Math.floor(ms / 60000) : null
}
