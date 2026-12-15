<script setup>
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Message from 'primevue/message'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import StatusTag from '@/shared/components/StatusTag.vue'
import { useConfirm } from '@/shared/composables/useConfirm'
import { useLoader } from '@/shared/composables/useLoader'
import { useNotify } from '@/shared/composables/useNotify'
import { formatRupiah } from '@/shared/utils/format'
import { useCan } from '@/modules/auth'
import { productLabel } from '@/modules/billing'
import { createPlan, deletePlan, listPlans, updatePlan } from '../api/finance.api'
import PlanFormDialog from '../components/PlanFormDialog.vue'
import { MENU_PLANS, PAID_PRODUCTS } from '../constants'
import { activationNotice, describeRule } from '../utils/plans'

const can = useCan(MENU_PLANS)
const notify = useNotify()
const { ask } = useConfirm()
const { data, loading, error, load } = useLoader(listPlans)
load()
const plans = computed(() => data.value ?? [])
const missing = computed(() =>
  data.value
    ? PAID_PRODUCTS.filter(
        (p) => !plans.value.some((x) => x.product === p.value && x.isActive),
      ).map((p) => p.label)
    : [],
)

const form = ref({ visible: false, plan: null })
const openForm = (plan = null) => (form.value = { visible: true, plan })
async function save(values) {
  const { plan } = form.value
  if (plan) await updatePlan(plan.id, values)
  else await createPlan(values)
  notify.success(plan ? 'Paket diperbarui' : 'Paket ditambahkan')
  await load({ keep: true })
}

async function remove(plan) {
  const notice = activationNotice(plans.value, { ...plan, isActive: false })
  const ok = await ask({
    header: 'Hapus paket',
    message: `Hapus paket ${plan.name}? ${notice ?? ''} Paket yang sudah dipakai langganan tidak bisa dihapus, cukup dinonaktifkan.`,
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Hapus',
    danger: true,
  })
  if (!ok) return
  try {
    await deletePlan(plan.id)
    notify.success('Paket dihapus')
  } catch (err) {
    notify.error(err)
  }
  await load({ keep: true })
}
</script>

<template>
  <div class="page">
    <PageHeader
      title="Paket & Harga"
      description="Harga dan cara menghitung tagihan. Hanya satu paket aktif per produk."
    >
      <template v-if="can.create" #actions>
        <Button
          label="Tambah paket"
          icon="pi pi-plus"
          data-testid="plan-add"
          :disabled="!data"
          @click="openForm()"
        />
      </template>
    </PageHeader>

    <Message v-if="missing.length" severity="warn" :closable="false" data-testid="plans-missing">
      Belum ada paket aktif untuk {{ missing.join(', ') }}. Sekolah tidak bisa berlangganan produk
      tanpa paket aktif; event ujian memakai harga cadangan server.
    </Message>

    <EmptyState
      v-if="error && !data"
      icon="pi pi-exclamation-circle"
      title="Paket tidak dapat dimuat"
      :description="error.message"
    >
      <Button label="Coba lagi" icon="pi pi-refresh" @click="load()" />
    </EmptyState>
    <Card v-else>
      <template #content>
        <DataTable :value="plans" :loading="loading" data-key="id" striped-rows scrollable>
          <template #empty><EmptyState icon="pi pi-tags" title="Belum ada paket" /></template>
          <Column header="Paket">
            <template #body="{ data: plan }">
              <span class="cell-stack__title">{{ plan.name }}</span>
              <div class="text-muted">{{ productLabel(plan.product) }} · {{ plan.code }}</div>
            </template>
          </Column>
          <Column header="Harga">
            <template #body="{ data: plan }">{{ formatRupiah(plan.price) }}</template>
          </Column>
          <Column header="Cara menghitung tagihan" style="min-width: 18rem">
            <template #body="{ data: plan }">
              {{ describeRule(plan.limits).label }}
              <div class="text-muted">{{ describeRule(plan.limits).effect }}</div>
            </template>
          </Column>
          <Column header="Status">
            <template #body="{ data: plan }"><StatusTag :active="plan.isActive" /></template>
          </Column>
          <Column v-if="can.update || can.delete" header="Aksi">
            <template #body="{ data: plan }">
              <div class="row-actions">
                <Button
                  v-if="can.update"
                  icon="pi pi-pencil"
                  severity="secondary"
                  text
                  rounded
                  :aria-label="`Ubah ${plan.name}`"
                  @click="openForm(plan)"
                />
                <Button
                  v-if="can.delete"
                  icon="pi pi-trash"
                  severity="danger"
                  text
                  rounded
                  :aria-label="`Hapus ${plan.name}`"
                  @click="remove(plan)"
                />
              </div>
            </template>
          </Column>
        </DataTable>
      </template>
    </Card>

    <PlanFormDialog
      v-model:visible="form.visible"
      :plan="form.plan"
      :plans="plans"
      :submit="save"
    />
  </div>
</template>
