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
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import * as z from 'zod'

import { Form } from '@/components/ui/form'
import { Slider } from '@/components/ui/slider'
import { handleServerError } from '@/lib/handle-server-error'
import {
  applySiteTheme,
  normalizeBackgroundPosition,
  normalizeCardOpacity,
  sanitizeBackgroundImage,
  type SiteTheme,
  type SiteThemeImageVariant,
} from '@/lib/site-theme'
import { STATUS_QUERY_KEY, STATUS_STORAGE_KEY } from '@/lib/status-query'

import { removeThemeBackground, uploadThemeBackground } from '../api'
import {
  SettingsForm,
  SettingsSwitchField,
} from '../components/settings-form-layout'
import { SettingsPageFormActions } from '../components/settings-page-context'
import { SettingsSection } from '../components/settings-section'
import { useUpdateOption } from '../hooks/use-update-option'
import {
  ThemeBackgroundField,
  type ThemeBackgroundFormValues,
} from './theme-background-field'

type SiteThemeSectionProps = {
  backgroundImage: string
  portraitImage: string
  backgroundPosition: string
  glassCards: boolean
  cardOpacity: number
}

const BACKGROUND_IMAGE_OPTION = 'theme.background_image'
const PORTRAIT_IMAGE_OPTION = 'theme.background_image_portrait'
const BACKGROUND_POSITION_OPTION = 'theme.background_position'
const GLASS_CARDS_OPTION = 'theme.glass_cards'
const CARD_OPACITY_OPTION = 'theme.card_opacity'

/** Focus presets in the order they render in the 3x3 picker. */
const POSITION_GRID: string[][] = [
  ['left top', 'center top', 'right top'],
  ['left center', 'center', 'right center'],
  ['left bottom', 'center bottom', 'right bottom'],
]

/** English source strings used as i18n keys for the focus picker buttons. */
const POSITION_LABEL_KEYS: Record<string, string> = {
  'left top': 'Top left',
  'center top': 'Top center',
  'right top': 'Top right',
  'left center': 'Left center',
  center: 'Center',
  'right center': 'Right center',
  'left bottom': 'Bottom left',
  'center bottom': 'Bottom center',
  'right bottom': 'Bottom right',
}

