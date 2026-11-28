import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  // The new diagnosis moved to the home page; old links and installed shortcuts keep working.
  async redirects() {
    return [
      { source: "/diagnosticos/nuevo", destination: "/", permanent: false },
    ];
  },
  experimental: {
    serverActions: {
      // Up to 5 compressed photos of MAX_PHOTO_BYTES (src/models/diagnosis.ts) plus the form.
      bodySizeLimit: "11mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
