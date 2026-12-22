// build-pages.js sets PAGES_BUILD=1 for the GitHub Pages demo: a static export under /ChainProof
// that answers from sample data. Every other build is the full server app at /.
const isPages = process.env.PAGES_BUILD === '1';
const basePath = isPages ? '/ChainProof' : '';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Keep `next dev` from writing its own notes file into the repo
  agentRules: false,
  experimental: { agentUpgrade: false },
  basePath,
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    ...(isPages ? { NEXT_PUBLIC_DEMO_MODE: 'true' } : {}),
  },
  ...(isPages ? { output: 'export' } : {}),
  images: {
    unoptimized: isPages,
    // Evidence photos are stored on Cloudinary
    remotePatterns: [{ protocol: 'https', hostname: 'res.cloudinary.com' }],
  },
  // exifr loads fs and zlib with a plain require(), which a bundled copy cannot do
  serverExternalPackages: ['bullmq', 'ioredis', 'bcryptjs', 'snarkjs', 'exifr'],
};

module.exports = nextConfig;
