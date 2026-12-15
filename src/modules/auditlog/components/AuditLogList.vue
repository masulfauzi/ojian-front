<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import DateFilter from '@/shared/components/DateFilter.vue'
import EmptyState from '@/shared/components/EmptyState.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { usePagedList } from '@/shared/composables/usePagedList'
import { formatZoned } from '@/shared/utils/zonedTime'
import { ROLE_SUPER_ADMIN, useCan } from '@/modules/auth'
import { listRoleOptions } from '@/modules/role'
import { ENTITIES, PLATFORM_ENTITIES, actionLabel, actionOptions } from '../constants'
import { summarize } from '../utils/changes'
import ActorCell from './ActorCell.vue'
import AuditDetailDialog from './AuditDetailDialog.vue'
import UserFilter from './UserFilter.vue'

/** Daftar audit log dengan filter di query URL; dipakai halaman platform dan sekolah. */
const props = defineProps({
  fetcher: { type: Function, required: true },
  /** Hasil useQueryState dengan AUDIT_FILTERS. */
  state: { type: Object, required: true },
  /** Sekolah dan cakupan: { schoolId, scope } */
  scope: { type: Object, default: () => ({}) },
  /** Konsol platform: kolom sekolah dan filter pengguna platform. */
  platform: { type: Boolean, default: false },
})

const PAGE_SIZE = 20
const canUsers = useCan('users')
const canRoles = useCan('roles')
const notify = useNotify()
const query = computed(() => props.state.query.value)
const filter = (patch) => props.state.update({ ...patch, page: 1 })

const entityOptions = computed(() =>
  props.platform ? ENTITIES : ENTITIES.filter((e) => !PLATFORM_ENTITIES.includes(e.value)),
)
const actions = computed(() =>
  actionOptions(query.value.entity_type).filter((a) =>
    entityOptions.value.some((e) => a.value in e.actions),
  ),
)
function setEntity(value) {
  // Aksi milik entitas lain dan riwayat satu data tidak berlaku lagi.
  filter({ entity_type: value ?? '', action: '', entity_id: '' })
}

const list = usePagedList((params) => props.fetcher(params))
watch(
  () => [query.value, props.scope],
  async () => {
    if (!props.state.isActiveRoute()) return
    const q = query.value
    try {
      await list.fetch({
        ...props.scope,
        page: q.page,
        limit: PAGE_SIZE,
        entityType: q.entity_type,
        entityId: q.entity_id,
        action: q.action,
        actorId: q.actor,
        impersonatorId: q.impersonator,
        from: q.from,
        to: q.to,
      })
    } catch (error) {
      notify.error(error)
    }
  },
  { immediate: true },
)

// Impersonasi hanya bisa dilakukan super admin: batasi pilihan ke role itu.
const superAdminRole = ref(null)
if (props.platform && canUsers.value.view && canRoles.value.view)
  listRoleOptions()
    .then((roles) => {
      superAdminRole.value = roles.find((r) => r.code === ROLE_SUPER_ADMIN)?.id ?? null
    })
    .catch(() => {})

const nameOf = (key, name, id) => list.items.value.find((log) => log[key] === id)?.[name] ?? ''

const selected = ref(null)
const detailVisible = ref(false)
function open(log) {
  selected.value = log
  detailVisible.value = true
}
const filtered = computed(() =>
  ['entity_type', 'entity_id', 'action', 'actor', 'impersonator', 'from', 'to'].some(
    (key) => query.value[key],
  ),
)
const reset = () =>
  filter({
    entity_type: '',
    entity_id: '',
    action: '',
    actor: '',
    impersonator: '',
    from: '',
    to: '',
  })
</script>

