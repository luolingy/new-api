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
import { useRef } from 'react'
import type { Control } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'

/** Both site theme background URLs, edited as one settings form. */
export type ThemeBackgroundFormValues = {
  backgroundImage: string
  portraitImage: string
}

type ThemeBackgroundFieldProps = {
  control: Control<ThemeBackgroundFormValues>
  name: keyof ThemeBackgroundFormValues
  label: string
  description: string
  /** Persisted URL; an empty value keeps the upload path but hides removal. */
  savedValue: string
  uploading: boolean
  onSelectFile: (file: File) => void
  onRemove: () => void
}

/**
 * One background image URL with its upload and remove actions. The landscape
 * and portrait images share this field so both keep the same editing behavior.
 */
export function ThemeBackgroundField(props: ThemeBackgroundFieldProps) {
  const { t } = useTranslation()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  return (
    <FormField
      control={props.control}
      name={props.name}
      render={({ field }) => (
        <FormItem className='lg:col-span-2'>
          <FormLabel>{props.label}</FormLabel>
          <FormControl>
            <Input
              placeholder={t('https://example.com/background.jpg')}
              autoComplete='off'
              {...field}
            />
          </FormControl>
          <div className='flex flex-wrap items-center gap-2'>
            <input
              ref={fileInputRef}
              type='file'
              accept='image/png,image/jpeg,image/webp'
              className='hidden'
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) props.onSelectFile(file)
              }}
            />
            <Button
              type='button'
              variant='outline'
              size='sm'
              disabled={props.uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {props.uploading ? t('Uploading...') : t('Upload image')}
            </Button>
            <Button
              type='button'
              variant='ghost'
              size='sm'
              disabled={props.uploading || !props.savedValue}
              onClick={props.onRemove}
            >
              {t('Remove image')}
            </Button>
          </div>
          <FormDescription>{props.description}</FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
