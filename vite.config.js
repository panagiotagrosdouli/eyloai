import { inspectVercelSupabaseEnvironment } from './server/vercel-supabase-environment.mjs'
import react from '@vitejs/plugin-react'
import { localApiPlugin } from './scripts/dev/local-api.mjs'
import { publicDiscoveryPlugin } from './scripts/public-discovery-assets.mjs'
import { ocrAssetsPlugin } from './scripts/ocr-assets.mjs'
import { defineConfig, loadEnv } from 'vite'
import { fileURLToPath, URL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { buildProductEngineeringStatusSnapshot } from './src/lib/product-engineering-status.mjs'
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
export default defineConfig(({ mode, command }) => {
  const fileEnv = loadEnv(mode, process.cwd(), '')
  // Keep server credentials in the Node process for local API handlers. Vite
  // exposes only VITE_ values, which are separately checked below.
  // Load only explicit local development credentials into the server process.
  if (command === 'serve' && !process.env.VERCEL_ENV && mode === 'development') {
    for (const [key, value] of Object.entries(fileEnv)) {
      if (!key.startsWith('VITE_') && process.env[key] === undefined && !['VERCEL_ENV', 'VERCEL', 'EYLO_ENVIRONMENT'].includes(key)) process.env[key] = value
    }
  }
  const env = { ...fileEnv, ...process.env }
  const deployment = inspectVercelSupabaseEnvironment(process.env)
  if (!deployment.safe) throw new Error('Unsafe Vercel Supabase deployment identity; configure the authorized tenant explicitly.')
  const unsafe = unsafePublicEnvironmentVariables(env)
  if (unsafe.length) {
    throw new Error(`Refusing to start Vite with private credentials in browser variables: ${unsafe.join(', ')}`)
  }

  return {
    define: {
      'import.meta.env.VERCEL_ENV': JSON.stringify(process.env.VERCEL_ENV || ''),
      'import.meta.env.VITE_STAGING_SUPABASE_REF': JSON.stringify(process.env.EYLO_STAGING_SUPABASE_REF || ''),
    },
    base: process.env.EYLO_GITHUB_PAGES === 'true' ? '/eyloai/' : '/',
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    plugins: [
      react(),
      ocrAssetsPlugin(),
      {
        name: 'eylo-roadmap-snapshot',
        resolveId(id) {
          if (id === 'virtual:eylo-roadmap') return '\0' + id
        },
        async load(id) {
          if (id !== '\0virtual:eylo-roadmap') return
          const file = fileURLToPath(new URL('./docs/integration/product-matrix.json', import.meta.url))
          this.addWatchFile(file)
          const snapshot = buildProductEngineeringStatusSnapshot(JSON.parse(await readFile(file, 'utf8')))
          if (!snapshot || snapshot.missingIds.length) this.error('Incomplete EYLO roadmap inventory')
          return 'export default ' + JSON.stringify(snapshot)
        },
      },
      localApiPlugin(),
      guardGeneratedFrontendBundles(),
      publicDiscoveryPlugin(process.env.EYLO_GITHUB_PAGES === 'true'),
      ...(process.env.EYLO_GITHUB_PAGES === 'true' ? [{
        name: 'eylo-github-pages-canonical',
        transformIndexHtml: html => html.replaceAll(
          'https://eyloai.vercel.app/',
          'https://panagiotagrosdouli.github.io/eyloai/',
        ),
      }] : []),
    ],
    build: {
      rolldownOptions: {
        output: {
          manualChunks(id) {
            // Share the tree-shaken icon set across lazy pages instead of issuing
            // separate requests for individual icons on every cold navigation.
            if (id.includes('/node_modules/lucide-react/')) return 'ui-icons';
            if (id.includes('/node_modules/@supabase/')) return 'supabase-vendor';
          },
        },
      },
    },
  }
});
