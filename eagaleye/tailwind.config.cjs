/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "media",
  theme: {
    extend: {
      colors: {
        canvas: "#f3f7fa",
        /* Dark-theme surfaces (used with the `dark:` variant) */
        night: {
          DEFAULT: "#09131f",
          panel: "#101d2c",
          raised: "#17283b",
          line: "#2b425b",
          lineSoft: "#1b2c3f",
        },
        /* Dark-theme text (used with the `dark:` variant) */
        ink: {
          DEFAULT: "#edf5fb",
          soft: "#cfdeeb",
          muted: "#9eb4c8",
          faint: "#7e96ad",
        },
        primary: {
          50: "#f1f7fa",
          100: "#dceaf1",
          200: "#bed7e4",
          300: "#91b9ce",
          400: "#6699b5",
          500: "#477c9d",
          600: "#356384",
          700: "#28516f",
          800: "#21435c",
          900: "#183752",
          950: "#0c2235",
        },
        secondary: {
          DEFAULT: "#06b6d4",
          light: "#cffafe",
          dark: "#0e7490",
          50: "#ecfeff",
          100: "#cffafe",
          200: "#a5f3fc",
          300: "#67e8f9",
          400: "#22d3ee",
          500: "#06b6d4",
          600: "#0891b2",
          700: "#0e7490",
          800: "#155e75",
          900: "#164e63",
        },
      },
      fontFamily: {
        heading: ['"Cormorant Garamond"', "Georgia", "serif"],
        body: ['"Outfit"', "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 18px 50px -24px rgba(24, 55, 82, 0.22)",
        lift: "0 10px 30px -18px rgba(24, 55, 82, 0.18)",
      },
      borderRadius: {
        card: "1.25rem",
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "fade-in-up": {
          from: { opacity: "0", transform: "translateY(14px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "scale-in": {
          from: { opacity: "0", transform: "scale(0.96)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        "slide-in-right": {
          from: { opacity: "0", transform: "translateX(18px)" },
          to: { opacity: "1", transform: "translateX(0)" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.25s ease-out both",
        "fade-in-up": "fade-in-up 0.32s cubic-bezier(0.22, 1, 0.36, 1) both",
        "scale-in": "scale-in 0.22s cubic-bezier(0.22, 1, 0.36, 1) both",
        "slide-in-right": "slide-in-right 0.3s cubic-bezier(0.22, 1, 0.36, 1) both",
      },
    },
  },
  plugins: [],
};
