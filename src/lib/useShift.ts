import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { supabase } from './supabase';

/**
 * Turno del mesero.
 * - Mientras está "en turno" y con la app abierta, publica su ubicación.
 * - El servidor solo la acepta si está dentro del radio de su restaurante;
 *   si sale, deja de ser visible automáticamente.
 * - Al salir de turno (o cerrar la app por >10 min) la ubicación se borra.
 */
export function useShift() {
  const [onShift, setOnShift] = useState(false);
  const [busy, setBusy] = useState(false);
  const watcher = useRef<Location.LocationSubscription | null>(null);
  const last = useRef<{ lat: number; lng: number } | null>(null);

  const stopWatching = () => {
    watcher.current?.remove();
    watcher.current = null;
  };

  const publish = useCallback(async (lat: number, lng: number) => {
    last.current = { lat, lng };
    const { data, error } = await supabase.rpc('update_my_location', { p_lat: lat, p_lng: lng });
    if (error) return;
    if (data === 'fuera_del_restaurante') {
      stopWatching();
      setOnShift(false);
      Alert.alert('Saliste de turno', 'Estás fuera de tu restaurante, así que ya no apareces en el mapa.');
    } else if (data === 'sin_restaurante') {
      stopWatching();
      setOnShift(false);
      Alert.alert('Falta tu restaurante', 'Elige el restaurante donde trabajas en tu perfil.');
    }
  }, []);

  const start = useCallback(async () => {
    setBusy(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Ubicación desactivada', 'Para aparecer en el mapa necesitamos tu ubicación mientras estás en turno.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { data } = await supabase.rpc('update_my_location', { p_lat: pos.coords.latitude, p_lng: pos.coords.longitude });
      if (data === 'fuera_del_restaurante') {
        Alert.alert('Estás lejos de tu restaurante', 'Solo puedes entrar en turno cuando estás en el restaurante. Tu QR sigue funcionando en cualquier lugar.');
        return;
      }
      if (data === 'sin_restaurante') {
        Alert.alert('Falta tu restaurante', 'Elige el restaurante donde trabajas en tu perfil.');
        return;
      }
      setOnShift(true);
      watcher.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, distanceInterval: 8, timeInterval: 15_000 },
        (p) => publish(p.coords.latitude, p.coords.longitude),
      );
    } finally {
      setBusy(false);
    }
  }, [publish]);

  const stop = useCallback(async () => {
    setBusy(true);
    stopWatching();
    await supabase.rpc('end_my_shift');
    setOnShift(false);
    setBusy(false);
  }, []);

  // Latido: aunque no se mueva, mantiene "fresca" la ubicación para seguir visible
  useEffect(() => {
    if (!onShift) return;
    const beat = setInterval(() => {
      if (last.current && AppState.currentState === 'active') publish(last.current.lat, last.current.lng);
    }, 60_000);
    return () => clearInterval(beat);
  }, [onShift, publish]);

  // ¿Ya estaba en turno (p. ej. reabrió la app)? → retoma
  useEffect(() => {
    (async () => {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) return;
      const { data } = await supabase.from('waiter_live').select('waiter_id').eq('waiter_id', user.user.id).maybeSingle();
      if (data) start();
    })();
    return stopWatching;
  }, [start]);

  return { onShift, busy, toggle: () => (onShift ? stop() : start()) };
}
