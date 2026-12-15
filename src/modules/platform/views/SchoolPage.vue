<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import StatusTag from '@/shared/components/StatusTag.vue'
import { useLoader } from '@/shared/composables/useLoader'
import { useNotify } from '@/shared/composables/useNotify'
import { formatDate, formatDateTime, formatNumber, formatRupiah } from '@/shared/utils/format'
import { useCan } from '@/modules/auth'
import { InvoiceStatusTag, invoiceKindLabel, productLabel } from '@/modules/billing'
import { EventStatusTag, eventCategoryLabel, eventStatusOf } from '@/modules/examevent'
import { EDUCATION_LEVEL_LABELS } from '@/modules/school'
import { getPlatformSchool } from '../api/console.api'
import EntitlementStatusTag from '../components/EntitlementStatusTag.vue'
import ImpersonateDialog from '../components/ImpersonateDialog.vue'
import ProductTags from '../components/ProductTags.vue'
import SchoolStatusDialog from '../components/SchoolStatusDialog.vue'
import StatCard from '../components/StatCard.vue'
import {
  MENU_AUDIT,
  MENU_ENTITLEMENTS,
  MENU_INVOICES,
  MENU_SCHOOLS,
  TRIAL_OPTIONS,
  sourceLabel,
} from '../constants'
import { dateIn } from '../utils/dates'

const route = useRoute()
const router = useRouter()
const notify = useNotify()
const can = useCan(MENU_SCHOOLS)
const canUsers = useCan('users')
const canInvoices = useCan(MENU_INVOICES)
const canEntitlements = useCan(MENU_ENTITLEMENTS)
const canAudit = useCan(MENU_AUDIT)

const { data: school, error, load, clear } = useLoader(() => getPlatformSchool(route.params.id))
watch(
  () => route.params.id,
  (id) => (id ? load() : clear()),
  { immediate: true },
)

const statusVisible = ref(false)
const impersonateVisible = ref(false)
function onChanged(updated) {
  school.value = updated
  notify.success(`${updated.name} ${updated.isActive ? 'diaktifkan' : 'dinonaktifkan'}`)
}

const day = (iso, shift = 0) =>
  formatDate(dateIn(iso, school.value.timezone, shift), { dateStyle: 'medium' })
const trial = computed(() => {
  const { status, endsAt } = school.value.trial
  const label = TRIAL_OPTIONS.find((o) => o.value === status)?.label ?? status
  return endsAt ? `${label}, sampai ${day(endsAt, -1)}` : label
})
const eventCounts = computed(() =>
  Object.entries(school.value.events.byStatus)
    .map(([status, count]) => `${count} ${eventStatusOf(status).label.toLowerCase()}`)
    .join(', '),
)
const bySchool = computed(() => ({ school_id: school.value.id }))
</script>

