// Mismos colores y tipografía del prototipo aprobado
export const colors = {
  ink: '#111111',
  muted: '#5F6368',
  line: '#ECECEC',
  border: '#DADCE0',
  bg: '#FFFFFF',
  soft: '#F6F6F4',
  green: '#0B7A4B',
  greenDark: '#05603A',
  greenLight: '#E7F5EE',
  mint: '#3DDC97',
  night: '#0D1F17',
  nightCard: '#16301F',
  nightMuted: '#A9C7B8',
  star: '#F5A623',
  blue: '#2F6FED',
  disabled: '#BDBDB8',
  danger: '#B42318',
};

export const font = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
};

export const radius = { sm: 14, md: 16, lg: 22, xl: 28 };

/** Color estable por persona para el avatar con iniciales */
const AVATAR_COLORS = ['#0B7A4B', '#7A3FD1', '#C2410C', '#0B5394', '#9D174D', '#4D7C0F'];
export function avatarColor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
