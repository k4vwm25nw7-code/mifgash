import { router } from 'expo-router';

import { internalPath } from '@/lib/nav';

import { EmptyState } from './States';

// next: an internal path to return to after signing in. Anything else is dropped.
export function SignInPrompt({ message, next }: { message: string; next?: string }) {
  const target = internalPath(next);
  return (
    <EmptyState
      title={message}
      hint="נשלח אליך קוד התחברות ב-SMS, בלי סיסמה."
      action={{
        title: 'להתחברות',
        onPress: () => router.push(target ? { pathname: '/login', params: { next: target } } : '/login'),
        primary: true,
      }}
    />
  );
}
