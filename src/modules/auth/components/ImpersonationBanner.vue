<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import Button from 'primevue/button'
import { useAuthStore } from '../stores/auth.store'

/**
 * Banner merah permanen selama impersonasi: siapa yang sedang "dimasuki", sisa waktu token, dan
 * tombol keluar (kembali ke sesi platform). Kedaluwarsa ditangani store (timer + 401).
 */
const auth = useAuthStore()
const stopping = ref(false)
const now = ref(Date.now())

let timer = null
watch(
  () => auth.impersonation?.expiresAt,
  (expiresAt) => {
    clearInterval(timer)
    timer = null
    now.value = Date.now()
    if (expiresAt) timer = setInterval(() => (now.value = Date.now()), 1000)
  },
  { immediate: true },
)
onBeforeUnmount(() => clearInterval(timer))

const remaining = computed(() => {
  const expiresAt = auth.impersonation?.expiresAt
  if (!expiresAt) return null
  const seconds = Math.max(0, Math.floor((new Date(expiresAt).getTime() - now.value) / 1000))
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0')
  const ss = String(seconds % 60).padStart(2, '0')
  return `${mm}:${ss}`
})

const name = computed(() => auth.user?.name ?? auth.impersonation?.user?.name ?? '-')
const school = computed(() => auth.user?.school?.name ?? auth.impersonation?.school?.name ?? '-')

async function stop() {
  stopping.value = true
  try {
    await auth.stopImpersonation()
  } finally {
    stopping.value = false
  }
}
</script>

<template>
  <div
    v-if="auth.isImpersonating"
    class="impersonation-banner"
    role="status"
    data-testid="impersonation-banner"
  >
    <i class="pi pi-user-edit" aria-hidden="true" />
    <span class="impersonation-banner__text">
      Anda masuk sebagai <strong>{{ name }}</strong> ({{ school }})
      <template v-if="remaining">
        — sisa
        <span class="impersonation-banner__time" data-testid="impersonation-remaining">{{
          remaining
        }}</span>
      </template>
    </span>
    <Button
      label="Keluar"
      icon="pi pi-sign-out"
      size="small"
      severity="contrast"
      :loading="stopping"
      data-testid="impersonation-stop"
      @click="stop"
    />
  </div>
</template>
