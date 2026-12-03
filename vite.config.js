import { isPreviewSupabaseTarget } from './src/lib/config/preview-supabase.mjs'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { fileURLToPath, URL } from 'node:url'
import {
  findCredentialExposuresInFrontendBundle,
  unsafePublicEnvironmentVariables,
} from './server/public-env.mjs'

function guardGeneratedFrontendBundles() {
  return {
    name: 'eylo-private-credential-bundle-guard',
    generateBundle(_options, bundle) {
      const exposures = findCredentialExposuresInFrontendBundle(bundle)
      if (exposures.length) {
        const summary = exposures
          .map(({ fileName, findings }) => `${fileName} (${findings.join(', ')})`)
          .join('; ')
        this.error(`Generated frontend output contains credential-like content: ${summary}`)
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const preview = process.env.VERCEL_ENV === 'preview'
  if (preview && (!isPreviewSupabaseTarget(env.VITE_SUPABASE_URL, process.env.EYLO_STAGING_SUPABASE_REF)
    || !String(process.env.VITE_SUPABASE_ANON_KEY || '').trim()
    || !isPreviewSupabaseTarget(process.env.VITE_SUPABASE_URL, process.env.EYLO_STAGING_SUPABASE_REF)
    || (env.SUPABASE_URL && !isPreviewSupabaseTarget(env.SUPABASE_URL, process.env.EYLO_STAGING_SUPABASE_REF)))) {
    throw new Error('Preview requires explicit isolated Supabase configuration; production fallback is forbidden.')
  }
  const unsafe = unsafePublicEnvironmentVariables(env)
  if (unsafe.length) {
    throw new Error(`Refusing to start Vite with private credentials in browser variables: ${unsafe.join(', ')}`)
  }

  return {
    define: {
      'import.meta.env.VITE_EYLO_PREVIEW': JSON.stringify(preview),
      'import.meta.env.VITE_EYLO_STAGING_SUPABASE_REF': JSON.stringify(preview ? process.env.EYLO_STAGING_SUPABASE_REF : ''),
    },
    base: process.env.EYLO_GITHUB_PAGES === 'true' ? '/eyloai/' : '/',
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    plugins: [
      react(),
      guardGeneratedFrontendBundles(),
      ...(process.env.EYLO_GITHUB_PAGES === 'true' ? [{
        name: 'eylo-github-pages-canonical',
        transformIndexHtml: html => html.replaceAll(
          'https://eyloai.vercel.app/',
          'https://panagiotagrosdouli.github.io/eyloai/',
        ),
      }] : []),
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('/node_modules/@supabase/')) return 'supabase-vendor';
          },
        },
      },
    },
  }
});
