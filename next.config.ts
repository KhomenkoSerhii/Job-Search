import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingExcludes: { "/*": ["./.direct/**/*", "./research/**/*"] },
};

export default nextConfig;
