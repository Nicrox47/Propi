import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Icon, T } from '../components/ui';
import { useAuth } from '../lib/auth';
import type { Role } from '../lib/supabase';
import { colors, font } from '../lib/theme';

export default function Rol() {
  const { setRole, signOut } = useAuth();
  const [choice, setChoice] = useState<Role>('cliente');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await setRole(choice); // el layout raíz redirige solo
    } catch (e) {
      Alert.alert('No se pudo guardar', e instanceof Error ? e.message : '');
      setBusy(false);
    }
  };

  const Card = ({ role, title, text, icon }: { role: Role; title: string; text: string; icon: 'tray' | 'user' }) => {
    const on = choice === role;
    return (
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        onPress={() => setChoice(role)}
        style={({ pressed }) => [s.card, { borderColor: on ? colors.ink : '#E2E2DE' }, pressed && { transform: [{ scale: 0.98 }] }]}
      >
        <View style={[s.cardIcon, { backgroundColor: role === 'cliente' ? colors.greenLight : colors.ink }]}>
          <Icon name={icon} size={28} color={role === 'cliente' ? colors.green : colors.mint} />
        </View>
        <T style={{ fontFamily: font.bold, fontSize: 20 }}>{title}</T>
        <T v="small" style={{ fontSize: 14, lineHeight: 21 }}>
          {text}
        </T>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.soft }}>
      <View style={{ flex: 1, padding: 24, gap: 18 }}>
        <View style={{ gap: 8, marginTop: 12 }}>
          <T v="title">¿Cómo quieres usar Propi?</T>
          <T v="body" style={{ color: colors.muted }}>
            Puedes cambiarlo después desde tu perfil.
          </T>
        </View>
        <Card role="cliente" icon="tray" title="Soy cliente" text="Encuentra a tu mesero, deja una reseña y envíale la propina directo a su cuenta." />
        <Card role="mesero" icon="user" title="Soy mesero" text="Crea tu perfil, aparece en el mapa mientras trabajas y recibe tus propinas directo." />
        <View style={{ flex: 1 }} />
        <Button title="Continuar" onPress={save} loading={busy} />
        <Button kind="light" title="Cerrar sesión" onPress={signOut} style={{ backgroundColor: 'transparent', height: 44 }} />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 22, padding: 20, gap: 12, borderWidth: 2 },
  cardIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
