import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["database"],
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
};

export default nextConfig;
