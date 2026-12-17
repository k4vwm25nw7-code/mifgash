import { router } from 'expo-router';

import { Button } from './Button';

export const FIND_PRO_LABEL = 'חיפוש בעלי מקצוע';

function goToSearch() {
  router.push('/');
}

// Every empty-state search CTA. Colour, size, radius and padding come from
// Button's secondary variant, the light-purple style.
export function FindProButton({ onPress = goToSearch }: { onPress?: () => void }) {
  return <Button title={FIND_PRO_LABEL} variant="secondary" onPress={onPress} />;
}
