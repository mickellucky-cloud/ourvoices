import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    qualities: [75, 95],
  },
  // Bundle the official INEC directory snapshot with the API functions.
  outputFileTracingIncludes: {
    "/api/**/*": ["./data/inec/**/*", "./assets/fonts/**/*"],
    "/share/**/*": ["./data/inec/**/*"],
  },
};

export default nextConfig;
