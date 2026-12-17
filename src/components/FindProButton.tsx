import { router } from 'expo-router';

import { ACTION } from '@/lib/copy';

import { Button } from './Button';

export const FIND_PRO_LABEL = ACTION.findPros;

function goToSearch() {
  router.push('/');
}

// Every empty-state search CTA. Colour, size, radius and padding come from
// Button's secondary variant, the light-purple style.
export function FindProButton({ onPress = goToSearch }: { onPress?: () => void }) {
  return <Button title={FIND_PRO_LABEL} variant="secondary" onPress={onPress} />;
}
