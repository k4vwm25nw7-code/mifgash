import { Redirect } from 'expo-router';

// Old family invite links (/join?token=...) land on the home screen.
export default function JoinScreen() {
  return <Redirect href="/" />;
}
