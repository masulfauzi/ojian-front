import {
  dateField,
  optionalDateField,
  optionalEmailField,
  optionalString,
  patternField,
  requiredString,
  z,
} from '@/shared/schemas/common'
import { isPlaceholder } from '../utils/payment'
import { RULE_FLAT, RULE_PARTICIPANTS, RULE_STUDENTS } from '../utils/plans'

export const planSchema = z
  .object({
    product: z.enum(['admin', 'learning', 'exam']),
    code: patternField(
      /^[a-z][a-z0-9_.-]*$/,
      'huruf kecil, angka, titik, minus, atau garis bawah; diawali huruf',
      { min: 2, max: 50, lowercase: true },
    ),
    name: z.string().trim().min(3).max(150),
    description: optionalString(2000),
    price: z.number().min(0),
    quantity: z.enum([RULE_FLAT, RULE_STUDENTS, RULE_PARTICIPANTS]),
    minQuantity: z
      .number()
      .int()
      .min(0)
      .nullish()
      .transform((v) => v ?? 0),
    isActive: z.boolean(),
  })
  .refine((v) => (v.product === 'exam') === (v.quantity === RULE_PARTICIPANTS), {
    path: ['quantity'],
    message: 'aturan tidak berlaku untuk produk ini',
  })

/** Toleransi jam perangkat terhadap server (sama dengan backend). */
const CLOCK_SKEW_MS = 60_000

export const markPaidSchema = z.object({
  paidAt: requiredString().refine((v) => Date.parse(v) <= Date.now() + CLOCK_SKEW_MS, {
    message: 'tidak boleh di masa depan',
  }),
  providerRef: optionalString(100),
  notes: optionalString(1000),
})

export const impersonateSchema = z.object({
  userId: requiredString(),
  reason: z.string().trim().min(5).max(500),
})

export const grantSchema = z
  .object({
    schoolId: requiredString(),
    product: z.enum(['admin', 'learning']),
    mode: z.enum(['semester', 'range']),
    semesterId: z.string().nullish(),
    validFrom: optionalDateField(),
    validUntil: optionalDateField(),
    notes: optionalString(1000),
  })
  .superRefine((v, ctx) => {
    const issue = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message })
    if (v.mode === 'semester') {
      if (!v.semesterId) issue('semesterId', 'wajib diisi')
      return
    }
    for (const field of ['validFrom', 'validUntil'])
      if (!dateField().safeParse(v[field]).success) issue(field, 'wajib diisi')
    if (v.validFrom && v.validUntil && v.validUntil < v.validFrom)
      issue('validUntil', 'tidak boleh sebelum tanggal mulai')
  })

const digits = (value) => value.replace(/\D/g, '').length
const real = (field, schema) =>
  schema.refine((v) => !isPlaceholder(field, v), { message: 'masih berisi nilai contoh' })

/** Sama dengan normalizeInstructions backend, ditambah penolakan nilai contoh bawaan. */
export const paymentSettingsSchema = z.object({
  bankName: real('bankName', z.string().trim().min(2).max(100)),
  accountNumber: real(
    'accountNumber',
    z
      .string()
      .trim()
      .max(50)
      .refine((v) => /^[0-9][0-9 .-]*[0-9]$/.test(v) && digits(v) >= 5, {
        message: 'hanya angka (boleh spasi, titik, atau minus), minimal 5 digit',
      }),
  ),
  accountHolder: real('accountHolder', z.string().trim().min(2).max(150)),
  confirmationContact: z
    .string()
    .trim()
    .max(50)
    .refine((v) => /^\+?[0-9][0-9 ().-]*[0-9]$/.test(v) && digits(v) >= 8 && digits(v) <= 15, {
      message: 'nomor WhatsApp/telepon tidak valid (8–15 digit, boleh diawali +)',
    }),
  confirmationEmail: optionalEmailField().refine((v) => !v || v.length <= 150, {
    message: 'maksimal 150 karakter',
  }),
  notes: real('notes', optionalString(2000)),
})
