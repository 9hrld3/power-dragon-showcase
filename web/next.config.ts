import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The showroom is a static page without a framework; the case study is a Next.js page.
  rewrites: async () => [
    { source: "/", destination: "/showroom/index.html" },
    { source: "/en", destination: "/showroom/en.html" },
  ],
  headers: async () => [
    { source: "/:folder(models|posters)/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
    { source: "/showroom/models/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
  ],
};

export default nextConfig;
