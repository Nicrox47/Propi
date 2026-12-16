import { Stack } from 'expo-router';

export default function ClienteLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="mapa" />
      <Stack.Screen name="escanear" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
      <Stack.Screen name="pago" options={{ presentation: 'modal', gestureEnabled: false }} />
      <Stack.Screen name="listo/[tipId]" options={{ gestureEnabled: false, animation: 'fade' }} />
    </Stack>
  );
}
