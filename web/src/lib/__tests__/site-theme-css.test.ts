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
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, test } from 'vitest'

// WebKit (Safari / iOS Edge) either rejects newer CSS syntax or paints the
// negative-z fixed layer behind an opaque body. These rules keep the configured
// background image visible on those engines; assert the source so a future
// "cleanup" cannot silently reintroduce the hidden-background regression.
const css = readFileSync(
  resolve(import.meta.dirname, '../../styles/site-theme.css'),
  'utf8'
)

function countOccurrences(needle: string): number {
  return css.split(needle).length - 1
}

describe('site-theme WebKit compatibility', () => {
  test('keeps the body background transparent and isolated for the fixed image layer', () => {
    const bodyRule = css.match(
      /body\[data-site-theme-background='true'\] \{[\s\S]*?\n\}/
    )?.[0]
    expect(bodyRule).toContain('background-color: transparent')
    expect(bodyRule).toContain('isolation: isolate')
  })

  test('declares an srgb overlay fallback before the oklch overlay', () => {
    expect(css).toContain(
      'color-mix(in srgb, var(--background) 60%, transparent)'
    )
    expect(css).toContain(
      'color-mix(in oklch, var(--background) 60%, transparent)'
    )
  })

  test('keeps translucent srgb fallbacks for every glass surface', () => {
    for (const surface of ['--card', '--popover', '--sidebar']) {
      expect(css).toContain(
        `color-mix(\n    in srgb,\n    var(${surface}) var(--site-theme-card-alpha, 68%),\n    transparent\n  )`
      )
    }
  })

  test('does not make surfaces fully opaque under reduced transparency', () => {
    const reduced = css.match(
      /@media \(prefers-reduced-transparency: reduce\) \{[\s\S]*?\n\}/
    )?.[0]
    expect(reduced).toBeDefined()
    expect(reduced).not.toContain('background-color: var(--card)')
    expect(reduced).not.toContain('background-color: var(--popover)')
    expect(reduced).not.toContain('background-color: var(--sidebar)')
    expect(countOccurrences('var(--site-theme-card-alpha, 68%)')).toBeGreaterThanOrEqual(3)
  })
})
