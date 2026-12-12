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
import { SettingsPage } from '../components/settings-page'
import type { SiteSettings } from '../types'
import {
  SITE_DEFAULT_SECTION,
  getSiteSectionContent,
  getSiteSectionMeta,
} from './section-registry.tsx'

const defaultSiteSettings: SiteSettings = {
  Notice: '',
  SystemName: 'New API',
  Logo: '',
  Footer: '',
  About: '',
  HomePageContent: '',
  ServerAddress: '',
  TaskPublicAddress: '',
  'general_setting.docs_link': '',
  'legal.user_agreement': '',
  'legal.privacy_policy': '',
  HeaderNavModules: '',
  SidebarModulesAdmin: '',
  'theme.background_image': '',
  'theme.background_image_portrait': '',
  'theme.background_position': 'center',
  'theme.glass_cards': true,
  'theme.card_opacity': 68,
  'storage.mode': 'auto',
  'storage.local_dir': '',
  's3.enabled': false,
  's3.endpoint': '',
  's3.public_base_url': '',
  's3.region': 'us-east-1',
  's3.bucket': '',
  's3.path_prefix': 'avatars',
  's3.force_path_style': true,
  's3.accessKey': '',
  's3.secretKey': '',
  'image_playground.enabled': true,
  'image_playground.models': '',
  'image_playground.max_reference_images': 4,
  'image_playground.max_images_per_task': 4,
  'image_playground.retention_days': 7,
}

export function SiteSettings() {
  return (
    <SettingsPage
      routePath='/_authenticated/system-settings/site/$section'
      defaultSettings={defaultSiteSettings}
      defaultSection={SITE_DEFAULT_SECTION}
      getSectionContent={getSiteSectionContent}
      getSectionMeta={getSiteSectionMeta}
    />
  )
}
