module.exports = {
  content: [
    './index.html',
    './404.html',
    './privacy.html',
    './disclaimer.html',
    './contact.html',
    './purchasing-power/**/*.html',
    './purchasing-power/js/**/*.js',
    './token-calculator/**/*.html',
    './token-calculator/**/*.js',
    './assets/**/*.js'
  ],
  theme: {
    extend: {
      colors: {
        primary: '#3b82f6',
        secondary: '#10b981',
        dark: '#0f172a',
        card: '#1e293b'
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif']
      }
    }
  },
  plugins: []
};