<template>
  <div class="page">
    <PageHeader
      :title="school?.name ?? 'Sekolah'"
      :description="
        school
          ? [EDUCATION_LEVEL_LABELS[school.educationLevel], school.city, school.province]
              .filter(Boolean)
              .join(' · ')
          : ''
      "
    >
      <template #actions>
        <Button
          label="Semua sekolah"
          icon="pi pi-arrow-left"
          severity="secondary"
          outlined
          @click="router.push({ name: 'platform-schools' })"
        />
        <template v-if="school && can.update">
          <Button
            :label="school.isActive ? 'Nonaktifkan' : 'Aktifkan'"
            :icon="school.isActive ? 'pi pi-ban' : 'pi pi-check-circle'"
            :severity="school.isActive ? 'danger' : 'success'"
            outlined
            data-testid="school-toggle"
            @click="statusVisible = true"
          />
          <Button
            v-if="canUsers.view"
            label="Masuk sebagai admin"
            icon="pi pi-sign-in"
            :disabled="!school.isActive"
            data-testid="school-impersonate"
            @click="impersonateVisible = true"
          />
        </template>
      </template>
    </PageHeader>

    <EmptyState
      v-if="error"
      icon="pi pi-exclamation-circle"
      title="Sekolah tidak dapat dimuat"
      :description="error.message"
    />
    <div v-else-if="!school" class="center-block"><ProgressSpinner style="width: 3rem" /></div>
    <template v-else>
      <Message v-if="!school.isActive" severity="warn" :closable="false">
        Sekolah ini nonaktif. Penggunanya tidak bisa masuk.
      </Message>

      <Card>
        <template #content>
          <dl class="detail-list">
            <dt>Status</dt>
            <dd><StatusTag :active="school.isActive" data-testid="school-status" /></dd>
            <dt>Kode / NPSN</dt>
            <dd>{{ school.code }} / {{ school.npsn ?? '-' }}</dd>
            <dt>Produk aktif</dt>
            <dd><ProductTags :products="school.products" /></dd>
            <dt>Uji coba</dt>
            <dd>
              {{ trial }}
              <div class="text-muted">
                {{
                  school.trial.examTrialAvailable
                    ? 'Jatah 1 event ujian gratis belum dipakai'
                    : 'Jatah event ujian gratis tidak tersedia'
                }}
              </div>
            </dd>
            <dt>Terdaftar</dt>
            <dd>{{ day(school.createdAt) }}</dd>
            <dt>Aktivitas terakhir</dt>
            <dd>
              {{
                school.lastActivityAt ? formatDateTime(school.lastActivityAt) : 'Belum pernah masuk'
              }}
            </dd>
          </dl>
        </template>
      </Card>

      <section class="form-stack" aria-labelledby="school-usage">
        <h2 id="school-usage" class="form-section-title">Pemakaian {{ school.usage.year }}</h2>
        <div class="stat-grid" data-testid="school-usage">
          <StatCard label="Siswa aktif" :value="formatNumber(school.usage.activeStudents)" />
          <StatCard label="Guru" :value="formatNumber(school.usage.teachers)" />
          <StatCard label="Akun" :value="formatNumber(school.usage.users)" />
          <StatCard label="Event ujian" :value="formatNumber(school.usage.eventsThisYear)" />
          <StatCard
            label="Peserta ditagih"
            :value="formatNumber(school.usage.participantsBilled)"
          />
          <StatCard label="Sudah dibayar" :value="formatRupiah(school.usage.paidThisYear)" />
        </div>
      </section>

      <Card>
        <template #title>
          <div class="today-card__head">
            <span>Langganan</span>
            <Button
              v-if="canEntitlements.view"
              label="Kelola"
              icon="pi pi-arrow-right"
              icon-pos="right"
              size="small"
              text
              @click="router.push({ name: 'platform-entitlements', query: bySchool })"
            />
          </div>
        </template>
        <template #content>
          <DataTable
            :value="school.entitlements"
            data-key="id"
            size="small"
            striped-rows
            :paginator="school.entitlements.length > 10"
            :rows="10"
            data-testid="school-entitlements"
          >
            <template #empty>
              <EmptyState icon="pi pi-key" title="Belum pernah berlangganan" />
            </template>
            <Column header="Produk">
              <template #body="{ data }">
                {{ productLabel(data.product) }}
                <div class="text-muted">{{ sourceLabel(data.source) }}</div>
              </template>
            </Column>
            <Column header="Masa berlaku">
              <template #body="{ data }">
                {{ day(data.validFrom) }} –
                {{ data.validUntil ? day(data.validUntil, -1) : 'sampai dipakai' }}
              </template>
            </Column>
            <Column header="Status">
              <template #body="{ data }"><EntitlementStatusTag :entitlement="data" /></template>
            </Column>
            <Column header="Keterangan">
              <template #body="{ data }">
                <span class="text-muted">{{ data.invoiceNumber ?? data.notes ?? '-' }}</span>
              </template>
            </Column>
          </DataTable>
        </template>
      </Card>

      <Card>
        <template #title>
          <div class="today-card__head">
            <span>Tagihan terbaru</span>
            <Button
              v-if="canInvoices.view"
              label="Semua tagihan"
              icon="pi pi-arrow-right"
              icon-pos="right"
              size="small"
              text
              @click="router.push({ name: 'platform-invoices', query: bySchool })"
            />
          </div>
        </template>
        <template #content>
          <DataTable
            :value="school.invoices"
            data-key="id"
            size="small"
            striped-rows
            :paginator="school.invoices.length > 10"
            :rows="10"
            data-testid="school-invoices"
          >
            <template #empty>
              <EmptyState icon="pi pi-receipt" title="Belum ada invoice" />
            </template>
            <Column header="Invoice">
              <template #body="{ data }">
                <RouterLink
                  v-if="canInvoices.view"
                  :to="{ name: 'platform-invoice', params: { id: data.id } }"
                  class="link-strong"
                  >{{ data.number }}</RouterLink
                >
                <template v-else>{{ data.number }}</template>
                <div class="text-muted">
                  {{ invoiceKindLabel(data.kind) }} · {{ productLabel(data.product) }}
                </div>
              </template>
            </Column>
            <Column header="Jumlah">
              <template #body="{ data }">{{ formatRupiah(data.amount) }}</template>
            </Column>
            <Column header="Status">
              <template #body="{ data }"><InvoiceStatusTag :invoice="data" /></template>
            </Column>
            <Column header="Terbit">
              <template #body="{ data }">{{ day(data.issuedAt) }}</template>
            </Column>
            <Column header="Dibayar">
              <template #body="{ data }">{{ data.paidAt ? day(data.paidAt) : '-' }}</template>
            </Column>
          </DataTable>
        </template>
      </Card>

      <Card>
        <template #title>Event ujian</template>
        <template #subtitle>{{ eventCounts || 'Belum ada event' }}</template>
        <template #content>
          <DataTable
            :value="school.events.recent"
            data-key="id"
            size="small"
            striped-rows
            data-testid="school-events"
          >
            <template #empty>
              <EmptyState icon="pi pi-calendar" title="Belum ada event ujian" />
            </template>
            <Column header="Event">
              <template #body="{ data }">
                {{ data.name }}
                <div class="text-muted">{{ eventCategoryLabel(data.category) }}</div>
              </template>
            </Column>
            <Column header="Tanggal">
              <template #body="{ data }"
                >{{ formatDate(data.startsOn, { dateStyle: 'medium' }) }} –
                {{ formatDate(data.endsOn, { dateStyle: 'medium' }) }}</template
              >
            </Column>
            <Column header="Peserta">
              <template #body="{ data }">{{ formatNumber(data.participants) }}</template>
            </Column>
            <Column header="Status">
              <template #body="{ data }"><EventStatusTag :status="data.status" /></template>
            </Column>
          </DataTable>
        </template>
      </Card>

      <div v-if="canAudit.view">
        <Button
          label="Audit log sekolah ini"
          icon="pi pi-history"
          severity="secondary"
          outlined
          @click="router.push({ name: 'platform-audit-logs', query: bySchool })"
        />
      </div>

      <SchoolStatusDialog v-model:visible="statusVisible" :school="school" @changed="onChanged" />
      <ImpersonateDialog v-model:visible="impersonateVisible" :school="school" />
    </template>
  </div>
</template>
