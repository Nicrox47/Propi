import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Field, T } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { distance } from '../../lib/format';
import { supabase, type Restaurant } from '../../lib/supabase';
import { colors, font } from '../../lib/theme';

const PAYOUTS = [
  { id: 'nequi', label: 'Nequi' },
  { id: 'daviplata', label: 'Daviplata' },
  { id: 'bancolombia', label: 'Bancolombia' },
  { id: 'otro_banco', label: 'Otro banco' },
] as const;

function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Perfil del mesero: nombre, restaurante y a dónde le llega la plata */
export default function Configurar() {
  const { session, profile, refreshProfile } = useAuth();
  const uid = session!.user.id;
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [payoutMethod, setPayoutMethod] = useState<string>('nequi');
  const [payoutAccount, setPayoutAccount] = useState('');
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [restaurants, setRestaurants] = useState<(Restaurant & { d?: number })[]>([]);
  const [newRest, setNewRest] = useState('');
  const [exists, setExists] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: w } = await supabase.from('waiters').select('*').eq('id', uid).maybeSingle();
      if (w) {
        setExists(true);
        setHandle(w.handle);
        setBio(w.bio ?? '');
        setRestaurantId(w.restaurant_id);
        setPayoutMethod(w.payout_method ?? 'nequi');
        setPayoutAccount(w.payout_account ?? '');
      } else {
        const base = (profile?.full_name || session?.user.email?.split('@')[0] || 'mesero')
          .normalize('NFD')
          .replace(/[̀-ͯ]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '.')
          .replace(/^\.|\.$/g, '')
          .slice(0, 20);
        setHandle(base.length >= 3 ? base : `mesero.${uid.slice(0, 4)}`);
      }
      const { status } = await Location.requestForegroundPermissionsAsync();
      let pos: { lat: number; lng: number } | null = null;
      if (status === 'granted') {
        const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        setHere(pos);
      }
      const { data: rs } = await supabase.from('restaurants').select('*').limit(500);
      const list = ((rs as Restaurant[] | null) ?? []).map((r) => ({ ...r, d: pos ? haversine(pos, r) : undefined }));
      list.sort((a, b) => (a.d ?? 0) - (b.d ?? 0));
      setRestaurants(list.slice(0, 8));
    })();
  }, [uid, profile?.full_name, session?.user.email]);

  const addRestaurantHere = async () => {
    if (!here) return Alert.alert('Activa tu ubicación', 'Para registrar el restaurante debes estar en él con la ubicación activada.');
    if (newRest.trim().length < 2) return;
    const { data, error } = await supabase.from('restaurants').insert({ name: newRest.trim(), lat: here.lat, lng: here.lng }).select('*').single();
    if (error) return Alert.alert('No se pudo registrar', error.message);
    setRestaurants((l) => [{ ...(data as Restaurant), d: 0 }, ...l]);
    setRestaurantId((data as Restaurant).id);
    setNewRest('');
  };

  const save = async () => {
    if (fullName.trim().length < 3) return Alert.alert('Tu nombre', 'Escribe tu nombre como quieres que lo vean los clientes.');
    if (!/^[a-z0-9_.]{3,30}$/.test(handle)) return Alert.alert('Usuario inválido', 'Usa de 3 a 30 letras minúsculas, números, punto o guion bajo.');
    setBusy(true);
    try {
      const { error: pErr } = await supabase.from('profiles').update({ full_name: fullName.trim() }).eq('id', uid);
      if (pErr) throw pErr;
      const row = {
        id: uid,
        handle,
        bio: bio.trim(),
        restaurant_id: restaurantId,
        payout_method: payoutAccount ? payoutMethod : null,
        payout_account: payoutAccount.trim() || null,
      };
      const { error } = exists ? await supabase.from('waiters').update(row).eq('id', uid) : await supabase.from('waiters').insert(row);
      if (error) throw error.code === '23505' ? new Error('Ese usuario ya existe, prueba otro.') : error;
      await refreshProfile();
      router.replace('/inicio');
    } catch (e) {
      Alert.alert('No se pudo guardar', e instanceof Error ? e.message : '');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 22, gap: 18 }} keyboardShouldPersistTaps="handled">
          <T v="title">{exists ? 'Tu perfil' : 'Crea tu perfil de mesero'}</T>
          <Field label="Nombre completo" value={fullName} onChangeText={setFullName} placeholder="Como te verán los clientes" autoComplete="name" />
          <Field label="Usuario (propi.app/…)" value={handle} onChangeText={(t) => setHandle(t.toLowerCase())} autoCapitalize="none" />
          <Field label="Sobre ti (opcional)" value={bio} onChangeText={setBio} placeholder="Ej.: 5 años atendiendo, experto en vinos" maxLength={160} />

          <T v="h3">¿Dónde trabajas?</T>
          <T v="small">Solo podrás aparecer en el mapa cuando estés dentro de este restaurante.</T>
          {restaurants.map((r) => {
            const on = r.id === restaurantId;
            return (
              <Pressable
                key={r.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => setRestaurantId(r.id)}
                style={[s.option, { borderColor: on ? colors.green : '#E2E2DE' }]}
              >
                <View style={{ flex: 1 }}>
                  <T style={{ fontFamily: font.bold }}>{r.name}</T>
                  <T v="small">{[r.address, r.d != null ? `a ${distance(r.d)}` : ''].filter(Boolean).join(' · ')}</T>
                </View>
                <View style={[s.radio, { borderColor: on ? colors.green : '#C4C4C0' }]}>{on && <View style={s.dot} />}</View>
              </Pressable>
            );
          })}
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <Field label="¿No aparece? Regístralo (debes estar ahí)" value={newRest} onChangeText={setNewRest} placeholder="Nombre del restaurante" />
            </View>
            <Button kind="outline" title="Agregar" onPress={addRestaurantHere} style={{ height: 52 }} />
          </View>

          <T v="h3">¿A dónde te enviamos tu plata?</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PAYOUTS.map((p) => {
              const on = p.id === payoutMethod;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => setPayoutMethod(p.id)}
                  style={[s.pill, { backgroundColor: on ? colors.ink : '#FFFFFF', borderColor: on ? colors.ink : colors.border }]}
                >
                  <T style={{ fontFamily: font.bold, fontSize: 14, color: on ? '#FFFFFF' : colors.ink }}>{p.label}</T>
                </Pressable>
              );
            })}
          </View>
          <Field
            label={payoutMethod === 'nequi' || payoutMethod === 'daviplata' ? 'Número de celular' : 'Número de cuenta'}
            value={payoutAccount}
            onChangeText={(t) => setPayoutAccount(t.replace(/[^\d-]/g, ''))}
            keyboardType="number-pad"
            placeholder="Solo tú y Propi lo ven"
          />
        </ScrollView>
        <View style={{ padding: 20 }}>
          <Button title="Guardar" onPress={save} loading={busy} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  option: { borderWidth: 2, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.green },
  pill: { borderWidth: 2, borderRadius: 14, paddingHorizontal: 16, height: 44, justifyContent: 'center' },
});
