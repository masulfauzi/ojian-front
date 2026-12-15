<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import { formatZoned } from '@/shared/utils/zonedTime'
import { useAuthStore } from '@/modules/auth'
import { listRoleOptions } from '@/modules/role'
import { actionLabel, entityLabel } from '../constants'
import { describeChanges } from '../utils/changes'
import ActorCell from './ActorCell.vue'

const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  log: { type: Object, default: null },
})
/** Filter daftar dari entri ini: { actorId | impersonatorId | entityId, ... } */
const emit = defineEmits(['filter'])

const auth = useAuthStore()
const menuNames = computed(() => {
  const names = {}
  const visit = (items) => {
    for (const menu of items) {
      names[menu.code] = menu.name
      visit(menu.children ?? [])
    }
  }
  visit(auth.menus)
  return names
})

// Nama role hanya dimuat untuk entri yang menyebut role.
const roleNames = ref({})
watch(
  () => visible.value && props.log,
  async (log) => {
    if (!log || log.action !== 'user.access_update' || !auth.can('roles')) return
    const roles = await listRoleOptions(log.schoolId).catch(() => [])
    roleNames.value = Object.fromEntries(roles.map((r) => [r.id, r.name]))
  },
  { immediate: true },
)

const details = computed(() =>
  props.log
    ? describeChanges(props.log, { roles: roleNames.value, menus: menuNames.value })
    : { diff: [], facts: [] },
)

function filter(patch) {
  visible.value = false
  emit('filter', patch)
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    :header="log ? actionLabel(log.action) : ''"
    :style="{ width: 'min(44rem, calc(100vw - 2rem))' }"
    modal
  >
    <div v-if="log" class="form-stack" data-testid="audit-detail">
      <dl class="detail-list">
        <dt>Waktu</dt>
        <dd>{{ formatZoned(log.createdAt) }}</dd>
        <dt>Pelaku</dt>
        <dd><ActorCell :log="log" /></dd>
        <dt>Sekolah</dt>
        <dd>{{ log.schoolName ?? (log.schoolId ? 'Sekolah tidak dikenal' : 'Platform') }}</dd>
        <template v-for="fact in details.facts" :key="fact.key">
          <dt>{{ fact.label }}</dt>
          <dd>{{ fact.value }}</dd>
        </template>
      </dl>

      <div v-if="details.diff.length" class="matrix-scroll">
        <table class="change-table" data-testid="audit-diff">
          <thead>
            <tr>
              <th scope="col">Yang berubah</th>
              <th scope="col">Sebelum</th>
              <th scope="col">Sesudah</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in details.diff" :key="row.key">
              <th scope="row">{{ row.label }}</th>
              <td class="change-table__before">{{ row.before }}</td>
              <td class="change-table__after">{{ row.after }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else-if="!details.facts.length" class="text-muted">
        Tidak ada rincian perubahan yang dicatat.
      </p>

      <dl class="detail-list text-muted">
        <dt>{{ entityLabel(log.entityType) }}</dt>
        <dd>{{ log.entityId ?? '-' }}</dd>
        <template v-if="log.ip">
          <dt>Alamat IP</dt>
          <dd>{{ log.ip }}</dd>
        </template>
        <template v-if="log.userAgent">
          <dt>Peramban</dt>
          <dd>{{ log.userAgent }}</dd>
        </template>
      </dl>
    </div>
    <template #footer>
      <div v-if="log" class="dialog-footer">
        <Button
          v-if="log.entityId"
          label="Riwayat data ini"
          icon="pi pi-filter"
          severity="secondary"
          text
          data-testid="filter-entity"
          @click="filter({ entity_type: log.entityType, entity_id: log.entityId })"
        />
        <Button
          v-if="log.impersonatorId"
          :label="`Semua oleh ${log.impersonatorName ?? 'pengguna platform'}`"
          icon="pi pi-filter"
          severity="secondary"
          text
          data-testid="filter-impersonator"
          @click="filter({ impersonator: log.impersonatorId })"
        />
        <Button
          v-if="log.actorId"
          label="Semua oleh pelaku ini"
          icon="pi pi-filter"
          severity="secondary"
          text
          data-testid="filter-actor"
          @click="filter({ actor: log.actorId })"
        />
        <Button label="Tutup" severity="secondary" outlined @click="visible = false" />
      </div>
    </template>
  </Dialog>
</template>
