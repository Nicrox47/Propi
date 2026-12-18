import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { localNotice } from './push';
import { supabase } from './supabase';

/**
 * Tarea de ubicación en segundo plano del turno del mesero.
 * Se define al arrancar la app (import en el layout raíz), como exige expo-task-manager.
 * Sigue funcionando con el celular bloqueado. En Android aparece una notificación fija
 * "Propi · En turno" mientras está activa, y en iOS el indicador azul de ubicación.
 */
export const SHIFT_TASK = 'propi-turno-ubicacion';

type LocationTaskData = { locations?: Location.LocationObject[] };

export type ShiftResult = 'ok' | 'fuera_del_restaurante' | 'sin_restaurante' | 'error';

/** Envía la ubicación al servidor, que decide si el mesero sigue visible */
export async function publishLocation(lat: number, lng: number): Promise<ShiftResult> {
  // getSession renueva el token si venció mientras el celular estaba bloqueado
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return 'error';
  const { data, error } = await supabase.rpc('update_my_location', { p_lat: lat, p_lng: lng });
  if (error) return 'error';
  return data as ShiftResult;
}

export async function stopBackgroundShift(): Promise<void> {
  if (await Location.hasStartedLocationUpdatesAsync(SHIFT_TASK).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(SHIFT_TASK).catch(() => {});
  }
}

TaskManager.defineTask<LocationTaskData>(SHIFT_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  const last = data.locations[data.locations.length - 1];
  const result = await publishLocation(last.coords.latitude, last.coords.longitude);

  if (result === 'fuera_del_restaurante' || result === 'sin_restaurante') {
    await stopBackgroundShift();
    await localNotice(
      'Saliste de turno',
      result === 'fuera_del_restaurante'
        ? 'Saliste del restaurante, así que ya no apareces en el mapa. Tu QR sigue funcionando.'
        : 'Elige tu restaurante en tu perfil para aparecer en el mapa.',
    );
  }
});
