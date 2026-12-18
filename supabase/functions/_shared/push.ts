// Envío de notificaciones push a través del servicio de Expo
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

type Push = { title: string; body: string; data?: Record<string, unknown> };

/** Notifica a todos los celulares de un usuario. Nunca lanza error: una notificación fallida no debe romper un pago. */
export async function notifyUser(admin: SupabaseClient, userId: string, push: Push): Promise<void> {
  try {
    const { data: tokens } = await admin.from('push_tokens').select('token').eq('user_id', userId);
    if (!tokens || tokens.length === 0) return;

    const messages = tokens.map((t: { token: string }) => ({
      to: t.token,
      title: push.title,
      body: push.body,
      data: push.data ?? {},
      sound: 'default',
      channelId: 'propinas',
      priority: 'high',
    }));

    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
    const accessToken = Deno.env.get('EXPO_ACCESS_TOKEN'); // opcional: solo si activas "push security" en Expo
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    const res = await fetch(EXPO_PUSH_URL, { method: 'POST', headers, body: JSON.stringify(messages) });
    const out = await res.json().catch(() => null);

    // Si el celular desinstaló la app, Expo responde DeviceNotRegistered: borramos ese token
    const tickets: { status: string; details?: { error?: string } }[] = out?.data ?? [];
    const dead = tickets
      .map((t, i) => (t.status === 'error' && t.details?.error === 'DeviceNotRegistered' ? messages[i].to : null))
      .filter((t): t is string => !!t);
    if (dead.length) await admin.from('push_tokens').delete().in('token', dead);
  } catch (e) {
    console.error('Error enviando notificación', e);
  }
}

export function pesos(cents: number): string {
  return '$' + Math.round(cents / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
