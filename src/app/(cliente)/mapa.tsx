import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, Icon, T } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { distance, firstName } from '../../lib/format';
import { supabase, type NearbyWaiter } from '../../lib/supabase';
import { colors, font } from '../../lib/theme';

// Si no hay permiso de ubicación, arrancamos en Bogotá
const FALLBACK: Region = { latitude: 4.6667, longitude: -74.0548, latitudeDelta: 0.02, longitudeDelta: 0.02 };

export default function Mapa() {
  const { setRole, signOut } = useAuth();
  const mapRef = useRef<MapView>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [waiters, setWaiters] = useState<NearbyWaiter[]>([]);
  const [loading, setLoading] = useState(true);

  // 1. Ubicación del cliente
  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setMe({ lat: FALLBACK.latitude, lng: FALLBACK.longitude });
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    })().catch(() => setMe({ lat: FALLBACK.latitude, lng: FALLBACK.longitude }));
  }, []);

  // 2. Meseros en turno cerca
  const load = useCallback(async () => {
    if (!me) return;
    const { data, error } = await supabase.rpc('nearby_waiters', { p_lat: me.lat, p_lng: me.lng, p_radius_m: 2000 });
    if (!error && data) setWaiters(data as NearbyWaiter[]);
    setLoading(false);
  }, [me]);

  useEffect(() => {
    load();
    const every = setInterval(load, 60_000); // por si se perdió algún evento
    return () => clearInterval(every);
  }, [load]);

  // 3. Tiempo real: cuando un mesero se mueve, su pin se mueve; si entra o sale de turno, recargamos
  useEffect(() => {
    const channel = supabase
      .channel('mapa-meseros')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'waiter_live' }, (payload) => {
        if (payload.eventType === 'UPDATE') {
          const row = payload.new as { waiter_id: string; lat: number; lng: number };
          setWaiters((list) => list.map((w) => (w.id === row.waiter_id ? { ...w, lat: row.lat, lng: row.lng } : w)));
        } else {
          load();
        }
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  const openMenu = () => {
    const options = ['Cambiar a modo mesero', 'Cerrar sesión', 'Cancelar'];
    const act = (i: number) => {
      if (i === 0) setRole('mesero').catch(() => {});
      if (i === 1) signOut();
    };
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: 2, destructiveButtonIndex: 1 }, act);
    } else {
      Alert.alert('Tu cuenta', undefined, [
        { text: options[0], onPress: () => act(0) },
        { text: options[1], style: 'destructive', onPress: () => act(1) },
        { text: options[2], style: 'cancel' },
      ]);
    }
  };

  const recenter = () => {
    if (me) mapRef.current?.animateToRegion({ latitude: me.lat, longitude: me.lng, latitudeDelta: 0.008, longitudeDelta: 0.008 }, 400);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#26352B' }}>
      {me && (
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          mapType="hybrid" // satelital con nombres de calles
          initialRegion={{ latitude: me.lat, longitude: me.lng, latitudeDelta: 0.008, longitudeDelta: 0.008 }}
          showsUserLocation
          showsMyLocationButton={false}
          showsCompass={false}
          toolbarEnabled={false}
          mapPadding={{ top: 0, right: 0, bottom: 300, left: 0 }}
        >
          {waiters.map((w) => (
            <Marker
              key={w.id}
              coordinate={{ latitude: w.lat, longitude: w.lng }}
              onPress={() => router.push(`/m/${w.id}`)}
              tracksViewChanges={false}
              accessibilityLabel={`Ver perfil de ${w.full_name}`}
            >
              <View style={{ alignItems: 'center', gap: 4 }}>
                <View style={s.pinShadow}>
                  <Avatar id={w.id} name={w.full_name} url={w.avatar_url} size={46} border={3} />
                </View>
                <View style={s.pinLabel}>
                  <Text style={s.pinText}>
                    {firstName(w.full_name)} · {Number(w.avg_rating).toFixed(1)}
                  </Text>
                </View>
              </View>
            </Marker>
          ))}
        </MapView>
      )}

      {/* Barra superior */}
      <SafeAreaView edges={['top']} style={s.top} pointerEvents="box-none">
        <View style={s.search}>
          <Icon name="search" size={20} />
          <T style={{ fontFamily: font.semibold, color: colors.muted }}>Meseros en turno cerca de ti</T>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Tu cuenta" onPress={openMenu} style={s.me}>
          <Text style={{ color: '#FFFFFF', fontFamily: font.bold, fontSize: 15 }}>TÚ</Text>
        </Pressable>
      </SafeAreaView>

      {/* Acciones flotantes */}
      <View style={s.floating} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel="Centrar en mi ubicación" onPress={recenter} style={s.round}>
          <Icon name="locate" size={22} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push('/escanear')} style={({ pressed }) => [s.qr, pressed && { transform: [{ scale: 0.97 }] }]}>
          <Icon name="qr" size={18} color={colors.mint} />
          <Text style={{ color: '#FFFFFF', fontFamily: font.semibold, fontSize: 14 }}>Escanear QR de la mesa</Text>
        </Pressable>
      </View>

      {/* Lista inferior */}
      <SafeAreaView edges={['bottom']} style={s.sheet}>
        <View style={s.handle} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T v="h2" accessibilityRole="header">
            Meseros cerca de ti
          </T>
          <T style={{ fontFamily: font.semibold, fontSize: 13, color: colors.green }}>● {waiters.length} en turno</T>
        </View>
        <FlatList
          data={waiters}
          keyExtractor={(w) => w.id}
          contentContainerStyle={{ gap: 10, paddingVertical: 4 }}
          ListEmptyComponent={
            <View style={s.empty}>
              <T style={{ fontFamily: font.bold }}>{loading ? 'Buscando meseros…' : 'No hay meseros en turno cerca'}</T>
              {!loading && <T v="small">Pídele a tu mesero su código QR y escanéalo para darle la propina.</T>}
            </View>
          }
          renderItem={({ item: w }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(`/m/${w.id}`)}
              style={({ pressed }) => [s.row, pressed && { transform: [{ scale: 0.98 }] }]}
            >
              <Avatar id={w.id} name={w.full_name} url={w.avatar_url} size={44} />
              <View style={{ flex: 1, gap: 2 }}>
                <T style={{ fontFamily: font.bold }}>{w.full_name}</T>
                <T v="small">
                  {w.restaurant_name ?? 'Restaurante'} · a {distance(w.distance_m)}
                </T>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Icon name="star" size={14} color={colors.star} filled />
                <T style={{ fontFamily: font.bold, fontSize: 14 }}>{Number(w.avg_rating).toFixed(1)}</T>
              </View>
            </Pressable>
          )}
        />
      </SafeAreaView>
    </View>
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 };

const s = StyleSheet.create({
  top: { position: 'absolute', left: 16, right: 16, top: 0, flexDirection: 'row', gap: 10, paddingTop: 8 },
  search: { flex: 1, height: 52, borderRadius: 26, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, ...shadow },
  me: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', ...shadow },
  floating: { position: 'absolute', right: 16, left: 16, bottom: 330, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  round: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', ...shadow },
  qr: { height: 48, borderRadius: 24, backgroundColor: colors.ink, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, ...shadow },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 320,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 12,
    ...shadow,
  },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, alignSelf: 'center' },
  row: { backgroundColor: colors.soft, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  empty: { backgroundColor: colors.soft, borderRadius: 16, padding: 18, gap: 6 },
  pinShadow: { borderRadius: 26, ...shadow },
  pinLabel: { backgroundColor: '#FFFFFF', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  pinText: { fontFamily: font.bold, fontSize: 12, color: colors.ink },
});
