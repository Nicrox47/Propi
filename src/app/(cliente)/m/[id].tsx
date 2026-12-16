import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, BackButton, Button, Chip, Icon, Stars, T } from '../../../components/ui';
import { firstName, timeAgo } from '../../../lib/format';
import { supabase, type Review, type WaiterPublic } from '../../../lib/supabase';
import { avatarColor, colors, font } from '../../../lib/theme';

/** Perfil público del mesero (se abre desde el mapa o al escanear su QR: propi.app/m/<id>) */
export default function PerfilMesero() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [w, setW] = useState<WaiterPublic | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    (async () => {
      const [{ data: waiter }, { data: revs }] = await Promise.all([
        supabase.from('waiter_public').select('*').eq('id', id).maybeSingle(),
        supabase.from('waiter_reviews').select('*').eq('waiter_id', id).order('paid_at', { ascending: false }).limit(20),
      ]);
      if (!waiter) setNotFound(true);
      setW(waiter as WaiterPublic | null);
      setReviews((revs as Review[] | null) ?? []);
    })();
  }, [id]);

  if (notFound) {
    return (
      <SafeAreaView style={{ flex: 1, padding: 24, gap: 16 }}>
        <BackButton />
        <T v="h2">No encontramos a este mesero</T>
        <T v="small">Puede que el código QR no sea de Propi. Pídele a tu mesero que te muestre su código desde la app.</T>
      </SafeAreaView>
    );
  }
  if (!w) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.ink} />
      </View>
    );
  }

  const years = Math.max(0, new Date().getFullYear() - new Date(w.created_at).getFullYear());
  const since = years >= 1 ? `${years} año${years > 1 ? 's' : ''} en Propi` : 'Nuevo en Propi';
  const name = firstName(w.full_name);

  return (
    <View style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={{ backgroundColor: avatarColor(w.id), height: 150 + insets.top, paddingTop: insets.top + 8, paddingLeft: 16 }}>
          <BackButton bg="#FFFFFF" />
        </View>
        <View style={{ paddingHorizontal: 22, gap: 18, marginTop: -52 }}>
          <Avatar id={w.id} name={w.full_name} url={w.avatar_url} size={104} border={5} />
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T v="h2" style={{ fontSize: 26, lineHeight: 32 }} accessibilityRole="header">
                {w.full_name}
              </T>
              {w.verified && <Icon name="verified" size={22} />}
            </View>
            <T v="body" style={{ color: colors.muted }}>
              {w.restaurant_name ? `Mesero en ${w.restaurant_name} · ` : ''}
              {since}
            </T>
            {!!w.bio && <T v="body">{w.bio}</T>}
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Stat value={w.reviews_count > 0 ? Number(w.avg_rating).toFixed(1) : '—'} label="Calificación" />
            <Stat value={String(w.tips_count)} label="Propinas" />
            <Stat value={w.reviews_count > 0 ? `${w.recommend_pct}%` : '—'} label="Lo recomiendan" />
          </View>

          {w.verified && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip text="Identidad verificada" />
            </View>
          )}

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <T v="h3">Reseñas</T>
            <T v="small">{w.reviews_count} en total</T>
          </View>

          {reviews.length === 0 && <T v="small">Aún no tiene reseñas. ¡Sé el primero en calificar a {name}!</T>}
          {reviews.map((r) => (
            <View key={r.id} style={s.review}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Avatar id={r.id} name={r.client_name} size={34} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontFamily: font.bold, fontSize: 14 }}>{r.client_name}</T>
                  <T v="small" style={{ fontSize: 12 }}>
                    {timeAgo(r.paid_at)}
                  </T>
                </View>
                <Stars value={r.rating} size={14} />
              </View>
              {!!r.comment && <T style={{ fontSize: 14, lineHeight: 21, color: '#333333' }}>{r.comment}</T>}
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Button title={`Dar propina a ${name}`} onPress={() => router.push(`/propina/${w.id}`)} />
      </View>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={s.stat}>
      <T style={{ fontFamily: font.extrabold, fontSize: 22, lineHeight: 28 }}>{value}</T>
      <T v="small" style={{ fontSize: 12 }}>
        {label}
      </T>
    </View>
  );
}

const s = StyleSheet.create({
  stat: { flex: 1, backgroundColor: colors.soft, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 12, gap: 2 },
  review: { borderWidth: 1, borderColor: colors.line, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, gap: 8 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 14, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: colors.line },
});
