import tailwindcss from '@tailwindcss/vite'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-12-07',
  ssr: false,
  // haex-ui Nuxt layer: Shadcn* and Ui* components and the theme tokens. The layer is a
  // dev dependency pinned to a full commit of haex-space/haextension in package.json, so
  // that the one reference also serves the design check and the theme import.
  extends: ['@haex-space/ui'],
  build: {
    transpile: ['reka-ui'],
  },
  modules: ['@nuxtjs/i18n'],
  css: ['~/assets/css/main.css'],
  vite: {
    plugins: [tailwindcss()],
  },
  i18n: {
    restructureDir: 'app/i18n',
    defaultLocale: 'en',
    locales: [
      { code: 'de', language: 'de-DE', file: 'de.json' },
      { code: 'en', language: 'en-US', file: 'en.json' },
    ],
    strategy: 'no_prefix',
    detectBrowserLanguage: { useCookie: false, fallbackLocale: 'en' },
  },
  typescript: {
    strict: true,
  },
})
