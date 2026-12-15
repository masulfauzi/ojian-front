import { optionalDateField, optionalId, optionalString, z } from '@/shared/schemas/common'
import { MAX_HOURS, MIN_HOURS, ROLE_MAIN, ROLE_TEAM } from '../constants'

const required = { required_error: 'wajib diisi', invalid_type_error: 'wajib diisi' }
const requiredId = () => z.string(required).min(1)
const equivalentHours = () =>
  z
    .number(required)
    .min(0)
    .max(40)
    // Backend menyimpan satu desimal (numeric(4,1)).
    .transform((v) => Math.round(v * 10) / 10)

export const assignmentSchema = z.object({
  teacherId: requiredId(),
  classId: requiredId(),
  subjectId: requiredId(),
  hoursPerWeek: z.number(required).int().min(MIN_HOURS).max(MAX_HOURS),
  role: z.enum([ROLE_MAIN, ROLE_TEAM], required),
  notes: optionalString(500),
})

export const dutyTypeSchema = z.object({
  name: z.string(required).trim().min(2).max(100),
  defaultEquivalentHours: equivalentHours(),
  isActive: z.boolean(),
})

export const dutySchema = z.object({
  teacherId: requiredId(),
  dutyTypeId: optionalId(),
  name: z.string(required).trim().min(2).max(100),
  equivalentHours: equivalentHours(),
  notes: optionalString(500),
})

export const settingsSchema = z
  .object({
    minWeeklyHours: z.number(required).int().min(0).max(80),
    maxWeeklyHours: z.number(required).int().min(1).max(80),
    principalName: optionalString(150),
    principalNip: optionalString(30),
    skCity: optionalString(100),
  })
  .refine((v) => v.maxWeeklyHours >= v.minWeeklyHours, {
    path: ['maxWeeklyHours'],
    message: 'tidak boleh kurang dari batas bawah',
  })

export const skSchema = z.object({
  skNumber: optionalString(100),
  skDate: optionalDateField(),
  principalName: optionalString(150),
  principalNip: optionalString(30),
  city: optionalString(100),
  format: z.enum(['pdf', 'xlsx']),
})
