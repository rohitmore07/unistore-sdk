const nextConfig = {
  serverExternalPackages: [
    '@unistore/core',
    '@unistore/s3',
    '@unistore/r2',
    '@unistore/gcs',
    '@unistore/azure',
    '@unistore/testing',
    '@google-cloud/storage',
    '@azure/storage-blob',
    '@aws-sdk/client-s3',
    '@aws-sdk/s3-request-presigner',
  ],
};
export default nextConfig;
