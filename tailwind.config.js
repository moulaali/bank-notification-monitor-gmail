/** @type {import('tailwindcss').Config} */
export default {
  content: ['./popup.html', './dashboard.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          50: '#f6f7f9',
          100: '#eceef2',
          200: '#d5dae3',
          300: '#b0b9c9',
          400: '#8592a9',
          500: '#64748b',
          600: '#4b5565',
          700: '#3b4452',
          800: '#242a34',
          900: '#161a21',
          950: '#0c0e13',
        },
        brand: {
          50: '#eef6ff',
          100: '#d9ecff',
          200: '#bcdcff',
          300: '#8ec6ff',
          400: '#59a6ff',
          500: '#2f83f7',
          600: '#1a66ec',
          700: '#1551d4',
          800: '#1844ab',
          900: '#193d87',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(16,24,40,0.04), 0 1px 3px rgba(16,24,40,0.08)',
        pop: '0 10px 40px rgba(16,24,40,0.18)',
      },
    },
  },
  plugins: [],
};
