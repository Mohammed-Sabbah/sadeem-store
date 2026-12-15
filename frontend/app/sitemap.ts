import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').trim().replace(/\/$/, '');
  const lastModified = new Date();

  return [
    { url: `${siteUrl}/`, lastModified, changeFrequency: 'daily', priority: 1 },
    { url: `${siteUrl}/explore`, lastModified, changeFrequency: 'daily', priority: 0.9 },
    { url: `${siteUrl}/policy`, lastModified, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${siteUrl}/returns`, lastModified, changeFrequency: 'monthly', priority: 0.4 },
  ];
}
