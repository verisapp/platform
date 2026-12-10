// OpenNext for Cloudflare. No incremental cache: Veris pages are either static or per-user,
// so there is nothing to revalidate and no R2 bucket to pay for.
import { defineCloudflareConfig } from '@opennextjs/cloudflare';

export default defineCloudflareConfig();
