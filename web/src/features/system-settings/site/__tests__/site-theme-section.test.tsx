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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'
import {
  SITE_THEME_BACKGROUND_ATTRIBUTE,
  SITE_THEME_BACKGROUND_VARIABLE,
  SITE_THEME_PORTRAIT_VARIABLE,
} from '@/lib/site-theme'
import { STATUS_QUERY_KEY, STATUS_STORAGE_KEY } from '@/lib/status-query'

import { SettingsPageProvider } from '../../components/settings-page-context'
import { SiteThemeSection } from '../site-theme-section'

function Fixture(props: { backgroundImage?: string; portraitImage?: string }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  return (
    <>
      <div ref={setContainer} />
      <SettingsPageProvider actionsContainer={container}>
        <SiteThemeSection
          backgroundImage={props.backgroundImage ?? ''}
          portraitImage={props.portraitImage ?? ''}
          backgroundPosition='center'
          cardOpacity={68}
          glassCards
        />
      </SettingsPageProvider>
    </>
  )
}

async function renderSection(
  props: {
    backgroundImage?: string
    portraitImage?: string
  } = {}
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => <Fixture {...props} />,
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  return {
    client,
    landscapeInput: await screen.findByRole('textbox', {
      name: 'Landscape background image',
    }),
    portraitInput: screen.getByRole('textbox', {
      name: 'Portrait background image',
    }),
  }
}

function fileInputs(): HTMLInputElement[] {
  return [...document.querySelectorAll<HTMLInputElement>('input[type="file"]')]
}

beforeEach(() => {
  window.localStorage.clear()
  document.body.removeAttribute(SITE_THEME_BACKGROUND_ATTRIBUTE)
  document.body.style.removeProperty(SITE_THEME_BACKGROUND_VARIABLE)
  document.body.style.removeProperty(SITE_THEME_PORTRAIT_VARIABLE)
})

afterEach(() => {
  vi.restoreAllMocks()
  window.localStorage.clear()
  document.body.removeAttribute(SITE_THEME_BACKGROUND_ATTRIBUTE)
  document.body.style.removeProperty(SITE_THEME_BACKGROUND_VARIABLE)
  document.body.style.removeProperty(SITE_THEME_PORTRAIT_VARIABLE)
})

test('saving a background image seeds the status cache and localStorage so a stale status refresh cannot clear it', async () => {
  vi.spyOn(api, 'put').mockResolvedValue({ data: { success: true } })
  const user = userEvent.setup()
  const { client, landscapeInput } = await renderSection()

  await user.type(landscapeInput, 'https://cdn.example.com/bg.png')
  await user.tab()
  await user.click(screen.getByRole('button', { name: 'Save site theme' }))

  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith('/api/option/', {
      key: 'theme.background_image',
      value: 'https://cdn.example.com/bg.png',
    })
  )

  // The saved value is previewed on the body immediately.
  await waitFor(() =>
    expect(document.body.getAttribute(SITE_THEME_BACKGROUND_ATTRIBUTE)).toBe(
      'true'
    )
  )

  // ...and pinned into the shared status cache so later status applies read it.
  const cachedStatus =
    client.getQueryData<Record<string, unknown>>(STATUS_QUERY_KEY)
  expect(cachedStatus?.site_theme).toEqual({
    background_image: 'https://cdn.example.com/bg.png',
    background_image_portrait: '',
    glass_cards: true,
    background_position: 'center',
    card_opacity: 68,
  })

  // The localStorage snapshot used on the next cold start also carries it.
  const stored = JSON.parse(
    window.localStorage.getItem(STATUS_STORAGE_KEY) ?? '{}'
  )
  expect(stored.site_theme).toEqual({
    background_image: 'https://cdn.example.com/bg.png',
    background_image_portrait: '',
    glass_cards: true,
    background_position: 'center',
    card_opacity: 68,
  })
})

