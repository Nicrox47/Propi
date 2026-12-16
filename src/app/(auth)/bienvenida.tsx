import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { Button, Icon, T } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { colors, font } from '../../lib/theme';

function GoogleG() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z" fill="#4285F4" />
      <Path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" fill="#34A853" />
      <Path d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14z" fill="#FBBC05" />
      <Path d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 6 12 6z" fill="#EA4335" />
    </Svg>
  );
}

export default function Bienvenida() {
  const { signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState(false);

  const google = async () => {
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      Alert.alert('No pudimos entrar con Google', e instanceof Error ? e.message : 'Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.night }}>
      <SafeAreaView edges={['top']} style={s.hero}>
        <Svg width={320} height={220} viewBox="0 0 320 220" style={s.rings}>
          <Circle cx="220" cy="110" r="100" fill="none" stroke="#1F5C40" strokeWidth={2} />
          <Circle cx="220" cy="110" r="66" fill="none" stroke="#1F5C40" strokeWidth={2} />
          <Circle cx="220" cy="110" r="32" fill="none" stroke="#2E7D57" strokeWidth={2} />
          <Circle cx="220" cy="110" r="8" fill={colors.mint} />
        </Svg>
        <View style={s.logo}>
          <Svg width={34} height={34} viewBox="0 0 24 24">
            <Path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" fill="none" stroke={colors.night} strokeWidth={2.4} strokeLinecap="round" />
          </Svg>
        </View>
        <Text style={s.brand} accessibilityRole="header">
          propi
        </Text>
        <Text style={s.tagline}>Tu propina, directo a quien te atendió.</Text>
        <Text style={s.sub}>Encuentra a tu mesero en el mapa, califica su atención y envíale la propina sin intermediarios.</Text>
      </SafeAreaView>

      <SafeAreaView edges={['bottom']} style={s.sheet}>
        <Button kind="outline" title="Continuar con Google" icon={<GoogleG />} onPress={google} loading={busy} />
        <Button title="Continuar con correo" icon={<Icon name="mail" color="#FFFFFF" size={20} />} onPress={() => router.push('/correo')} />
        <T v="small" style={{ textAlign: 'center', marginTop: 4 }}>
          Al continuar aceptas los Términos y la Política de privacidad de Propi.
        </T>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { flex: 1, justifyContent: 'center', paddingHorizontal: 28, gap: 18 },
  rings: { position: 'absolute', right: -40, top: 80, opacity: 0.5 },
  logo: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  brand: { fontFamily: font.extrabold, fontSize: 56, lineHeight: 60, letterSpacing: -2, color: '#FFFFFF' },
  tagline: { fontFamily: font.semibold, fontSize: 22, lineHeight: 29, color: '#FFFFFF', maxWidth: 300 },
  sub: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.nightMuted, maxWidth: 310 },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, paddingBottom: 12, gap: 12 },
});
