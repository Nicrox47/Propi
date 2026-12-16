import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { avatarColor, colors, font, radius } from '../lib/theme';
import { initials } from '../lib/format';

// ---------- Texto ----------
type Variant = 'title' | 'h2' | 'h3' | 'body' | 'small' | 'label';
const variants: Record<Variant, TextStyle> = {
  title: { fontFamily: font.extrabold, fontSize: 30, lineHeight: 35, letterSpacing: -0.8, color: colors.ink },
  h2: { fontFamily: font.extrabold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.ink },
  h3: { fontFamily: font.extrabold, fontSize: 18, lineHeight: 24, color: colors.ink },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.ink },
  small: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
  label: { fontFamily: font.semibold, fontSize: 13, lineHeight: 18, color: colors.muted },
};

export function T({ v = 'body', style, ...rest }: TextProps & { v?: Variant }) {
  return <Text {...rest} style={[variants[v], style]} />;
}

// ---------- Botón ----------
type ButtonKind = 'dark' | 'green' | 'light' | 'outline' | 'mint';
const kinds: Record<ButtonKind, { bg: string; fg: string; border?: string }> = {
  dark: { bg: colors.ink, fg: '#FFFFFF' },
  green: { bg: colors.green, fg: '#FFFFFF' },
  light: { bg: '#FFFFFF', fg: colors.ink },
  outline: { bg: '#FFFFFF', fg: colors.ink, border: colors.border },
  mint: { bg: colors.mint, fg: colors.night },
};

export function Button({
  title,
  onPress,
  kind = 'dark',
  disabled,
  loading,
  icon,
  style,
}: {
  title: string;
  onPress?: () => void;
  kind?: ButtonKind;
  disabled?: boolean;
  loading?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const k = kinds[kind];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress?.();
      }}
      style={({ pressed }) => [
        s.button,
        { backgroundColor: off ? colors.disabled : k.bg, borderColor: k.border ?? 'transparent', borderWidth: k.border ? 1.5 : 0 },
        pressed && { transform: [{ scale: 0.97 }] },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={k.fg} />
      ) : (
        <>
          {icon}
          <Text style={[s.buttonText, { color: off ? '#FFFFFF' : k.fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

// ---------- Botón redondo con ícono (volver, etc.) ----------
export function IconButton({
  icon,
  label,
  onPress,
  bg = colors.soft,
  style,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  bg?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [s.iconButton, { backgroundColor: bg }, pressed && { opacity: 0.7 }, style]}
    >
      <Icon name={icon} size={22} />
    </Pressable>
  );
}

export function BackButton({ bg }: { bg?: string }) {
  return <IconButton icon="back" label="Volver" bg={bg} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}

// ---------- Avatar (foto o iniciales) ----------
export function Avatar({ id, name, url, size = 44, border }: { id: string; name: string; url?: string | null; size?: number; border?: number }) {
  const base: ViewStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderWidth: border ?? 0,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
  };
  if (url) return <Image source={{ uri: url }} style={base as object} accessibilityIgnoresInvertColors />;
  return (
    <View style={[base, { backgroundColor: avatarColor(id), alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ color: '#FFFFFF', fontFamily: font.bold, fontSize: size * 0.34 }}>{initials(name)}</Text>
    </View>
  );
}

// ---------- Estrellas ----------
export function Stars({ value, size = 14, onChange }: { value: number; size?: number; onChange?: (n: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: onChange ? 6 : 2 }} accessibilityLabel={`${value} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const star = <Icon name="star" size={size} color={n <= value ? colors.star : colors.border} filled />;
        if (!onChange) return <View key={n}>{star}</View>;
        return (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={`${n} de 5 estrellas`}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onChange(n);
            }}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            {star}
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- Campo de texto ----------
export function Field({ label, style, ...rest }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <T v="label">{label}</T>
      <TextInput placeholderTextColor="#8A8F94" {...rest} style={[s.input, style]} />
    </View>
  );
}

export function Chip({ text, tone = 'green' }: { text: string; tone?: 'green' | 'gray' }) {
  return (
    <View style={[s.chip, { backgroundColor: tone === 'green' ? colors.greenLight : colors.soft }]}>
      <Text style={{ fontFamily: font.semibold, fontSize: 13, color: tone === 'green' ? colors.greenDark : colors.ink }}>{text}</Text>
    </View>
  );
}

// ---------- Íconos (trazos simples, como en el prototipo) ----------
export type IconName =
  | 'back'
  | 'search'
  | 'qr'
  | 'star'
  | 'check'
  | 'mail'
  | 'lock'
  | 'user'
  | 'tray'
  | 'swap'
  | 'home'
  | 'chart'
  | 'verified'
  | 'locate'
  | 'logout';

export function Icon({ name, size = 22, color = colors.ink, filled }: { name: IconName; size?: number; color?: string; filled?: boolean }) {
  const p = { fill: 'none', stroke: color, strokeWidth: 2.1, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const body = (() => {
    switch (name) {
      case 'back':
        return <Path d="M15 18l-6-6 6-6" {...p} />;
      case 'search':
        return (
          <>
            <Circle cx="11" cy="11" r="7" {...p} />
            <Path d="m20 20-3.5-3.5" {...p} />
          </>
        );
      case 'qr':
        return <Path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16" {...p} />;
      case 'star':
        return <Path d="m12 2 3 6.6 7 .7-5.3 4.8 1.6 7L12 17.5 5.7 21l1.6-7L2 9.3l7-.7z" fill={filled ? color : 'none'} stroke={filled ? 'none' : color} />;
      case 'check':
        return <Path d="m5 12.5 4.5 4.5L19 7.5" {...p} strokeWidth={2.6} />;
      case 'mail':
        return (
          <>
            <Rect x="3" y="5" width="18" height="14" rx="2" {...p} />
            <Path d="m3 7 9 6 9-6" {...p} />
          </>
        );
      case 'lock':
        return (
          <>
            <Rect x="4" y="11" width="16" height="10" rx="2" {...p} />
            <Path d="M8 11V7a4 4 0 0 1 8 0v4" {...p} />
          </>
        );
      case 'user':
        return (
          <>
            <Circle cx="12" cy="8" r="4" {...p} />
            <Path d="M4 21a8 8 0 0 1 16 0" {...p} />
          </>
        );
      case 'tray':
        return <Path d="M3 11h18M5 11a7 7 0 0 1 14 0M12 4V2M4 15h16l-1.5 4h-13z" {...p} />;
      case 'swap':
        return <Path d="M16 3h5v5M21 3l-7 7M8 21H3v-5M3 21l7-7" {...p} />;
      case 'home':
        return <Path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" {...p} />;
      case 'chart':
        return <Path d="M3 3v18h18M7 15l4-4 3 3 5-6" {...p} />;
      case 'verified':
        return (
          <>
            <Circle cx="12" cy="12" r="10" fill={colors.blue} />
            <Path d="m7.5 12.5 3 3 6-6.5" fill="none" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case 'locate':
        return (
          <>
            <Circle cx="12" cy="12" r="4" {...p} />
            <Path d="M12 2v3M12 19v3M2 12h3M19 12h3" {...p} />
          </>
        );
      case 'logout':
        return <Path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l-5-5 5-5M5 12h11" {...p} />;
    }
  })();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {body}
    </Svg>
  );
}

const s = StyleSheet.create({
  button: {
    height: 56,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 20,
  },
  buttonText: { fontFamily: font.bold, fontSize: 17 },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  input: {
    height: 52,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: 14,
    fontSize: 16,
    fontFamily: font.medium,
    color: colors.ink,
    backgroundColor: '#FFFFFF',
  },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20 },
});
