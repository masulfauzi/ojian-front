import { ENTITIES } from '../constants'

/** Filter bersama halaman audit log untuk `useQueryState`. */
export const AUDIT_FILTERS = {
  page: { type: 'page' },
  school_id: { type: 'string' },
  entity_type: { type: 'string', options: ENTITIES.map((e) => e.value) },
  entity_id: { type: 'string' },
  action: { type: 'string' },
  actor: { type: 'string' },
  impersonator: { type: 'string' },
  from: { type: 'string' },
  to: { type: 'string' },
}
