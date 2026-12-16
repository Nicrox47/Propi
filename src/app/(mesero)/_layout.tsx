import { Stack } from 'expo-router';

export default function MeseroLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="inicio" />
      <Stack.Screen name="configurar" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
