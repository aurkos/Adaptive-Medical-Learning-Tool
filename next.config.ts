import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingIncludes: {
    "/api/**": ["./data/case-bank/**", "./migrations/**"],
  },
};

export default nextConfig;
