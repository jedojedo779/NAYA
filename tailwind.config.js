/** @type {import('tailwindcss').Config} */
export default {
  // The app source lives at the repository root (pages/, components/,
  // hooks/, lib/, App.jsx, etc.), not under src/. Scan those files so
  // production builds include the utility classes used by the UI.
  content: [
    "./index.html",
    "./*.{js,ts,jsx,tsx}",
    "./{pages,components,hooks,lib,game,game3d}/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: 'rgb(var(--color-primary) / <alpha-value>)',
        secondary: 'rgb(var(--color-secondary) / <alpha-value>)',
      },
    },
  },
  plugins: [],
}
