// Endpoint /workload (rekap beban mengajar, beban guru yang login, pengaturan Administrasi).
import { http, unwrap } from '@/shared/api/http'
import { toAssignment } from './assignment.api'
import { toDuty } from './duty.api'
import { download, exportName, rethrow, scoped, toTeacherRef } from './shared'

const toThresholds = (data = {}) => ({
  min: data.min_weekly_hours ?? 24,
  max: data.max_weekly_hours ?? 40,
})

const toLoad = (data) => ({
  teacher: toTeacherRef(data.teacher),
  teachingHours: data.teaching_hours ?? 0,
  dutyHours: data.duty_hours ?? 0,
  totalHours: data.total_hours ?? 0,
  // below | ok | above
  status: data.status,
})

export async function getWorkload(scope = {}) {
  const data = unwrap(await http.get('/workload', { params: scoped(scope) })) ?? {}
  return {
    thresholds: toThresholds(data.thresholds),
    summary: {
      teachers: data.summary?.teachers ?? 0,
      below: data.summary?.below ?? 0,
      ok: data.summary?.ok ?? 0,
      above: data.summary?.above ?? 0,
    },
    items: (data.items ?? []).map((item) => ({
      ...toLoad(item),
      id: item.teacher.id,
      assignments: item.assignments ?? 0,
      classes: item.classes ?? 0,
    })),
  }
}

/** Beban guru yang login. */
export async function getMyWorkload({ semesterId } = {}) {
  const data = unwrap(await http.get('/workload/me', { params: scoped({ semesterId }) }))
  return {
    ...toLoad(data),
    thresholds: toThresholds(data.thresholds),
    assignments: (data.assignments ?? []).map(toAssignment),
    duties: (data.duties ?? []).map(toDuty),
  }
}

export const exportWorkload = ({ semesterLabel, ...scope } = {}) =>
  download(
    '/workload/export',
    scoped(scope),
    exportName('rekap-beban-mengajar', semesterLabel, 'xlsx'),
  )

export const toSettings = (data) => ({
  minWeeklyHours: data.min_weekly_hours ?? 24,
  maxWeeklyHours: data.max_weekly_hours ?? 40,
  principalName: data.principal_name ?? '',
  principalNip: data.principal_nip ?? '',
  skCity: data.sk_city ?? '',
})

export async function getSettings({ schoolId } = {}) {
  const res = await http.get('/workload/settings', { params: scoped({ schoolId }) })
  return toSettings(unwrap(res) ?? {})
}

export async function updateSettings(values, { schoolId } = {}) {
  const body = {
    min_weekly_hours: values.minWeeklyHours,
    max_weekly_hours: values.maxWeeklyHours,
    principal_name: values.principalName ?? '',
    principal_nip: values.principalNip ?? '',
    sk_city: values.skCity ?? '',
  }
  if (schoolId) body.school_id = schoolId
  const res = await http.put('/workload/settings', body).catch(rethrow)
  return toSettings(unwrap(res) ?? {})
}