<template>
  <Card>
    <template #content>
      <div class="form-stack">
        <div class="toolbar">
          <slot name="filters" />
          <Select
            class="toolbar__filter"
            :model-value="query.entity_type || null"
            :options="entityOptions"
            option-label="label"
            option-value="value"
            placeholder="Semua data"
            aria-label="Filter jenis data"
            show-clear
            @update:model-value="setEntity"
          />
          <Select
            class="toolbar__filter toolbar__filter--wide"
            :model-value="query.action || null"
            :options="actions"
            option-label="label"
            option-value="value"
            placeholder="Semua aksi"
            aria-label="Filter aksi"
            show-clear
            filter
            @update:model-value="(value) => filter({ action: value ?? '' })"
          />
          <UserFilter
            v-if="canUsers.view"
            label="Semua pelaku"
            :model-value="query.actor"
            :school-id="scope.schoolId ?? null"
            :selected-name="nameOf('actorId', 'actorName', query.actor)"
            @update:model-value="(actor) => filter({ actor })"
          />
          <UserFilter
            v-if="superAdminRole"
            label="Lewat impersonasi oleh"
            :model-value="query.impersonator"
            :role-id="superAdminRole"
            :selected-name="nameOf('impersonatorId', 'impersonatorName', query.impersonator)"
            @update:model-value="(impersonator) => filter({ impersonator })"
          />
          <DateFilter
            :model-value="query.from"
            label="Sejak"
            :max="query.to"
            @update:model-value="(from) => filter({ from })"
          />
          <DateFilter
            :model-value="query.to"
            label="Sampai"
            :min="query.from"
            @update:model-value="(to) => filter({ to })"
          />
          <Button
            v-if="filtered"
            label="Hapus filter"
            icon="pi pi-filter-slash"
            severity="secondary"
            text
            data-testid="audit-reset"
            @click="reset"
          />
        </div>
        <div v-if="query.entity_id || (query.impersonator && !superAdminRole)" class="tag-list">
          <Tag v-if="query.entity_id" severity="info" value="Riwayat satu data" />
          <Tag
            v-if="query.impersonator && !superAdminRole"
            severity="info"
            value="Hanya lewat impersonasi"
          />
        </div>

        <DataTable
          :value="list.items.value"
          :loading="list.loading.value"
          :total-records="list.meta.value.total"
          :rows="PAGE_SIZE"
          :first="(query.page - 1) * PAGE_SIZE"
          data-key="id"
          lazy
          paginator
          paginator-template="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink CurrentPageReport"
          current-page-report-template="{first}–{last} dari {totalRecords} catatan"
          striped-rows
          scrollable
          row-hover
          class="clickable-rows"
          data-testid="audit-list"
          @row-click="(event) => open(event.data)"
          @page="(event) => state.update({ page: event.page + 1 })"
        >
          <template #empty>
            <EmptyState icon="pi pi-history" title="Tidak ada catatan yang cocok" />
          </template>
          <Column header="Waktu">
            <template #body="{ data }">{{ formatZoned(data.createdAt) }}</template>
          </Column>
          <Column header="Pelaku">
            <template #body="{ data }"><ActorCell :log="data" /></template>
          </Column>
          <Column v-if="platform" header="Sekolah">
            <template #body="{ data }">{{ data.schoolName ?? 'Platform' }}</template>
          </Column>
          <Column header="Aksi">
            <template #body="{ data }">
              {{ actionLabel(data.action) }}
              <div class="text-muted">{{ summarize(data) }}</div>
            </template>
          </Column>
          <Column>
            <template #header><span class="visually-hidden">Aksi</span></template>
            <template #body="{ data }">
              <Button
                icon="pi pi-angle-right"
                severity="secondary"
                text
                rounded
                :aria-label="`Rincian ${actionLabel(data.action)}`"
                @click.stop="open(data)"
              />
            </template>
          </Column>
        </DataTable>
      </div>
    </template>
  </Card>

  <AuditDetailDialog
    v-model:visible="detailVisible"
    :log="selected"
    @filter="
      (patch) =>
        filter({
          entity_type: '',
          entity_id: '',
          action: '',
          actor: '',
          impersonator: '',
          ...patch,
        })
    "
  />
</template>
