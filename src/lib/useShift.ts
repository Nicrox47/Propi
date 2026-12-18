import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking } from 'react-native';
import { publishLocation, SHIFT_TASK, stopBackgroundShift, type ShiftResult } from './shiftTask';
import { supabase } from './supabase';
import { colors } from './theme';

/**
 * Turno del mesero.
 * - Con permiso "Siempre", la ubicación se sigue enviando con el celular bloqueado.
 * - Sin ese permiso, solo mientras la app está abierta (el QR funciona siempre).
 * - El servidor solo acepta la ubicación dentro del radio del restaurante; si sale, termina el turno.
 * - Al salir de turno, la ubicación se borra del servidor.
 */
export function useShift() {
  const [onShift, setOnShift] = useState(false);
  const [background, setBackground] = useState(false);
  const [busy, setBusy] = useState(false);
  const watcher = useRef<Location.LocationSubscription | null>(null);
  const last = useRef<{ lat: number; lng: number } | null>(null);

  const stopForeground = () => {
    watcher.current?.remove();
    watcher.current = null;
  };

  const explain = (r: ShiftResult) => {
    if (r === 'fuera_del_restaurante') {
      Alert.alert('Estás lejos de tu restaurante', 'Solo puedes estar en turno dentro del restaurante. Tu QR sigue funcionando en cualquier lugar.');
    } else if (r === 'sin_restaurante') {
      Alert.alert('Falta tu restaurante', 'Elige el restaurante donde trabajas en tu perfil.');
    } else if (r === 'error') {
      Alert.alert('Sin conexión', 'No pudimos actualizar tu ubicación. Revisa tu internet.');
    }
  };

  const handleForeground = useCallback(async (lat: number, lng: number) => {
    last.current = { lat, lng };
    const r = await publishLocation(lat, lng);
    if (r === 'fuera_del_restaurante' || r === 'sin_restaurante') {
      stopForeground();
      setOnShift(false);
      explain(r);
    }
  }, []);

  const startBackground = async () => {
    await Location.startLocationUpdatesAsync(SHIFT_TASK, {
      accuracy: Location.Accuracy.High,
      distanceInterval: 0,
      timeInterval: 30_000,
      pausesUpdatesAutomatically: false,
      activityType: Location.ActivityType.Other,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'Propi · En turno',
        notificationBody: 'Apareces en el mapa mientras estés en el restaurante.',
        notificationColor: colors.green,
      },
    });
    setBackground(true);
  };

  const start = useCallback(async () => {
    setBusy(true);
    try {
      const fg = await Location.requestForegroundPermissionsAsync();
      if (fg.status !== 'granted') {
        Alert.alert('Ubicación desactivada', 'Para aparecer en el mapa necesitamos tu ubicación mientras estás en turno.', [
          { text: 'Abrir ajustes', onPress: () => Linking.openSettings() },
          { text: 'Cancelar', style: 'cancel' },
        ]);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const r = await publishLocation(pos.coords.latitude, pos.coords.longitude);
      if (r !== 'ok') return explain(r);

      setOnShift(true);
      last.current = { lat: pos.coords.latitude, lng: pos.coords.longitude };

      // Intentamos el modo con celular bloqueado; si no hay permiso, seguimos con la app abierta
      const bg = await Location.requestBackgroundPermissionsAsync().catch(() => null);
      if (bg?.status === 'granted') {
        await startBackground();
      } else {
        setBackground(false);
        watcher.current = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, distanceInterval: 8, timeInterval: 15_000 },
          (p) => handleForeground(p.coords.latitude, p.coords.longitude),
        );
        Alert.alert(
          'Turno solo con la app abierta',
          'Para seguir en el mapa con el celular bloqueado, permite la ubicación "Siempre" para Propi. Solo la usamos mientras estás en turno.',
          [
            { text: 'Ahora no', style: 'cancel' },
            { text: 'Abrir ajustes', onPress: () => Linking.openSettings() },
          ],
        );
      }
    } finally {
      setBusy(false);
    }
  }, [handleForeground]);

  const stop = useCallback(async () => {
    setBusy(true);
    stopForeground();
    await stopBackgroundShift();
    await supabase.rpc('end_my_shift');
    setOnShift(false);
    setBackground(false);
    setBusy(false);
  }, []);

  // Latido en modo "app abierta": mantiene fresca la ubicación aunque no se mueva
  useEffect(() => {
    if (!onShift || background) return;
    const beat = setInterval(() => {
      if (last.current && AppState.currentState === 'active') handleForeground(last.current.lat, last.current.lng);
    }, 60_000);
    return () => clearInterval(beat);
  }, [onShift, background, handleForeground]);

  // Al abrir la app: ¿el turno seguía activo en segundo plano o en el servidor?
  useEffect(() => {
    (async () => {
      if (await Location.hasStartedLocationUpdatesAsync(SHIFT_TASK).catch(() => false)) {
        setOnShift(true);
        setBackground(true);
        return;
      }
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) return;
      const { data } = await supabase.from('waiter_live').select('waiter_id').eq('waiter_id', user.user.id).maybeSingle();
      if (data) start();
    })();
    return stopForeground;
  }, [start]);

  // Si el turno terminó solo en segundo plano (salió del restaurante), lo reflejamos al volver
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active' || !background) return;
      const running = await Location.hasStartedLocationUpdatesAsync(SHIFT_TASK).catch(() => false);
      if (!running) {
        setOnShift(false);
        setBackground(false);
      }
    });
    return () => sub.remove();
  }, [background]);

  return { onShift, background, busy, toggle: () => (onShift ? stop() : start()) };
}
