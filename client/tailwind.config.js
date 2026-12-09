/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#6E42E5',
        'on-primary': '#FFFFFF',
        'primary-container': '#EFEAFE',
        'on-primary-container': '#3B1E8A',
        surface: '#FFFFFF',
        'on-surface': '#111111',
        'surface-page': '#F6F6F7',
        'on-surface-variant': '#6B6F76',
        outline: '#D9DCE1',
        'warning-container': '#FEF3C7',
        'on-warning-container': '#B45309',
        success: '#1F7A4D',
        'on-success': '#FFFFFF',
        error: '#B42318',
        'on-error': '#FFFFFF'
      },
      borderRadius: {
        sm: '8px',
        DEFAULT: '12px',
        md: '12px',
        lg: '16px',
        full: '9999px'
      },
      spacing: {
        xs: '4px',
        sm: '8px',
        md: '12px',
        lg: '16px',
        xl: '24px',
        '2xl': '32px'
      },
      fontFamily: {
        sans: ['"Inter"', 'sans-serif'],
        title: ['"Inter"', 'sans-serif'],
        body: ['"Inter"', 'sans-serif'],
        label: ['"Inter"', 'sans-serif'],
        caption: ['"Inter"', 'sans-serif']
      },
      fontSize: {
        'title-lg': ['20px', { lineHeight: '28px', letterSpacing: '-0.2px', fontWeight: '600' }],
        'title-md': ['18px', { lineHeight: '24px', letterSpacing: '-0.1px', fontWeight: '600' }],
        'title-sm': ['16px', { lineHeight: '22px', letterSpacing: '0px', fontWeight: '600' }],
        'body-md': ['14px', { lineHeight: '20px', letterSpacing: '0px', fontWeight: '400' }],
        'label-lg': ['14px', { lineHeight: '20px', letterSpacing: '0px', fontWeight: '600' }],
        caption: ['12px', { lineHeight: '16px', letterSpacing: '0px', fontWeight: '400' }],
        'caption-medium': ['12px', { lineHeight: '16px', letterSpacing: '0px', fontWeight: '500' }]
      }
    }
  },
  plugins: []
};
