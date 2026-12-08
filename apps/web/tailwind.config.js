/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        condensed: ['"IBM Plex Sans Condensed"', '"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        ink: {
          DEFAULT: 'var(--ink)',
          deep: 'var(--ink-deep)',
        },
        surface: {
          page: 'var(--surface-page)',
          panel: 'var(--surface-panel)',
          subtle: 'var(--surface-subtle)',
          raised: 'var(--surface-raised)',
        },
        action: {
          DEFAULT: 'var(--action)',
          hover: 'var(--action-hover)',
          subtle: 'var(--action-subtle)',
          contrast: 'var(--action-contrast)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          subtle: 'var(--accent-subtle)',
          contrast: 'var(--accent-contrast)',
        },
        ice: { DEFAULT: 'var(--ice)', subtle: 'var(--ice-subtle)' },
        ok: { DEFAULT: 'var(--ok)', subtle: 'var(--ok-subtle)' },
        warn: { DEFAULT: 'var(--warn)', subtle: 'var(--warn-subtle)' },
        danger: {
          DEFAULT: 'var(--danger)',
          subtle: 'var(--danger-subtle)',
          contrast: 'var(--danger-contrast)',
        },
      },
      textColor: {
        primary: 'var(--text-primary)',
        secondary: 'var(--text-secondary)',
        tertiary: 'var(--text-tertiary)',
        action: 'var(--action)',
        'action-contrast': 'var(--action-contrast)',
        accent: 'var(--accent)',
        'accent-contrast': 'var(--accent-contrast)',
        'danger-contrast': 'var(--danger-contrast)',
        ok: 'var(--ok)',
        warn: 'var(--warn)',
        danger: 'var(--danger)',
        ice: 'var(--ice)',
      },
      borderColor: {
        DEFAULT: 'var(--border)',
        border: {
          DEFAULT: 'var(--border)',
          strong: 'var(--border-strong)',
        },
      },
      divideColor: {
        DEFAULT: 'var(--border)',
      },
      outlineColor: {
        action: 'var(--action)',
        accent: 'var(--accent)',
        border: {
          DEFAULT: 'var(--border)',
          strong: 'var(--border-strong)',
        },
      },
      fontSize: {
        'page-title': ['28px', { lineHeight: '34px', fontWeight: '600', letterSpacing: '-0.01em' }],
        'section-title': ['18px', { lineHeight: '26px', fontWeight: '600' }],
        'subsection-title': ['14px', { lineHeight: '20px', fontWeight: '600' }],
        body: ['14px', { lineHeight: '20px' }],
        emphasis: ['14px', { lineHeight: '20px', fontWeight: '600' }],
        caption: ['12px', { lineHeight: '16px', letterSpacing: '0.01em' }],
        figure: ['28px', { lineHeight: '32px', fontWeight: '600', letterSpacing: '-0.01em' }],
        'figure-lg': ['40px', { lineHeight: '44px', fontWeight: '600', letterSpacing: '-0.02em' }],
      },
      padding: {
        'field-icon': '36px',
      },
      borderRadius: {
        control: '8px',
        badge: '6px',
        panel: '12px',
        dialog: '16px',
      },
      boxShadow: {
        rest: 'var(--shadow-rest)',
        raised: 'var(--shadow-raised)',
        overlay: 'var(--shadow-overlay)',
      },
      transitionTimingFunction: {
        'ease-out-token': 'var(--ease-out)',
        'ease-in-out-token': 'var(--ease-in-out)',
      },
      transitionDuration: {
        fast: 'var(--dur-fast)',
        base: 'var(--dur-base)',
        slow: 'var(--dur-slow)',
        chart: 'var(--dur-chart)',
      },
      backgroundImage: {
        'page-gradient': 'var(--gradient-page)',
        'sidebar-gradient': 'var(--gradient-sidebar)',
        'action-gradient': 'var(--gradient-action)',
        'ice-fill': 'var(--gradient-ice-fill)',
      },
    },
  },
  plugins: [],
};
