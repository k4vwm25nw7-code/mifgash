import { router } from 'expo-router';

import { EmptyState } from './States';

// next: an internal path to return to after signing in.
export function SignInPrompt({ message, next }: { message: string; next?: string }) {
  return (
    <EmptyState
      title={message}
      hint="נשלח אליך קוד התחברות ב-SMS, בלי סיסמה."
      action={{
        title: 'להתחברות',
        onPress: () => router.push(next ? { pathname: '/login', params: { next } } : '/login'),
        primary: true,
      }}
    />
  );
}
