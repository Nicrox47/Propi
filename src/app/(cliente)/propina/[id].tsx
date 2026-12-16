import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, BackButton, Button, Field, Icon, Stars, T } from '../../../components/ui';
import { firstName, money } from '../../../lib/format';
import { supabase, type WaiterPublic } from '../../../lib/supabase';
import { colors, font } from '../../../lib/theme';

const QUICK = [5_000, 10_000, 20_000, 50_000]; // pesos

export default function Propina() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [w, setW] = useState<Pick<WaiterPublic, 'id' | 'full_name' | 'avatar_url'> | null>(null);
  const [amount, setAmount] = useState<number>(10_000);
  const [custom, setCustom] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase
      .from('waiter_public')
      .select('id, full_name, avatar_url')
      .eq('id', id)
      .maybeSingle()
      .then(({ data }) => setW(data));
  }, [id]);

  const pesos = custom ? Number(custom) || 0 : amount;
  const valid = pesos >= 2_000 && pesos <= 2_000_000;
  const name = firstName(w?.full_name ?? '');

  const pay = async () => {
    setBusy(true);
    try {
      // El servidor crea la propina y firma el pago: el teléfono nunca decide el valor final
      const { data, error } = await supabase.functions.invoke('crear-propina', {
        body: { waiter_id: id, amount_cents: pesos * 100, rating, comment: comment.trim() || null },
      });
      if (error) throw error;
      router.push({ pathname: '/pago', params: { url: data.checkout_url, tipId: data.tip_id, redirect: data.redirect_url } });
    } catch {
      Alert.alert('No pudimos iniciar el pago', 'Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={s.header}>
          <BackButton />
          {w && <Avatar id={w.id} name={w.full_name} url={w.avatar_url} size={36} />}
          <T style={{ fontFamily: font.bold }}>{w?.full_name ?? ''}</T>
        </View>

        <ScrollView contentContainerStyle={{ padding: 22, gap: 18 }} keyboardShouldPersistTaps="handled">
          <T v="h2" style={{ fontSize: 24, lineHeight: 30 }}>
            ¿Cuánto le quieres dar a {name}?
          </T>
          <Text style={s.amount} accessibilityLiveRegion="polite">
            {money(pesos * 100)}
          </Text>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            {QUICK.map((v) => {
              const on = !custom && amount === v;
              return (
                <Pressable
                  key={v}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    setAmount(v);
                    setCustom('');
                  }}
                  style={[s.chip, { backgroundColor: on ? colors.ink : '#FFFFFF', borderColor: on ? colors.ink : colors.border }]}
                >
                  <Text style={{ fontFamily: font.bold, fontSize: 14, color: on ? '#FFFFFF' : colors.ink }}>{money(v * 100)}</Text>
                </Pressable>
              );
            })}
          </View>

          <Field
            label="Otro valor"
            placeholder="Escribe el monto"
            keyboardType="number-pad"
            value={custom}
            onChangeText={(t) => setCustom(t.replace(/\D/g, '').slice(0, 7))}
          />
          {!!custom && !valid && <T v="small" style={{ color: colors.danger }}>El monto debe estar entre $2.000 y $2.000.000.</T>}

          <View style={{ gap: 4 }}>
            <T style={{ fontFamily: font.bold }}>¿Cómo fue la atención?</T>
            <Stars value={rating} size={34} onChange={setRating} />
          </View>

          <Field label={`Mensaje para ${name} (opcional)`} placeholder="¡Gracias por la atención!" value={comment} onChangeText={setComment} maxLength={280} />

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name="lock" size={16} color={colors.green} />
            <T v="small" style={{ flex: 1 }}>
              Pagas con Wompi (tarjeta, Nequi, PSE o Bancolombia). El dinero queda a nombre de {name}.
            </T>
          </View>
        </ScrollView>

        <View style={{ paddingHorizontal: 20, paddingVertical: 12 }}>
          <Button title={`Continuar · ${money(pesos * 100)}`} onPress={pay} disabled={!valid || !w} loading={busy} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  amount: { fontFamily: font.extrabold, fontSize: 52, letterSpacing: -2, textAlign: 'center', color: colors.ink, paddingVertical: 4 },
  chip: { flex: 1, height: 48, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
