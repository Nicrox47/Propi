import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackButton, Button, Field, T } from '../../components/ui';
import { useAuth } from '../../lib/auth';

/** Entrar con correo: enviamos un código de 6 dígitos (sin contraseñas que olvidar) */
export default function Correo() {
  const { sendEmailCode, verifyEmailCode } = useAuth();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);

  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const send = async () => {
    setBusy(true);
    try {
      await sendEmailCode(email.trim().toLowerCase());
      setStep('code');
    } catch (e) {
      Alert.alert('No pudimos enviar el código', e instanceof Error ? e.message : '');
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    try {
      await verifyEmailCode(email.trim().toLowerCase(), code.trim());
      // Al tener sesión, el layout raíz lleva a la siguiente pantalla automáticamente
    } catch {
      Alert.alert('Código incorrecto', 'Revisa el código que te llegó al correo o pide uno nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, padding: 24, gap: 22 }}>
        <BackButton />
        {step === 'email' ? (
          <>
            <View style={{ gap: 8 }}>
              <T v="title">¿Cuál es tu correo?</T>
              <T v="body" style={{ color: '#5F6368' }}>
                Te enviaremos un código para entrar. Si no tienes cuenta, la creamos.
              </T>
            </View>
            <Field
              label="Correo electrónico"
              value={email}
              onChangeText={setEmail}
              placeholder="tucorreo@ejemplo.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              autoFocus
            />
            <View style={{ flex: 1 }} />
            <Button title="Enviar código" onPress={send} disabled={!validEmail} loading={busy} />
          </>
        ) : (
          <>
            <View style={{ gap: 8 }}>
              <T v="title">Revisa tu correo</T>
              <T v="body" style={{ color: '#5F6368' }}>
                Escribe el código de 6 dígitos que enviamos a {email.trim()}.
              </T>
            </View>
            <Field
              label="Código"
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              autoFocus
              style={{ fontSize: 24, letterSpacing: 8 }}
            />
            <Button kind="outline" title="Enviar otro código" onPress={send} disabled={busy} />
            <View style={{ flex: 1 }} />
            <Button title="Entrar" onPress={verify} disabled={code.length !== 6} loading={busy} />
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
