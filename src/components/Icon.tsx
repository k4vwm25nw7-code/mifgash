import createIconSet from '@expo/vector-icons/createIconSet';
import type { ComponentProps } from 'react';

import font from '@/assets/fonts/MifgashIcons.ttf';

// @generated glyph-map-start
const glyphMap = {
  'add': 61699,
  'add-circle-outline': 61701,
  'arrow-undo': 61759,
  'barbell-outline': 61811,
  'calendar': 61903,
  'calendar-outline': 61910,
  'call-outline': 61913,
  'checkmark': 61981,
  'chevron-back': 61993,
  'chevron-down': 62002,
  'chevron-up': 62017,
  'close': 62026,
  'close-circle': 62027,
  'ellipsis-horizontal': 62158,
  'grid': 62293,
  'grid-outline': 62294,
  'heart': 62314,
  'heart-outline': 62327,
  'home-outline': 62339,
  'link-outline': 62393,
  'location': 62404,
  'location-outline': 62405,
  'logo-whatsapp': 62501,
  'mail-outline': 62516,
  'map-outline': 62531,
  'musical-notes-outline': 62570,
  'notifications-outline': 62591,
  'people-outline': 62627,
  'person': 62629,
  'person-circle': 62633,
  'person-circle-outline': 62634,
  'refresh': 62740,
  'remove': 62752,
  'school-outline': 62813,
  'search': 62815,
  'search-outline': 62819,
  'time': 62941,
  'time-outline': 62942,
  'videocam-outline': 62993,
} as const;
// @generated glyph-map-end

export type IconName = keyof typeof glyphMap;

const MifgashIcon = createIconSet(glyphMap, 'MifgashIcons', font);

export type IconProps = ComponentProps<typeof MifgashIcon>;

// Glyphs are decorative by default: the control around them carries the label.
export function Icon(props: IconProps) {
  return <MifgashIcon aria-hidden accessible={false} importantForAccessibility="no" {...props} />;
}

// The back control's chevron: the same glyph as the row chevrons, mirrored to
// point at the RTL start edge (the font has no forward chevron).
export function BackChevron({ color }: { color: string }) {
  return <Icon name="chevron-back" size={22} color={color} style={{ transform: [{ scaleX: -1 }] }} />;
}
