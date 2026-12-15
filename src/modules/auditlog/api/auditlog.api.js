// Pemetaan kontrak /audit-logs dan /platform/audit-logs.
// Sumber: backend internal/modules/auditlog/dto.go (LogResponse).
import { http, unwrapList } from '@/shared/api/http'

export const toLog = (data) => ({
  id: data.id,
  schoolId: data.school_id ?? null,
  schoolName: data.school_name ?? null,
  actorId: data.actor_user_id ?? null,
  actorName: data.actor_name ?? null,
  actorRole: data.actor_role,
  impersonatorId: data.impersonator_user_id ?? null,
  impersonatorName: data.impersonator_name ?? null,
  action: data.action,
  entityType: data.entity_type,
  entityId: data.entity_id ?? null,
  changes: data.changes ?? {},
  ip: data.ip ?? null,
  userAgent: data.user_agent ?? null,
  requestId: data.request_id ?? null,
  createdAt: data.created_at,
})

const PARAMS = {
  schoolId: 'school_id',
  scope: 'scope',
  actorId: 'actor_user_id',
  impersonatorId: 'impersonator_user_id',
  entityType: 'entity_type',
  entityId: 'entity_id',
  action: 'action',
  from: 'from',
  to: 'to',
}

/** Filter kosong tidak dikirim. */
export function toLogParams({ page = 1, limit = 20, ...filters } = {}) {
  const params = { page, limit }
  for (const [key, name] of Object.entries(PARAMS)) if (filters[key]) params[name] = filters[key]
  return params
}

const list = (url) => async (query) => {
  const { items, meta } = unwrapList(await http.get(url, { params: toLogParams(query) }))
  return { items: items.map(toLog), meta }
}

/** Semua sekolah dan aksi platform; `scope: 'platform'` = hanya aksi tanpa sekolah. */
export const listPlatformLogs = list('/platform/audit-logs')
/** Satu sekolah; pengguna platform wajib mengirim `schoolId`. */
export const listSchoolLogs = list('/audit-logs')
