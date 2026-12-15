import type { MetadataRoute } from 'next'

const SITIO = (process.env.SITE_URL ?? 'https://www.farpi.app').replace(/\/$/, '')

/**
 * Google puede rastrear las páginas privadas y el inicio de sesión para leer
 * el noindex que envía next.config. El rastreo de `/api` queda bloqueado.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: `${SITIO}/sitemap.xml`,
  }
}
