import { networkInterfaces } from 'node:os';
import type { NextConfig } from 'next';

const config: NextConfig = {
  allowedDevOrigins: Object.values(networkInterfaces()).flat()
    .flatMap(ip => ip?.family === 'IPv4' ? [ip.address] : []),
  serverExternalPackages: ['sharp'],
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
  outputFileTracingExcludes: { '*': ['./data/**/*', './exports/**/*'] },
};
export default config;
