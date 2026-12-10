import type { NextConfig } from 'next';
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';

// cacheComponents and partialPrefetching (create-next-app defaults) are off: OpenNext 1.20 warns that
// Cache Components are not fully supported on Cloudflare yet, and Veris pages do not need them.
const nextConfig: NextConfig = {
  // Trade files go up to 5 MB (lib/server/tests.ts MAX_FILE_BYTES) plus multipart overhead.
  experimental: { serverActions: { bodySizeLimit: '5.2mb' } },
};

export default nextConfig;

// Gives `next dev` the same Cloudflare bindings the Worker gets.
initOpenNextCloudflareForDev();
