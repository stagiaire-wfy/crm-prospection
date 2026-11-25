/** @type {import('tailwindcss').Config} */
const neutral = {
  50: '#f9f9f9', 100: '#f4f4f4', 200: '#ececec', 300: '#d9d9d9', 400: '#9b9b9b',
  500: '#6b6b6b', 600: '#424242', 700: '#2f2f2f', 800: '#212121', 900: '#171717', 950: '#0d0d0d',
};
// Accent unique (bleu). Les classes blue/indigo/sky existantes héritent de cet accent ;
// violet, cyan, orange, etc. gardent leurs teintes natives pour différencier les familles d'icônes.
const accent = {
  50: '#f0f5ff', 100: '#e0eaff', 200: '#c7d7fe', 300: '#a4bcfd', 400: '#7c98f9', 500: '#4f6df0',
  600: '#3d55e0', 700: '#3244c2', 800: '#2c3a9c', 900: '#283579', 950: '#192047',
};

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: { slate: neutral, gray: neutral, zinc: neutral, blue: accent, indigo: accent, sky: accent },
      keyframes: {
        slideIn: { from: { transform: 'translateX(100%)' }, to: { transform: 'translateX(0)' } },
      },
      animation: {
        slideIn: 'slideIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
};
