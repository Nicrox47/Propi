import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, Button, IconButton, T } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { money, timeAgo, waiterQrValue } from '../../lib/format';
import { supabase, type Tip } from '../../lib/supabase';
import { colors, font } from '../../lib/theme';
import { useShift } from '../../lib/useShift';

type Balance = { available_cents: number; today_cents: number; today_count: number; week_cents: number };
type Withdrawal = { id: string; amount_cents: number; status: 'solicitado' | 'pagado' | 'rechazado'; created_at: string; processed_at: string | null; note: string | null };
type MyWaiter = { id: string; handle: string; restaurant_id: string | null; payout_method: string | null; payout_account: string | null };

export default function InicioMesero() {
  const { session, profile, setRole, signOut } = useAuth();
  const uid = session!.user.id;
  const [me, setMe] = useState<MyWaiter | null | undefined>(undefined);
  const [restaurant, setRestaurant] = useState('');
  const [balance, setBalance] = useState<Balance | null>(null);
  const [tips, setTips] = useState<Tip[]>([]);
  const [rating, setRating] = useState<{ avg: number; n: number } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const shift = useShift();

  const load = useCallback(async () => {
    const [{ data: w }, { data: b }, { data: t }, { data: pub }, { data: wd }] = await Promise.all([
      supabase.from('waiters').select('id, handle, restaurant_id, payout_method, payout_account, restaurants(name)').eq('id', uid).maybeSingle(),
      supabase.rpc('my_balance').maybeSingle(),
      supabase.from('tips').select('*').eq('waiter_id', uid).eq('status', 'aprobada').order('paid_at', { ascending: false }).limit(15),
      supabase.from('waiter_public').select('avg_rating, reviews_count').eq('id', uid).maybeSingle(),
      supabase.from('withdrawals').select('id, amount_cents, status, created_at, processed_at, note').eq('waiter_id', uid).order('created_at', { ascending: false }).limit(5),
    ]);
    setWithdrawals((wd as Withdrawal[] | null) ?? []);
    setMe((w as MyWaiter | null) ?? null);
    const rest = (w as { restaurants?: { name: string } | null } | null)?.restaurants;
    setRestaurant(rest?.name ?? '');
    setBalance(b as Balance | null);
    setTips((t as Tip[] | null) ?? []);
    if (pub) setRating({ avg: Number(pub.avg_rating), n: Number(pub.reviews_count) });
  }, [uid]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Nueva propina → aparece al instante
  useEffect(() => {
    const ch = supabase
      .channel('mis-propinas')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tips', filter: `waiter_id=eq.${uid}` }, (p) => {
        if ((p.new as Tip).status === 'aprobada') load();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'withdrawals', filter: `waiter_id=eq.${uid}` }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [uid, load]);

  if (me === null) return <Redirect href="/configurar" />;

  const name = profile?.full_name || 'Mesero';
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';

  const menu = () => {
    const options = ['Editar perfil y pagos', 'Cambiar a modo cliente', 'Cerrar sesión', 'Cancelar'];
    const act = (i: number) => {
      if (i === 0) router.push('/configurar');
      if (i === 1) {
        // Al pasar a modo cliente, el turno se apaga (nadie te ve en el mapa)
        (shift.onShift ? shift.toggle() : Promise.resolve()).then(() => setRole('cliente').catch(() => {}));
      }
      if (i === 2) signOut();
    };
    if (Platform.OS === 'ios') ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: 3, destructiveButtonIndex: 2 }, act);
    else
      Alert.alert('Tu cuenta', undefined, [
        { text: options[0], onPress: () => act(0) },
        { text: options[1], onPress: () => act(1) },
        { text: options[2], style: 'destructive', onPress: () => act(2) },
        { text: options[3], style: 'cancel' },
      ]);
  };

  const withdraw = () => {
    const amount = balance?.available_cents ?? 0;
    if (amount < 1_000_000) return Alert.alert('Aún no', `El retiro mínimo es $10.000. Tienes ${money(amount)} disponibles.`);
    if (!me?.payout_account) {
      return Alert.alert('Falta tu cuenta', 'Agrega tu Nequi, Daviplata o cuenta bancaria para recibir el dinero.', [
        { text: 'Agregar', onPress: () => router.push('/configurar') },
        { text: 'Cancelar', style: 'cancel' },
      ]);
    }
    Alert.alert('Retirar', `¿Enviar ${money(amount)} a tu cuenta ${me.payout_method} ${me.payout_account}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Retirar',
        onPress: async () => {
          const { error } = await supabase.rpc('request_withdrawal', { p_amount_cents: amount });
          if (error) Alert.alert('No se pudo', error.message);
          else {
            Alert.alert('¡Listo!', 'Tu retiro quedó en proceso. Te avisamos con una notificación cuando el dinero salga.');
            load();
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.soft }}>
      <ScrollView
        contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar id={uid} name={name} url={profile?.avatar_url} size={48} />
          <View style={{ flex: 1 }}>
            <T v="small">{hello}</T>
            <T v="h2" style={{ fontSize: 20 }}>
              {name}
            </T>
          </View>
          <IconButton icon="swap" label="Tu cuenta" bg="#FFFFFF" onPress={menu} />
        </View>

        {/* Turno */}
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: shift.onShift, busy: shift.busy }}
          disabled={shift.busy}
          onPress={shift.toggle}
          style={({ pressed }) => [s.shift, { backgroundColor: shift.onShift ? colors.greenLight : '#FFFFFF' }, pressed && { transform: [{ scale: 0.98 }] }]}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[s.shiftTitle, { color: shift.onShift ? colors.greenDark : colors.ink }]}>{shift.onShift ? 'Estás en turno' : 'Fuera de turno'}</Text>
            <T v="small" style={{ color: shift.onShift ? colors.greenDark : colors.muted }}>
              {shift.onShift
                ? `Te ven en el mapa en ${restaurant || 'tu restaurante'}${shift.background ? ', aunque bloquees el celular' : ' mientras la app esté abierta'}`
                : 'Nadie ve tu ubicación. Tu QR sigue funcionando.'}
            </T>
          </View>
          <View style={[s.track, { backgroundColor: shift.onShift ? colors.green : colors.disabled }]}>
            <View style={[s.knob, { left: shift.onShift ? 25 : 3 }]} />
          </View>
        </Pressable>

        {/* Ganancias */}
        <View style={s.money}>
          <Text style={s.moneyLabel}>Propinas de hoy</Text>
          <Text style={s.moneyBig}>{money(balance?.today_cents ?? 0)}</Text>
          <View style={{ flexDirection: 'row', gap: 18 }}>
            <Text style={s.moneyLabel}>
              <Text style={{ color: '#FFFFFF', fontFamily: font.bold }}>{balance?.today_count ?? 0}</Text> propinas
            </Text>
            <Text style={s.moneyLabel}>
              <Text style={{ color: '#FFFFFF', fontFamily: font.bold }}>{money(balance?.week_cents ?? 0)}</Text> esta semana
            </Text>
          </View>
          <Text style={s.moneyLabel}>
            Disponible para retirar: <Text style={{ color: colors.mint, fontFamily: font.bold }}>{money(balance?.available_cents ?? 0)}</Text>
          </Text>
          <Button kind="mint" title="Retirar a mi cuenta" onPress={withdraw} style={{ height: 48 }} />
        </View>

        {/* Retiros recientes */}
        {withdrawals.length > 0 && (
          <View style={{ gap: 8 }}>
            <T v="h3">Tus retiros</T>
            {withdrawals.map((wd) => {
              const label = wd.status === 'solicitado' ? 'En proceso' : wd.status === 'pagado' ? 'Enviado' : 'Devuelto a tu saldo';
              const tone = wd.status === 'solicitado' ? colors.muted : wd.status === 'pagado' ? colors.green : colors.danger;
              return (
                <View key={wd.id} style={s.tipRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T style={{ fontFamily: font.bold, fontSize: 14 }}>{money(wd.amount_cents)}</T>
                    <T v="small">{timeAgo(wd.processed_at ?? wd.created_at)}{wd.note ? ` · ${wd.note}` : ''}</T>
                  </View>
                  <T style={{ fontFamily: font.bold, fontSize: 13, color: tone }}>{label}</T>
                </View>
              );
            })}
          </View>
        )}

        {/* QR */}
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Comparte tu enlace de propinas"
          onPress={() => Share.share({ message: `Déjame tu propina en Propi: ${waiterQrValue(uid)}` })}
          style={s.qrCard}
        >
          <View style={{ padding: 6, backgroundColor: '#FFFFFF' }}>
            <QRCode value={waiterQrValue(uid)} size={116} color={colors.ink} backgroundColor="#FFFFFF" />
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <T style={{ fontFamily: font.extrabold, fontSize: 16 }}>Tu código Propi</T>
            <T v="small" style={{ lineHeight: 19 }}>
              Muéstralo en la mesa o ponlo en la cuenta: el cliente lo escanea y te paga directo.
            </T>
            <T style={{ fontFamily: font.bold, fontSize: 13, color: colors.green }}>Toca para compartir</T>
          </View>
        </Pressable>

        {/* Últimas propinas */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 }}>
          <T v="h3">Últimas propinas</T>
          {rating && rating.n > 0 && (
            <T style={{ fontFamily: font.bold, fontSize: 13 }}>
              ★ {rating.avg.toFixed(1)} · {rating.n} reseñas
            </T>
          )}
        </View>
        {tips.length === 0 && <T v="small">Aquí verás cada propina apenas te llegue.</T>}
        {tips.map((t) => (
          <View key={t.id} style={s.tipRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <T style={{ fontFamily: font.bold, fontSize: 14 }}>{t.comment ? `“${t.comment}”` : 'Propina'}</T>
              <T v="small">
                {timeAgo(t.paid_at)}
                {t.rating ? ` · ${'★'.repeat(t.rating)}` : ''}
              </T>
            </View>
            <T style={{ fontFamily: font.extrabold, fontSize: 15, color: colors.green }}>+{money(t.net_cents)}</T>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  shift: { borderRadius: 18, paddingVertical: 16, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 14 },
  shiftTitle: { fontFamily: font.extrabold, fontSize: 16 },
  track: { width: 52, height: 30, borderRadius: 15 },
  knob: { position: 'absolute', top: 3, width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF' },
  money: { backgroundColor: colors.ink, borderRadius: 22, padding: 20, gap: 12 },
  moneyLabel: { color: '#B8BCB6', fontFamily: font.regular, fontSize: 13 },
  moneyBig: { color: '#FFFFFF', fontFamily: font.extrabold, fontSize: 40, letterSpacing: -1.5 },
  qrCard: { backgroundColor: '#FFFFFF', borderRadius: 22, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  tipRow: { backgroundColor: '#FFFFFF', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
