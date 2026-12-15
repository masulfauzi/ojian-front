import { optionalString, patternField, requiredString, z } from '@/shared/schemas/common'

export const docTypeSchema = z.object({
  code: patternField(/^[A-Za-z0-9_-]+$/, 'hanya huruf, angka, _ dan -', { max: 30 }),
  name: requiredString(100).pipe(z.string().min(2)),
  description: optionalString(1000),
  scope: z.enum(['subject', 'class']),
  isRequired: z.boolean(),
  sortOrder: z.number({ invalid_type_error: 'wajib diisi' }).int().min(0).max(1000),
  isActive: z.boolean(),
})
