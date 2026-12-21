import { defineConfig } from '@neon/config/v1'

export default defineConfig({
  // Declare your Neon services here
  auth: false,
  buckets: {
    // Website media (Payload `media` collection) on Vercel. Private: the site serves every file
    // through Payload's /api/media/file route, so image URLs stay on our own domain.
    media: { access: 'private' },
  },
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch: no overrides, uses project defaults
      return {}
    }
    if (!branch.exists) {
      // New non-default branches: auto-expire
      // Run `neon checkout <name>` to create a new branch with these settings
      return { ttl: '7d' }
    }
    // Existing branch: no changes
    return {}
  },
})
