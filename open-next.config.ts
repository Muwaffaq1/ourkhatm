import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// Circle pages are private and per-participant, so no shared ISR cache.
export default defineCloudflareConfig();
