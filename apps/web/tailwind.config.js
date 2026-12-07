/** @type {import('tailwindcss').Config} */
export default {
  // The theme switch sets both the `dark` class and `data-theme` on <html>, so
  // legacy `dark:` variants keep working while semantic tokens take over.
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        surface: {
          page: 'var(--surface-page)',
          panel: 'var(--surface-panel)',
          subtle: 'var(--surface-subtle)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          subtle: 'var(--accent-subtle)',
          contrast: 'var(--accent-contrast)',
        },
        ok: { DEFAULT: 'var(--ok)', subtle: 'var(--ok-subtle)' },
        warn: { DEFAULT: 'var(--warn)', subtle: 'var(--warn-subtle)' },
        danger: {
          DEFAULT: 'var(--danger)',
          subtle: 'var(--danger-subtle)',
          contrast: 'var(--danger-contrast)',
        },
      },
      // `text-primary`, `text-secondary`, `text-tertiary` are colour utilities,
      // which is the spelling docs/design-system.md uses throughout.
      textColor: {
        primary: 'var(--text-primary)',
        secondary: 'var(--text-secondary)',
        tertiary: 'var(--text-tertiary)',
        accent: 'var(--accent)',
        'accent-contrast': 'var(--accent-contrast)',
        'danger-contrast': 'var(--danger-contrast)',
        ok: 'var(--ok)',
        warn: 'var(--warn)',
        danger: 'var(--danger)',
      },
      // `border-strong` names a width in Tailwind, so the control outline token is
      // `outline-strong` and the panel hairline is `border-border`. Both are
      // documented in docs/design-system.md section 3.
      borderColor: {
        DEFAULT: 'var(--border)',
      },
      outlineColor: {
        accent: 'var(--accent)',
        strong: 'var(--border-strong)',
      },
      fontSize: {
        'page-title': ['24px', { lineHeight: '32px', fontWeight: '600' }],
        'section-title': ['18px', { lineHeight: '26px', fontWeight: '600' }],
        'subsection-title': ['14px', { lineHeight: '20px', fontWeight: '600' }],
        body: ['14px', { lineHeight: '20px' }],
        emphasis: ['14px', { lineHeight: '20px', fontWeight: '600' }],
        caption: ['12px', { lineHeight: '16px' }],
        figure: ['28px', { lineHeight: '32px', fontWeight: '600' }],
      },
      borderRadius: {
        control: '4px',
        panel: '8px',
      },
      boxShadow: {
        overlay: '0 8px 24px rgba(15, 18, 24, 0.16), 0 1px 2px rgba(15, 18, 24, 0.08)',
      },
    },
  },
  plugins: [],
};
