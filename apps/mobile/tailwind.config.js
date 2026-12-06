/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#FFC300',
          dark: '#E0A800',
          ink: '#111827',
        },
      },
    },
  },
  plugins: [],
};
