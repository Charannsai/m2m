/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    externalDir: true, // allow importing from ../shared
  },
};

export default nextConfig;
