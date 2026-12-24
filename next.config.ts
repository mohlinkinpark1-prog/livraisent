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
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Personne n'affiche l'app dans son propre site pour piéger un clic
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "geolocation=(self), camera=(self), microphone=()" },
        ],
      },
    ];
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
