import type { MetadataRoute } from 'next'

const SITIO = (process.env.SITE_URL ?? 'https://www.farpi.app').replace(/\/$/, '')

/**
 * Las páginas privadas se pueden rastrear para que Google vea el noindex que
 * envía next.config. Se evita el rastreo de `/api` y `/auth`.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/auth/'] },
    sitemap: `${SITIO}/sitemap.xml`,
  }
}
