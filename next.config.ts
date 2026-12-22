import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Test sur téléphone en dev via un tunnel HTTPS (npx cloudflared tunnel --url http://localhost:3000)
  allowedDevOrigins: ["*.trycloudflare.com"],
  partialPrefetching: true,
  experimental: {
    // Photos produits jusqu'à 2 Mo envoyées par Server Action (+ marge multipart)
    serverActions: { bodySizeLimit: "3mb" },
  },
  // Site de présentation : pages statiques fabriquées par scripts/build-site.mjs
  async rewrites() {
    return [
      { source: "/decouvrir", destination: "/decouvrir/fr.html" },
      { source: "/decouvrir/ar", destination: "/decouvrir/ar.html" },
    ];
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
