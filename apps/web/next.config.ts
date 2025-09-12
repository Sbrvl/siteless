import type { NextConfig } from "next";

// The browser calls the API through this origin (decision D10), so SSE needs no CORS and the
// API token never reaches the browser. Read at build time; Docker passes it as a build argument.
const apiUrl = process.env.API_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  output: "standalone",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Pipeline and Lists were views of the map screen; they live in the CRM now (D26).
  async redirects() {
    const view = (value: string) => [{ type: "query" as const, key: "view", value }];
    return [
      { source: "/pipeline", has: view("follow-ups"), destination: "/crm/follow-ups", permanent: true },
      { source: "/pipeline", destination: "/crm/pipeline", permanent: true },
      { source: "/lists/:path*", destination: "/crm/lists/:path*", permanent: true },
      { source: "/", has: view("pipeline"), destination: "/crm/pipeline", permanent: true },
      { source: "/", has: view("lists"), destination: "/crm/lists", permanent: true },
      { source: "/", has: view("follow-ups"), destination: "/crm/follow-ups", permanent: true },
      { source: "/", has: view("crm"), destination: "/crm/leads", permanent: true },
    ];
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/:path*` }];
  },
};

export default nextConfig;
