/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  // Tema oscuro fijo; con 'media' NativeWind falla en web al aplicar userInterfaceStyle.
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        canvas: '#000000',
        surface: '#121212',
        line: '#262626',
        divider: '#222222',
        floating: '#161616',
        'floating-line': '#2E2E2E',
        'pill-line': '#B3B3B3',
        secondary: '#8E8E93',
        champagne: '#D4B886',
        'location-blue': '#0A84FF',
        danger: '#FF453A',
        success: '#30D158',
      },
      borderRadius: { card: '18px', floating: '14px' },
    },
  },
  plugins: [],
};
