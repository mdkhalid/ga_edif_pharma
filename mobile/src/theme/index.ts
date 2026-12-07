/**
 * Design tokens for the mobile app.
 *
 * The web apps get these from `@medichain/config/tailwind/theme.css`. React Native
 * cannot consume CSS, so the same values are restated here as TypeScript. They are
 * the *only* thing the platforms share visually, which is why they are grouped in
 * one file rather than sprinkled through components: when the brand ramp changes,
 * this is the one place a mobile change is needed.
 *
 * Colours follow the MediChain redesign: cyan/teal gradients, slate-900 dark headers,
 * glass-effect cards, and accessible contrast.
 */
export const colors = {
  brand50: '#eff6f9',
  brand100: '#d1e8e2',
  brand500: '#0891b2',   // cyan-500
  brand600: '#0e7490',   // cyan-600
  brand700: '#155e75',   // cyan-700
  brand900: '#0f172a',   // slate-900

  surface: '#ffffff',
  surface muted: '#f8fafc',
  background: '#fff',
  onBackground: '#0f172a',

  success: '#10b981',
  warning: '#f59e0b',
  danger: '#ef4444',

  border: '#cbd5e1',
  outline: '#64748b',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  control: 8,
  card: 16,   // rounded-2xl in Tailwind
} as const;

export const typography = {
  title: { fontSize: 22, fontWeight: '600' as const, color: colors.brand900 },
  subtitle: { fontSize: 15, fontWeight: '500' as const, color: colors.textMuted },
  body: { fontSize: 14, color: colors.onBackground },
  muted: { fontSize: 12, color: colors.outline },
} as const;