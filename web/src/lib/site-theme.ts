/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
/**
 * Site theme plugin.
 *
 * The administrator configures background images in Site Settings; the backend
 * publishes them through `/api/status` as `site_theme`. This module turns that
 * payload into the `<body>` attributes consumed by `styles/site-theme.css`.
 *
 * Two images are supported: the landscape one for wide viewports and the
 * portrait one for narrow or upright screens. Each falls back to the other, and
 * an empty pair removes every theme attribute, leaving the default dashboard
 * untouched.
 */

export type SiteTheme = {
  /**
   * Wide-viewport background. Absolute http(s) URL or root-relative path.
   * Empty falls back to `portraitImage`.
   */
  backgroundImage: string
  /**
   * Narrow/upright-viewport background. Empty falls back to `backgroundImage`.
   */
  portraitImage: string
  /**
   * CSS background-position keyword pair controlling which region of the image
   * stays visible when the viewport crops it (e.g. a landscape image on a
   * portrait screen). Restricted to the presets below.
   */
  backgroundPosition: string
  /** Frosted card/popover/sidebar surfaces on top of the background image. */
  glassCards: boolean
  /** Opacity (0-100) of the glass panels; lower shows more of the image. */
  cardOpacity: number
}

/** Which background image an upload or removal addresses. */
export type SiteThemeImageVariant = 'landscape' | 'portrait'

/** Allowed focus presets mapped to CSS background-position values. */
export const SITE_THEME_BACKGROUND_POSITIONS = [
  'left top',
  'center top',
  'right top',
  'left center',
  'center',
  'right center',
  'left bottom',
  'center bottom',
  'right bottom',
] as const

export type SiteThemeBackgroundPosition =
  (typeof SITE_THEME_BACKGROUND_POSITIONS)[number]

export const DEFAULT_BACKGROUND_POSITION: SiteThemeBackgroundPosition = 'center'

/** Matches the backend default for the glass panel opacity. */
export const DEFAULT_CARD_OPACITY = 68

export const DEFAULT_SITE_THEME: SiteTheme = {
  backgroundImage: '',
  portraitImage: '',
  backgroundPosition: DEFAULT_BACKGROUND_POSITION,
  glassCards: true,
  cardOpacity: DEFAULT_CARD_OPACITY,
}

export const SITE_THEME_BACKGROUND_ATTRIBUTE = 'data-site-theme-background'
export const SITE_THEME_GLASS_ATTRIBUTE = 'data-site-theme-glass'
export const SITE_THEME_BACKGROUND_VARIABLE = '--site-theme-background-image'
export const SITE_THEME_PORTRAIT_VARIABLE =
  '--site-theme-background-image-portrait'
export const SITE_THEME_POSITION_VARIABLE = '--site-theme-background-position'
export const SITE_THEME_CARD_OPACITY_VARIABLE = '--site-theme-card-opacity'
/** Percentage form of the card opacity, precomputed for WebKit compatibility.
 * `color-mix(in oklch, … calc(var(--x) * 1%), …)` is not parsed by every
 * WebKit version, so the CSS consumes this ready-to-use `68%` value first. */
export const SITE_THEME_CARD_ALPHA_VARIABLE = '--site-theme-card-alpha'

/** Clamp an arbitrary value to an integer 0-100, defaulting when unset. */
export function normalizeCardOpacity(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_CARD_OPACITY
  return Math.min(100, Math.max(0, Math.round(parsed)))
}

/** Normalize an arbitrary value to a supported focus preset. */
export function normalizeBackgroundPosition(
  value: unknown
): SiteThemeBackgroundPosition {
  if (typeof value !== 'string') return DEFAULT_BACKGROUND_POSITION
  const normalized = value.trim().toLowerCase().replaceAll(/\s+/g, ' ')
  const match = SITE_THEME_BACKGROUND_POSITIONS.find((p) => p === normalized)
  return match ?? DEFAULT_BACKGROUND_POSITION
}

