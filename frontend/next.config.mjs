import createNextIntlPlugin from 'next-intl/plugin';
import { APP_BASE_PATH } from './src/config/app.mjs';

const withNextIntl = createNextIntlPlugin();

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  output: 'standalone',
  // Browser tests must not overwrite a running developer server's build files.
  distDir: process.env.ASSESSMENT_BROWSER_TESTS === '1' ? '.next-playwright' : '.next',

  basePath: APP_BASE_PATH,

  experimental: {
    serverActions: {
      // The production proxy forwards its internal host instead of the public one.
      allowedOrigins: ['iris.sysresearch.org'],
    },
  },

  async redirects() {
    return [
      { source: '/maturity-models/new', destination: '/curator/maturity-models/new', permanent: false },
      { source: '/maturity-models/:id/edit', destination: '/curator/maturity-models/:id/edit', permanent: false },
      { source: '/evaluate/:path*', destination: '/curator/evaluate/:path*', permanent: false },
    ];
  },

  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'http://backend:8080/api/:path*',
      },
    ];
  },

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn-icons-png.flaticon.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "www.pikpng.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "png.pngtree.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "static.vecteezy.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "www.flaticon.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "www.workitdaily.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "cdn-icons-png.freepik.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "cdn.pixabay.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "sastudenthubdev.blob.core.windows.net",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "sastudenthubprod.blob.core.windows.net",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "api.dicebear.com",
        pathname: "/**",
      },
    ],
  },
};

export default withNextIntl(nextConfig);
