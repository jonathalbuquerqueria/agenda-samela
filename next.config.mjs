/** @type {import('next').NextConfig} */
const nextConfig = {
  // Desabilita cache de páginas para garantir dados frescos
  headers: async () => [
    {
      source: '/api/:path*',
      headers: [
        { key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate' },
        { key: 'Pragma', value: 'no-cache' },
      ],
    },
  ],
};

export default nextConfig;
