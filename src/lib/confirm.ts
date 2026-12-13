import { Alert, Platform } from 'react-native';

// Final destructive confirm: native alert dialog, web window.confirm.
export function finalConfirm(title: string, message: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'ביטול', style: 'cancel', onPress: () => resolve(false) },
      { text: 'מחק', style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}