import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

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
import { QuoteRequests } from './collections/QuoteRequests'
import { Services } from './collections/Services'
import { StripeEvents } from './collections/StripeEvents'
import { Users } from './collections/Users'
import { Footer } from './globals/Footer'
import { Navbar } from './globals/Navbar'
import { PageGlobals } from './globals/pages'
import { ShopSettings } from './globals/ShopSettings'
import { emailAdapter } from './lib/customer-auth/email'
import { mediaStorage } from './lib/media-storage'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  serverURL: process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000',
  admin: {
    // Only `users` may log into /admin. Customers (collection `customers`) use the website.
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
    components: {
      beforeNavLinks: ['/components/admin/statistics-nav-link'],
      views: {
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
  collections: [Services, Guides, Authors, Media, Customers, CustomerMessages, QuoteRequests, FormSubmissions, EnquiryDrafts, Orders, Bills, Invoices, DiscountCodes, MaintenancePlans, MaintenanceEnrollments, Users, StripeEvents],
  globals: [...PageGlobals, Navbar, Footer, ShopSettings],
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
  secret: process.env.PAYLOAD_SECRET || '',
  email: emailAdapter,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URL || '',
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
