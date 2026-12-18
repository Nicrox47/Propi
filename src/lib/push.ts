import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

// Con la app abierta también mostramos la notificación (una propina siempre es buena noticia)
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let currentToken: string | null = null;

/** Pide permiso y registra este celular para recibir notificaciones. Nunca lanza error. */
export async function registerForPush(): Promise<void> {
  try {
    if (!Device.isDevice) return; // los emuladores no reciben push

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('propinas', {
        name: 'Propinas y retiros',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#3DDC97',
      });
    }

    const current = await Notifications.getPermissionsAsync();
    let granted = current.granted;
    if (!granted && current.canAskAgain) granted = (await Notifications.requestPermissionsAsync()).granted;
    if (!granted) return;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      console.warn('Falta EAS_PROJECT_ID: las notificaciones push no se activaron (ver README).');
      return;
    }
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    currentToken = token;
    await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS === 'ios' ? 'ios' : 'android' });
  } catch (e) {
    console.warn('No se pudieron activar las notificaciones', e);
  }
}

/** Al cerrar sesión, este celular deja de recibir las notificaciones de esa cuenta */
export async function unregisterPush(): Promise<void> {
  if (!currentToken) return;
  await supabase.rpc('unregister_push_token', { p_token: currentToken });
  currentToken = null;
}

/** Aviso local (sin servidor), p. ej. cuando el turno termina solo */
export async function localNotice(title: string, body: string): Promise<void> {
  await Notifications.scheduleNotificationAsync({ content: { title, body, sound: true }, trigger: null }).catch(() => {});
}