test('saving a portrait URL persists only the portrait option and applies it', async () => {
  vi.spyOn(api, 'put').mockResolvedValue({ data: { success: true } })
  const user = userEvent.setup()
  const { portraitInput } = await renderSection()

  await user.type(portraitInput, 'https://cdn.example.com/tall.png')
  await user.tab()
  await user.click(screen.getByRole('button', { name: 'Save site theme' }))

  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith('/api/option/', {
      key: 'theme.background_image_portrait',
      value: 'https://cdn.example.com/tall.png',
    })
  )
  expect(api.put).toHaveBeenCalledTimes(1)

  await waitFor(() =>
    expect(
      document.body.style.getPropertyValue(SITE_THEME_PORTRAIT_VARIABLE)
    ).toContain('https://cdn.example.com/tall.png')
  )
})

test('uploading a landscape image posts the landed variant and applies the returned URL', async () => {
  vi.spyOn(api, 'post').mockResolvedValue({
    data: {
      success: true,
      data: {
        variant: 'landscape',
        url: '/uploads/theme/1712345678-abcdef.png',
      },
    },
  })
  const user = userEvent.setup()
  const { client, landscapeInput, portraitInput } = await renderSection()

  const [landscapeFile] = fileInputs()
  expect(landscapeFile).toBeDefined()
  await user.upload(
    landscapeFile,
    new File(['fake-bytes'], 'bg.png', { type: 'image/png' })
  )

  await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
  const [url, body] = vi.mocked(api.post).mock.calls[0]
  expect(url).toBe('/api/option/theme/background')
  expect(body).toBeInstanceOf(FormData)
  expect((body as FormData).get('variant')).toBe('landscape')

  // The returned URL is written back into the landscape field only...
  await waitFor(() =>
    expect(landscapeInput).toHaveValue('/uploads/theme/1712345678-abcdef.png')
  )
  expect(portraitInput).toHaveValue('')

  // ...and immediately previewed on the body.
  await waitFor(() =>
    expect(document.body.getAttribute(SITE_THEME_BACKGROUND_ATTRIBUTE)).toBe(
      'true'
    )
  )

  // The shared status cache is seeded with the uploaded URL.
  const cachedStatus =
    client.getQueryData<Record<string, unknown>>(STATUS_QUERY_KEY)
  expect(cachedStatus?.site_theme).toEqual({
    background_image: '/uploads/theme/1712345678-abcdef.png',
    background_image_portrait: '',
    glass_cards: true,
    background_position: 'center',
    card_opacity: 68,
  })
})

test('uploading a portrait image posts the portrait variant and keeps the landscape image untouched', async () => {
  vi.spyOn(api, 'post').mockResolvedValue({
    data: {
      success: true,
      data: {
        variant: 'portrait',
        url: '/uploads/theme/1712345678-tall.png',
      },
    },
  })
  const user = userEvent.setup()
  const { landscapeInput, portraitInput } = await renderSection()

  const portraitFile = fileInputs()[1]
  expect(portraitFile).toBeDefined()
  await user.upload(
    portraitFile,
    new File(['fake-bytes'], 'tall.png', { type: 'image/png' })
  )

  await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
  const [, body] = vi.mocked(api.post).mock.calls[0]
  expect((body as FormData).get('variant')).toBe('portrait')

  await waitFor(() =>
    expect(portraitInput).toHaveValue('/uploads/theme/1712345678-tall.png')
  )
  expect(landscapeInput).toHaveValue('')
  expect(
    document.body.style.getPropertyValue(SITE_THEME_PORTRAIT_VARIABLE)
  ).toContain('/uploads/theme/1712345678-tall.png')
})

test('removing the portrait image requests the portrait variant only', async () => {
  vi.spyOn(api, 'delete').mockResolvedValue({ data: { success: true } })
  await renderSection({
    backgroundImage: '/assets/wide.webp',
    portraitImage: '/assets/tall.webp',
  })

  const user = userEvent.setup()
  const removeButtons = await screen.findAllByRole('button', {
    name: 'Remove image',
  })
  await user.click(removeButtons[1])

  await waitFor(() =>
    expect(api.delete).toHaveBeenCalledWith('/api/option/theme/background', {
      params: { variant: 'portrait' },
    })
  )
  await waitFor(() =>
    expect(
      screen.getByRole('textbox', { name: 'Portrait background image' })
    ).toHaveValue('')
  )
})
