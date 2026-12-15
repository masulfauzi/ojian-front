<script setup>
import Button from 'primevue/button'
import { TRIAL_DAYS } from '@/shared/constants/trial'
import CtaButton from './CtaButton.vue'
import HeroMockup from './HeroMockup.vue'
</script>

<template>
  <section class="landing-hero" aria-labelledby="hero-title">
    <div class="landing-container landing-hero__inner">
      <div class="landing-hero__text">
        <span class="landing-eyebrow">Platform sekolah terpadu</span>
        <h1 id="hero-title" class="landing-hero__title">
          Ujian, pembelajaran, dan administrasi guru dalam satu platform
        </h1>
        <p class="landing-hero__lead">
          Dirancang untuk sekolah di Indonesia: ujian resmi per event, presensi siswa dan jurnal
          mengajar, sampai pembagian jam mengajar dan perangkat pembelajaran.
        </p>
        <div class="landing-hero__actions">
          <CtaButton size="large" />
          <Button
            as="router-link"
            :to="{ name: 'landing', hash: '#fitur' }"
            label="Lihat fitur"
            icon="pi pi-arrow-down"
            size="large"
            severity="secondary"
            outlined
          />
        </div>
        <p class="landing-cta__register">
          Sekolah Anda belum terdaftar?
          <RouterLink :to="{ name: 'register-school' }"
            >Daftar dan coba {{ TRIAL_DAYS }} hari</RouterLink
          >
        </p>
      </div>
      <HeroMockup />
    </div>
  </section>
</template>