export function SiteThemeSection(props: SiteThemeSectionProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const updateOption = useUpdateOption()
  const [glassCards, setGlassCards] = useState(props.glassCards)
  const [backgroundPosition, setBackgroundPosition] = useState(
    normalizeBackgroundPosition(props.backgroundPosition)
  )
  const [cardOpacity, setCardOpacity] = useState(
    normalizeCardOpacity(props.cardOpacity)
  )
  const [uploadingVariant, setUploadingVariant] =
    useState<SiteThemeImageVariant | null>(null)
  const form = useForm<ThemeBackgroundFormValues>({
    resolver: zodResolver(
      z.object({
        backgroundImage: z
          .string()
          .refine(
            (value) =>
              value.trim() === '' || sanitizeBackgroundImage(value) !== '',
            {
              error: t('Must be an http(s) URL or a path starting with /'),
            }
          ),
        portraitImage: z
          .string()
          .refine(
            (value) =>
              value.trim() === '' || sanitizeBackgroundImage(value) !== '',
            {
              error: t('Must be an http(s) URL or a path starting with /'),
            }
          ),
      })
    ),
    defaultValues: {
      backgroundImage: props.backgroundImage,
      portraitImage: props.portraitImage,
    },
  })

  useEffect(() => {
    form.reset({
      backgroundImage: props.backgroundImage,
      portraitImage: props.portraitImage,
    })
  }, [props.backgroundImage, props.portraitImage, form])

  useEffect(() => {
    setGlassCards(props.glassCards)
  }, [props.glassCards])

  useEffect(() => {
    setBackgroundPosition(normalizeBackgroundPosition(props.backgroundPosition))
  }, [props.backgroundPosition])

  useEffect(() => {
    setCardOpacity(normalizeCardOpacity(props.cardOpacity))
  }, [props.cardOpacity])

  /** Server-side switch: either image alone keeps the site theme active. */
  const hasBackground = Boolean(props.backgroundImage || props.portraitImage)

  /**
   * Persist the theme straight into the shared `/api/status` cache and its
   * localStorage snapshot, then apply it to `<body>`.
   *
   * Without this, the immediate `applySiteTheme` preview is fragile: any
   * `/api/status` refetch that resolves with the pre-save payload (an in-flight
   * request, a stale snapshot on reload) runs `applySiteThemeFromStatus` with
   * the old/empty `site_theme` and wipes the background — the "flashes then
   * disappears" symptom. Seeding the cache first guarantees every later status
   * apply observes the value we just saved.
   */
  const previewTheme = (overrides: Partial<SiteTheme>) => {
    const theme: SiteTheme = {
      backgroundImage: props.backgroundImage,
      portraitImage: props.portraitImage,
      backgroundPosition,
      glassCards,
      cardOpacity,
      ...overrides,
    }
    const siteTheme = {
      background_image: theme.backgroundImage,
      background_image_portrait: theme.portraitImage,
      background_position: theme.backgroundPosition,
      glass_cards: theme.glassCards,
      card_opacity: theme.cardOpacity,
    }
    queryClient.setQueryData<Record<string, unknown> | null>(
      STATUS_QUERY_KEY,
      (prev) => ({ ...prev, site_theme: siteTheme })
    )
    try {
      const raw = window.localStorage.getItem(STATUS_STORAGE_KEY)
      const cached = raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
      window.localStorage.setItem(
        STATUS_STORAGE_KEY,
        JSON.stringify({ ...cached, site_theme: siteTheme })
      )
    } catch {
      /* Storage can be unavailable (private mode); the cache seed still holds. */
    }
    applySiteTheme(theme)
  }

  const onSubmit = async (values: ThemeBackgroundFormValues) => {
    const nextImage = values.backgroundImage.trim()
    const nextPortrait = values.portraitImage.trim()
    const imageChanged = nextImage !== props.backgroundImage
    const portraitChanged = nextPortrait !== props.portraitImage
    if (!imageChanged && !portraitChanged) return
    if (imageChanged) {
      await updateOption.mutateAsync({
        key: BACKGROUND_IMAGE_OPTION,
        value: nextImage,
      })
    }
    if (portraitChanged) {
      await updateOption.mutateAsync({
        key: PORTRAIT_IMAGE_OPTION,
        value: nextPortrait,
      })
    }
    // Pin the saved values before previewing so a racing stale status response
    // cannot clear them back to the previous images.
    previewTheme({
      backgroundImage: nextImage,
      portraitImage: nextPortrait,
    })
  }

  const handleGlassCardsChange = (checked: boolean) => {
    const previousGlassCards = glassCards
    setGlassCards(checked)
    // The mutation hook reports failures itself; roll the switch back so the
    // control keeps matching the persisted option.
    updateOption
      .mutateAsync({ key: GLASS_CARDS_OPTION, value: checked })
      .then(() => previewTheme({ glassCards: checked }))
      .catch(() => setGlassCards(previousGlassCards))
  }

  const handleBackgroundPositionChange = (next: string) => {
    const normalized = normalizeBackgroundPosition(next)
    if (normalized === backgroundPosition) return
    const previous = backgroundPosition
    setBackgroundPosition(normalized)
    updateOption
      .mutateAsync({ key: BACKGROUND_POSITION_OPTION, value: normalized })
      .then(() => previewTheme({ backgroundPosition: normalized }))
      .catch(() => setBackgroundPosition(previous))
  }

  /**
   * Card opacity is previewed instantly (so dragging the slider is live) but
   * only persisted when the user releases the slider, to avoid a request per
   * pixel. `onValueCommit` calls this.
   */
  const previewCardOpacity = (next: number) => {
    const normalized = normalizeCardOpacity(next)
    setCardOpacity(normalized)
    previewTheme({ cardOpacity: normalized })
  }

  const commitCardOpacity = (next: number) => {
    const normalized = normalizeCardOpacity(next)
    if (normalized === normalizeCardOpacity(props.cardOpacity)) return
    updateOption
      .mutateAsync({ key: CARD_OPACITY_OPTION, value: normalized })
      .catch(() => setCardOpacity(normalizeCardOpacity(props.cardOpacity)))
  }

  /**
   * Refresh both the settings form and the live theme after the backend stored a
   * new background. The upload endpoint already persisted the option, so this
   * only mirrors the returned URL into the UI and the shared status cache.
   */
  const applyUploadedBackground = (
    variant: SiteThemeImageVariant,
    url: string
  ) => {
    if (variant === 'portrait') {
      form.setValue('portraitImage', url, { shouldDirty: false })
      previewTheme({ portraitImage: url })
      return
    }
    form.setValue('backgroundImage', url, { shouldDirty: false })
    previewTheme({ backgroundImage: url })
  }

  const handleBackgroundFileSelect = async (
    variant: SiteThemeImageVariant,
    file: File
  ) => {
    setUploadingVariant(variant)
    try {
      const result = await uploadThemeBackground(file, variant)
      if (!result.success) {
        handleServerError(result, t('Failed to upload image'))
        return
      }
      const url = result.data?.url ?? ''
      if (!url) return
      applyUploadedBackground(variant, url)
      // Keep the settings cache fresh so re-opening the section shows the URL.
      queryClient.invalidateQueries({ queryKey: ['system-options'] })
      toast.success(t('Image uploaded'))
    } catch (error) {
      handleServerError(error, t('Failed to upload image'))
    } finally {
      setUploadingVariant(null)
    }
  }

  const handleRemoveBackground = async (variant: SiteThemeImageVariant) => {
    const saved =
      variant === 'portrait' ? props.portraitImage : props.backgroundImage
    if (!saved) return
    setUploadingVariant(variant)
    try {
      const result = await removeThemeBackground(variant)
      if (!result.success) {
        handleServerError(result, t('Failed to remove image'))
        return
      }
      applyUploadedBackground(variant, '')
      queryClient.invalidateQueries({ queryKey: ['system-options'] })
      toast.success(t('Image removed'))
    } catch (error) {
      handleServerError(error, t('Failed to remove image'))
    } finally {
      setUploadingVariant(null)
    }
  }

  return (
    <SettingsSection title={t('Site Theme')}>
      <Form {...form}>
        <SettingsForm onSubmit={form.handleSubmit(onSubmit)}>
          <SettingsPageFormActions
            onSave={form.handleSubmit(onSubmit)}
            isSaving={updateOption.isPending}
            saveLabel='Save site theme'
          />
          <ThemeBackgroundField
            control={form.control}
            name='backgroundImage'
            label={t('Landscape background image')}
            description={`${t(
              'Upload an image file (stored on this site) or paste a URL. Leave empty to turn the site theme off.'
            )} ${t(
              'The background image is fixed and covers the viewport. Pick a low-contrast image so text stays readable.'
            )} ${t('Shown on wide screens such as desktop and phones held sideways.')}`}
            savedValue={props.backgroundImage}
            uploading={uploadingVariant === 'landscape'}
            onSelectFile={(file) =>
              handleBackgroundFileSelect('landscape', file)
            }
            onRemove={() => handleRemoveBackground('landscape')}
          />
          <ThemeBackgroundField
            control={form.control}
            name='portraitImage'
            label={t('Portrait background image')}
            description={`${t(
              'Upload an image file (stored on this site) or paste a URL.'
            )} ${t(
              'Shown on narrow or upright screens such as phones and tablets in portrait. Leave empty to reuse the landscape image.'
            )}`}
            savedValue={props.portraitImage}
            uploading={uploadingVariant === 'portrait'}
            onSelectFile={(file) =>
              handleBackgroundFileSelect('portrait', file)
            }
            onRemove={() => handleRemoveBackground('portrait')}
          />
          <div className='space-y-2 lg:col-span-2'>
            <div className='text-sm leading-none font-medium'>
              {t('Background focus point')}
            </div>
            <div className='flex flex-wrap items-center gap-3'>
              <div
                className='grid grid-cols-3 gap-1 rounded-lg border p-1'
                role='group'
                aria-label={t('Background focus point')}
              >
                {POSITION_GRID.flat().map((position) => {
                  const selected = position === backgroundPosition
                  return (
                    <button
                      key={position}
                      type='button'
                      aria-label={t(POSITION_LABEL_KEYS[position])}
                      aria-pressed={selected}
                      disabled={updateOption.isPending || !hasBackground}
                      onClick={() => handleBackgroundPositionChange(position)}
                      className={`flex size-9 items-center justify-center rounded-md border transition-colors ${
                        selected
                          ? 'border-primary bg-primary/10'
                          : 'border-border/60 hover:bg-muted'
                      }`}
                    >
                      <span
                        className={`size-2 rounded-full ${
                          selected ? 'bg-primary' : 'bg-muted-foreground/50'
                        }`}
                      />
                    </button>
                  )
                })}
              </div>
              <p className='text-muted-foreground max-w-xs text-xs'>
                {t(
                  'Which part of each image stays visible when the screen crops it. Both background images share this focus point.'
                )}
              </p>
            </div>
          </div>
          <SettingsSwitchField
            controlId='site-theme-glass-cards'
            checked={glassCards}
            onCheckedChange={handleGlassCardsChange}
            disabled={updateOption.isPending}
            label={t('Glass card style')}
            description={t(
              'Frosted card, popover, and sidebar surfaces on top of the background image.'
            )}
          />
          <div className='space-y-2 lg:col-span-2'>
            <div className='flex items-center justify-between'>
              <label
                htmlFor='site-theme-card-opacity'
                className='text-sm leading-none font-medium'
              >
                {t('Card opacity')}
              </label>
              <span className='text-muted-foreground text-sm tabular-nums'>
                {cardOpacity}%
              </span>
            </div>
            <Slider
              id='site-theme-card-opacity'
              min={0}
              max={100}
              step={1}
              value={[cardOpacity]}
              disabled={updateOption.isPending || !hasBackground || !glassCards}
              onValueChange={(value) => {
                const next = Array.isArray(value) ? value[0] : value
                previewCardOpacity(next)
              }}
              onValueCommitted={(value) => {
                const next = Array.isArray(value) ? value[0] : value
                commitCardOpacity(next)
              }}
            />
            <p className='text-muted-foreground text-xs'>
              {t(
                'Opacity of the glass panels (cards, popovers, sidebar). Lower values let more of the background image show through.'
              )}
            </p>
          </div>
        </SettingsForm>
      </Form>
    </SettingsSection>
  )
}
