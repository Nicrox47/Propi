import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { IconButton, T } from '../../components/ui';
import { colors } from '../../lib/theme';

/**
 * Checkout de Wompi dentro de la app. Wompi muestra los métodos de pago
 * (tarjeta, Nequi, PSE, botón Bancolombia…). Cuando termina, redirige a
 * redirect-url; ahí cerramos y mostramos el resultado.
 * OJO: la confirmación real llega por el webhook, no por esta redirección.
 */
export default function Pago() {
  const { url, tipId, redirect } = useLocalSearchParams<{ url: string; tipId: string; redirect: string }>();
  const [loading, setLoading] = useState(true);
  const [done, setDone] = useState(false);

  const finish = () => {
    if (done) return;
    setDone(true);
    router.replace(`/listo/${tipId}`);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>
        <IconButton icon="back" label="Cancelar pago" onPress={() => router.back()} />
        <T v="h3">Pago seguro</T>
      </View>
      <WebView
        source={{ uri: url }}
        onLoadEnd={() => setLoading(false)}
        onShouldStartLoadWithRequest={(req) => {
          if (redirect && req.url.startsWith(redirect)) {
            finish();
            return false;
          }
          return true;
        }}
        // Bancos/PSE pueden abrir apps externas (Nequi, Bancolombia)
        originWhitelist={['https://*', 'http://*', 'intent://*', 'nequi://*', 'bancolombia://*']}
        setSupportMultipleWindows={false}
        javaScriptEnabled
        domStorageEnabled
      />
      {loading && (
        <View style={{ position: 'absolute', top: 100, left: 0, right: 0, alignItems: 'center' }}>
          <ActivityIndicator color={colors.ink} />
        </View>
      )}
    </SafeAreaView>
  );
}
