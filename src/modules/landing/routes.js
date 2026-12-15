// Landing page publik di `/`. requiresAuth: false (bukan guestOnly): tidak menunggu pemulihan
// sesi dan tidak mengalihkan pengguna yang sudah login.
export default [
  {
    path: '/',
    name: 'landing',
    component: () => import('./views/LandingPage.vue'),
    meta: {
      layout: 'landing',
      requiresAuth: false,
      title: 'Ujian, pembelajaran, dan administrasi guru',
      description:
        'Platform sekolah terpadu: ujian online per event, presensi selfie dan izin online, jurnal mengajar, pembagian jam mengajar, SK, dan perangkat pembelajaran.',
    },
  },
]
