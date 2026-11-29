import type { NextConfig } from "next";
import { BASE_PATH } from "./src/constants/basePath";

const nextConfig: NextConfig = {
  // Copies only the files the server needs into .next/standalone, for a small Docker image.
  output: "standalone",
  // Home Assistant's ingress proxy serves the web under this path (see src/constants/basePath.ts).
  basePath: BASE_PATH,
};

export default nextConfig;
