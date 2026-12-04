import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/apr-checker', '/privacy', '/terms'],
        disallow: ['/admin', '/login', '/signup', '/forgot-password', '/reset-password', '/verify-email', '/api/'],
      },
    ],
  };
}
