import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, IconButton, T } from '../../components/ui';
import { waiterIdFromQr } from '../../lib/format';
import { colors, font } from '../../lib/theme';

/** Escanea el QR del mesero (en la mesa, en la cuenta o en su celular) */
export default function Escanear() {
  const [permission, requestPermission] = useCameraPermissions();
  const [error, setError] = useState('');
  const handled = useRef(false);

  if (!permission) return <View style={{ flex: 1, backgroundColor: '#000' }} />;

  if (!permission.granted) {
    return (
      <SafeAreaView style={{ flex: 1, padding: 24, gap: 16, justifyContent: 'center' }}>
        <T v="h2">Necesitamos tu cámara</T>
        <T v="body" style={{ color: colors.muted }}>
          Solo para leer el código QR de tu mesero. No guardamos fotos.
        </T>
        <Button title="Permitir cámara" onPress={requestPermission} />
        <Button kind="outline" title="Volver" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          if (handled.current) return;
          const id = waiterIdFromQr(data);
          if (!id) {
            setError('Este código no es de Propi');
            return;
          }
          handled.current = true;
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          router.replace(`/m/${id}`);
        }}
      />
      <SafeAreaView style={{ flex: 1, padding: 20, justifyContent: 'space-between' }} pointerEvents="box-none">
        <IconButton icon="back" label="Cerrar" bg="#FFFFFF" onPress={() => router.back()} />
        <View style={s.frame} pointerEvents="none" />
        <View style={s.hint}>
          <Text style={{ color: '#FFFFFF', fontFamily: font.bold, fontSize: 16, textAlign: 'center' }}>
            {error || 'Apunta al código QR de tu mesero'}
          </Text>
        </View>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  frame: { alignSelf: 'center', width: 250, height: 250, borderRadius: 28, borderWidth: 4, borderColor: colors.mint },
  hint: { backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 16, padding: 16 },
});
