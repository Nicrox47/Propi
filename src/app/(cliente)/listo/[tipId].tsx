import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, Button, Icon, Stars, T } from '../../../components/ui';
import { firstName, money } from '../../../lib/format';
import { supabase, type Tip, type WaiterPublic } from '../../../lib/supabase';
import { colors, font } from '../../../lib/theme';

const METHOD: Record<string, string> = {
  CARD: 'Tarjeta',
  NEQUI: 'Nequi',
  PSE: 'PSE',
  BANCOLOMBIA_TRANSFER: 'Bancolombia',
  BANCOLOMBIA_QR: 'Bancolombia QR',
  DAVIPLATA: 'Daviplata',
};

/** Espera la confirmación de Wompi (llega por el webhook) en tiempo real */
export default function Listo() {
  const { tipId } = useLocalSearchParams<{ tipId: string }>();
  const [tip, setTip] = useState<Tip | null>(null);
  const [w, setW] = useState<Pick<WaiterPublic, 'id' | 'full_name' | 'avatar_url' | 'restaurant_name'> | null>(null);

  useEffect(() => {
    let alive = true;
    const fetchTip = async () => {
      const { data } = await supabase.from('tips').select('*').eq('id', tipId).maybeSingle();
      if (alive && data) setTip(data as Tip);
      return data as Tip | null;
    };
    fetchTip().then(async (t) => {
      if (!t) return;
      const { data } = await supabase.from('waiter_public').select('id, full_name, avatar_url, restaurant_name').eq('id', t.waiter_id).maybeSingle();
      if (alive) setW(data);
    });

    const channel = supabase
      .channel(`propina-${tipId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tips', filter: `id=eq.${tipId}` }, (p) => setTip(p.new as Tip))
      .subscribe();
    const poll = setInterval(fetchTip, 5000); // respaldo por si el tiempo real tarda
    return () => {
      alive = false;
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [tipId]);

  const status = tip?.status ?? 'pendiente';
  const name = firstName(w?.full_name ?? '');

  if (status === 'pendiente') {
    return (
      <SafeAreaView style={[s.screen, { justifyContent: 'center', alignItems: 'center', gap: 18, padding: 32 }]}>
        <ActivityIndicator size="large" color={colors.mint} />
        <Text style={s.title}>Confirmando tu pago…</Text>
        <Text style={s.sub}>Esto toma unos segundos. Si pagaste con PSE o Nequi, termina el pago en tu banco o app.</Text>
        <Button kind="light" title="Volver al mapa" onPress={() => router.replace('/mapa')} style={{ alignSelf: 'stretch', marginTop: 24 }} />
      </SafeAreaView>
    );
  }

  const ok = status === 'aprobada';
  return (
    <SafeAreaView style={s.screen}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 28 }}>
        <View style={[s.badge, { backgroundColor: ok ? colors.mint : '#F4C7C3' }]}>
          {ok ? <Icon name="check" size={56} color={colors.night} /> : <Text style={{ fontSize: 48, fontFamily: font.extrabold, color: colors.danger }}>!</Text>}
        </View>
        <Text style={s.title} accessibilityRole="header">
          {ok ? '¡Propina enviada!' : 'El pago no se completó'}
        </Text>
        <Text style={s.sub}>
          {ok
            ? `${name} recibió ${money(tip!.amount_cents)}. Le avisamos con una notificación.`
            : 'No se hizo ningún cobro. Puedes intentarlo de nuevo con otro método de pago.'}
        </Text>

        {ok && w && tip && (
          <View style={s.card}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar id={w.id} name={w.full_name} url={w.avatar_url} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#FFFFFF', fontFamily: font.bold, fontSize: 15 }}>{w.full_name}</Text>
                <Text style={{ color: colors.nightMuted, fontFamily: font.regular, fontSize: 13 }}>{w.restaurant_name ?? ''}</Text>
              </View>
              <Text style={{ color: colors.mint, fontFamily: font.extrabold, fontSize: 18 }}>{money(tip.amount_cents)}</Text>
            </View>
            <View style={{ height: 1, backgroundColor: '#24442F' }} />
            {tip.rating != null && (
              <View style={s.line}>
                <T style={{ color: colors.nightMuted, fontSize: 14 }}>Tu calificación</T>
                <Stars value={tip.rating} size={14} />
              </View>
            )}
            <View style={s.line}>
              <T style={{ color: colors.nightMuted, fontSize: 14 }}>Método</T>
              <T style={{ color: '#FFFFFF', fontFamily: font.bold, fontSize: 14 }}>{METHOD[tip.payment_method ?? ''] ?? tip.payment_method ?? '—'}</T>
            </View>
          </View>
        )}
      </View>
      <View style={{ padding: 20, gap: 10 }}>
        {!ok && tip && <Button kind="mint" title="Intentar de nuevo" onPress={() => router.replace(`/propina/${tip.waiter_id}`)} />}
        <Button kind="light" title="Volver al mapa" onPress={() => router.replace('/mapa')} />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  badge: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: font.extrabold, fontSize: 32, letterSpacing: -0.8, color: '#FFFFFF', textAlign: 'center' },
  sub: { fontFamily: font.regular, fontSize: 16, lineHeight: 24, color: '#C9DED3', textAlign: 'center', maxWidth: 300 },
  card: { alignSelf: 'stretch', backgroundColor: colors.nightCard, borderRadius: 20, padding: 18, gap: 12, marginTop: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
