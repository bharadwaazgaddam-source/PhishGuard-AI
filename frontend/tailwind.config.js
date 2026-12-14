/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        cyber: {
          bg: '#090d16',
          surface: '#111827',
          card: '#161f31',
          border: '#243047',
          cta: '#3b82f6',
          ctaHover: '#2563eb',
          accent: '#06b6d4',
          teal: '#14b8a6',
          safe: '#10b981',
          warn: '#f59e0b',
          danger: '#ef4444',
          text: '#f1f5f9',
          muted: '#94a3b8',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