/**
 * Reject anything that cannot be placed safely inside a CSS `url("...")` token
 * or that would load a non-http resource. Mirrors the backend validation in
 * `setting/theme_setting`; the client re-checks so a stale or hand-edited
 * status payload cannot inject CSS.
 */
export function sanitizeBackgroundImage(value: unknown): string {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (trimmed === '') return ''
  if (/[\s"'()\\<>]/.test(trimmed)) return ''
  if (trimmed.startsWith('//')) return ''
  if (trimmed.startsWith('/')) return trimmed
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''
    return trimmed
  } catch {
    return ''
  }
}

function toGlassCards(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  if (value === 'true') return true
  if (value === 'false') return false
  return DEFAULT_SITE_THEME.glassCards
}

/** Normalize the `site_theme` field of `/api/status`. */
export function readSiteTheme(
  status: Record<string, unknown> | null | undefined
): SiteTheme {
  const raw = status?.site_theme
  if (!raw || typeof raw !== 'object') return DEFAULT_SITE_THEME
  const payload = raw as Record<string, unknown>
  return {
    backgroundImage: sanitizeBackgroundImage(payload.background_image),
    portraitImage: sanitizeBackgroundImage(payload.background_image_portrait),
    backgroundPosition: normalizeBackgroundPosition(
      payload.background_position
    ),
    glassCards: toGlassCards(payload.glass_cards),
    cardOpacity: normalizeCardOpacity(payload.card_opacity),
  }
}

/**
 * Mirror the theme onto `<body>`. Idempotent: it only adds/removes the
 * attributes and the background variables, so repeated status refreshes are
 * cheap.
 */
export function applySiteTheme(theme: SiteTheme, doc?: Document): void {
  if (typeof document === 'undefined' && !doc) return
  const target = doc ?? document
  const body = target.body
  if (!body) return

  // Each image covers the other's gap: a site that only uploads a portrait
  // image still shows it on wide screens, and vice versa. The stylesheet then
  // picks the portrait variable on narrow/upright viewports.
  const wideImage = theme.backgroundImage || theme.portraitImage
  const narrowImage = theme.portraitImage || theme.backgroundImage

  if (wideImage) {
    body.setAttribute(SITE_THEME_BACKGROUND_ATTRIBUTE, 'true')
    body.style.setProperty(
      SITE_THEME_BACKGROUND_VARIABLE,
      `url("${wideImage}")`
    )
    body.style.setProperty(
      SITE_THEME_PORTRAIT_VARIABLE,
      `url("${narrowImage}")`
    )
    body.style.setProperty(
      SITE_THEME_POSITION_VARIABLE,
      normalizeBackgroundPosition(theme.backgroundPosition)
    )
    body.style.setProperty(
      SITE_THEME_CARD_OPACITY_VARIABLE,
      String(normalizeCardOpacity(theme.cardOpacity))
    )
    body.style.setProperty(
      SITE_THEME_CARD_ALPHA_VARIABLE,
      `${normalizeCardOpacity(theme.cardOpacity)}%`
    )
  } else {
    body.removeAttribute(SITE_THEME_BACKGROUND_ATTRIBUTE)
    body.style.removeProperty(SITE_THEME_BACKGROUND_VARIABLE)
    body.style.removeProperty(SITE_THEME_PORTRAIT_VARIABLE)
    body.style.removeProperty(SITE_THEME_POSITION_VARIABLE)
    body.style.removeProperty(SITE_THEME_CARD_OPACITY_VARIABLE)
    body.style.removeProperty(SITE_THEME_CARD_ALPHA_VARIABLE)
  }

  if (wideImage && theme.glassCards) {
    body.setAttribute(SITE_THEME_GLASS_ATTRIBUTE, 'true')
  } else {
    body.removeAttribute(SITE_THEME_GLASS_ATTRIBUTE)
  }
}

/** Apply the theme carried by a `/api/status` payload. */
export function applySiteThemeFromStatus(
  status: Record<string, unknown> | null | undefined,
  doc?: Document
): void {
  applySiteTheme(readSiteTheme(status), doc)
}
