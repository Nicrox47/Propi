import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AuthProvider, useAuth } from '../lib/auth';
import '../lib/shiftTask'; // registra la tarea de ubicación en segundo plano al arrancar

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootStack() {
  const { loading, session, profile } = useAuth();
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  const ready = fontsLoaded && !loading && (!session || profile !== null);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // Tocar una notificación abre la pantalla que indica (p. ej. el inicio del mesero)
  useEffect(() => {
    if (!ready) return;
    const open = (n: Notifications.Notification | undefined) => {
      const url = n?.request.content.data?.url;
      if (typeof url === 'string' && url.startsWith('/')) router.push(url as never);
    };
    const last = Notifications.getLastNotificationResponse();
    if (last) open(last.notification);
    const sub = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification));
    return () => sub.remove();
  }, [ready]);
  if (!ready) return null;

  const signedIn = !!session;
  const role = profile?.role ?? null;

  // Cada grupo solo existe si se cumple su condición: así nadie entra a una pantalla que no le toca.
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: '#FFFFFF' } }}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && role === null}>
          <Stack.Screen name="rol" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && role === 'cliente'}>
          <Stack.Screen name="(cliente)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && role === 'mesero'}>
          <Stack.Screen name="(mesero)" />
        </Stack.Protected>
        <Stack.Screen name="index" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootStack />
    </AuthProvider>
  );
}
