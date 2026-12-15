<script setup>
import { PRODUCTS, TRIAL_POINTS } from '../data/products'
import SectionHeading from './SectionHeading.vue'
</script>

<template>
  <section id="produk" class="landing-section" aria-labelledby="produk-judul">
    <div class="landing-container">
      <SectionHeading
        id="produk-judul"
        eyebrow="Produk"
        title="Aktifkan yang dibutuhkan sekolah"
        lead="Ketiganya bisa dipakai sendiri-sendiri. Data siswa, guru, kelas, dan mata pelajaran dipakai bersama."
      />
      <ul class="product-grid plain-list">
        <li
          v-for="item in PRODUCTS"
          :key="item.id"
          class="feature-group"
          :data-product="item.product"
          data-reveal
        >
          <div class="feature-group__header">
            <span class="feature-group__icon"><i :class="item.icon" aria-hidden="true" /></span>
            <div>
              <h3 class="feature-group__title">{{ item.title }}</h3>
              <p class="feature-group__tagline">{{ item.unit }}</p>
            </div>
          </div>
          <p class="product-card__summary">{{ item.summary }}</p>
          <ul class="check-list plain-list">
            <li v-for="point in item.points" :key="point">
              <i class="pi pi-check" aria-hidden="true" />{{ point }}
            </li>
          </ul>
        </li>
      </ul>
      <div class="trial-box" data-trial data-reveal>
        <div>
          <h3 class="trial-box__title">Coba dulu saat mendaftar</h3>
          <ul class="check-list plain-list">
            <li v-for="point in TRIAL_POINTS" :key="point">
              <i class="pi pi-check" aria-hidden="true" />{{ point }}
            </li>
          </ul>
        </div>
        <RouterLink :to="{ name: 'register-school' }" class="trial-box__link"
          >Daftarkan sekolah</RouterLink
        >
      </div>
    </div>
  </section>
</template>
