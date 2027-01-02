import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { closeInternalCollections } from './access/internal-collections'
import { sectionLayouts } from './blocks/layouts'
import { Authors } from './collections/Authors'
import { Bills } from './collections/Bills'
import { CustomerMessages } from './collections/CustomerMessages'
import { Customers } from './collections/Customers'
import { DiscountCodes } from './collections/DiscountCodes'
import { EnquiryDrafts } from './collections/EnquiryDrafts'
import { FormSubmissions } from './collections/FormSubmissions'
import { Guides } from './collections/Guides'
import { Invoices } from './collections/Invoices'
import { MaintenanceEnrollments } from './collections/MaintenanceEnrollments'
import { MaintenancePlans } from './collections/MaintenancePlans'
import { Media } from './collections/Media'
import { Orders } from './collections/Orders'
import { Products } from './collections/Products'
import { ProductSubscriptions } from './collections/ProductSubscriptions'
import { QuoteRequests } from './collections/QuoteRequests'
import { SecurityEvents } from './collections/SecurityEvents'
import { Services } from './collections/Services'
import { StripeEvents } from './collections/StripeEvents'
import { TrialCodes } from './collections/TrialCodes'
import { Users } from './collections/Users'
import { Footer } from './globals/Footer'
import { Navbar } from './globals/Navbar'
import { PageGlobals } from './globals/pages'
import { ShopSettings } from './globals/ShopSettings'
import { SiteSwitches } from './globals/SiteSwitches'
import { emailAdapter } from './lib/customer-auth/email'
import { MAX_UPLOAD_BYTES } from './lib/media'
import { mediaStorage } from './lib/media-storage'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const config = buildConfig({
  serverURL: process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000',
  // No other website may call the API from a visitor's browser. Payload adds `serverURL` to `csrf`.
  cors: [],
  // Relationships expand at most this deep, whatever `?depth=` a visitor asks for.
  maxDepth: 4,
  // The largest file (and, with it, the largest upload request) the server reads into memory.
  upload: { limits: { fileSize: MAX_UPLOAD_BYTES }, abortOnLimit: true },
  admin: {
    // Off: /api/og would draw an image with any text a stranger puts into its address.
    meta: { defaultOGImageType: 'off' },
    // A plain icon: Gravatar would receive a hash of the admin's email address on every page.
    avatar: 'default',
    // Only `users` may log into /admin. Customers (collection `customers`) use the website.
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
    components: {
      beforeNavLinks: ['/components/admin/statistics-nav-link'],
      views: {
        // Payload's login page with the second factor (docs/security.md).
        login: { Component: '/components/admin/login-view' },
        // Payload does not protect custom views; the page itself lets in only the admin.
        statistics: {
          Component: '/components/admin/statistics-view',
          path: '/statistics',
          exact: true,
          meta: { title: 'Statistics' },
        },
      },
    },
  },
  // The order sets the order of the sidebar groups (see ADMIN_GROUPS in src/lib/cms.ts).
  collections: [Services, Products, Guides, Authors, Media, Customers, CustomerMessages, QuoteRequests, FormSubmissions, EnquiryDrafts, Orders, Bills, Invoices, DiscountCodes, ProductSubscriptions, TrialCodes, MaintenancePlans, MaintenanceEnrollments, Users, SecurityEvents, StripeEvents],
  globals: [...PageGlobals, Navbar, Footer, ShopSettings, SiteSwitches],
  // Section layouts shared by every page (referenced through `blockReferences`).
  blocks: sectionLayouts,
  localization: {
    locales: [
      { code: 'de', label: 'Deutsch' },
      { code: 'en', label: 'English' },
    ],
    defaultLocale: 'de',
    fallback: true,
  },
  editor: lexicalEditor(),
  graphQL: {
    disable: true,
  },
  // Payload refuses an empty secret; src/instrumentation.ts also refuses a weak one in production.
  secret: process.env.PAYLOAD_SECRET || '',
  email: emailAdapter,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URL || '',
      // A busy or hanging database answers with an error instead of holding every visitor.
      connectionTimeoutMillis: 10_000,
      // Counted by the client, so it also works through Neon's connection pooler. Not for migrations.
      ...(process.env.PAYLOAD_MIGRATING === 'true' ? {} : { query_timeout: 30_000 }),
    },
    // Schema changes go through reviewed migrations only (`pnpm payload migrate:create`).
    push: false,
    // Page sections are bounded editorial documents. Store them as JSONB instead of
    // creating block and column tables for every page global.
    blocksAsJSON: true,
    migrationDir: path.resolve(dirname, 'migrations'),
  }),
  sharp,
  plugins: [mediaStorage],
})

export default config.then(closeInternalCollections)
