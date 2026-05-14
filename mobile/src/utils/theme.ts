/**
 * Visual language. Per PRD positioning: trustworthy, polished, modern,
 * consumer-ready. Avoid underground/aggressive privacy aesthetics.
 */

export const colors = {
  bg: '#0E0F12',
  surface: '#15171C',
  surfaceElevated: '#1B1E25',
  border: '#23262F',
  text: '#F2F4F8',
  textMuted: '#9AA3B2',
  primary: '#6E8EFB', // calm blue, not neon
  primaryMuted: '#3D4F8C',
  success: '#3DD68C',
  warning: '#E5A93B',
  danger: '#E5556E',
  bubbleOut: '#2E4BE0',
  bubbleIn: '#1F232C',
};

export const radii = {
  sm: 8,
  md: 14,
  lg: 22,
  pill: 999,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const type = {
  h1: { fontSize: 28, fontWeight: '700' as const, color: colors.text },
  h2: { fontSize: 20, fontWeight: '600' as const, color: colors.text },
  body: { fontSize: 16, color: colors.text },
  small: { fontSize: 13, color: colors.textMuted },
  micro: { fontSize: 11, color: colors.textMuted },
};
