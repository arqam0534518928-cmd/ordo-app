import type { NextConfig } from "next";
import { randomUUID } from "node:crypto";

const config: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  generateBuildId: async () => randomUUID(),
  // Next loads this file in separate workers. Use the single ID it assigns
  // to all compilations, including the client and the version route.
  webpack(config, { buildId, dev, webpack }) {
    config.plugins.push(new webpack.DefinePlugin({
      "process.env.ORDO_BUILD_ID": JSON.stringify(dev ? "dev" : buildId),
    }));
    return config;
  },
  async headers() {
    return ["/", "/api/:path*", "/manifest.json"].map(source => ({
      source,
      headers: [{ key: "Cache-Control", value: "private, no-store, must-revalidate" }],
    }));
  },
};
export default config;
