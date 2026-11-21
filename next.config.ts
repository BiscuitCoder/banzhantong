import type { NextConfig } from 'next';

const config: NextConfig = {
  serverExternalPackages: ['sharp'],
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
  outputFileTracingExcludes: { '*': ['./data/**/*', './exports/**/*'] },
};
export default config;
