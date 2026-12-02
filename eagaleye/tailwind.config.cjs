/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "media",
  theme: {
    extend: {
      colors: {
        /* Warm ivory page surface */
        canvas: "#f5f2ec",
        /* Charcoal dark-theme surfaces (used with the `dark:` variant) */
        night: {
          DEFAULT: "#0c0d11",
          panel: "#15171c",
          raised: "#1e2128",
          line: "#2c3038",
          lineSoft: "#20242b",
        },
        /* Ivory dark-theme text (used with the `dark:` variant) */
        ink: {
          DEFAULT: "#f4f1ea",
          soft: "#d9d5cc",
          muted: "#a8a49b",
          faint: "#7d7a72",
        },
        /* Charcoal — near-black neutrals for text and dark surfaces */
        primary: {
          50: "#f6f6f7",
          100: "#e9eaec",
          200: "#d3d5d9",
          300: "#aeb1b9",
          400: "#83868f",
          500: "#5f636c",
          600: "#494c54",
          700: "#3a3d44",
          800: "#2a2c32",
          900: "#1b1d22",
          950: "#0f1014",
        },
        /* Sapphire — the refined blue accent */
        secondary: {
          DEFAULT: "#1d4ed8",
          light: "#dbe6ff",
          dark: "#1e3a8a",
          50: "#eef4ff",
          100: "#dbe6ff",
          200: "#bcd0ff",
          300: "#91aefc",
          400: "#5f86f7",
          500: "#3b63f0",
          600: "#1d4ed8",
          700: "#1a40b8",
          800: "#1b3a95",
          900: "#1c3575",
          950: "#142152",
        },
      },
      fontFamily: {
        heading: ['"Google Sans"', "ui-sans-serif", "system-ui", "sans-serif"],
        body: ['"Google Sans"', "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 26px 64px -34px rgba(15, 16, 20, 0.34)",
        lift: "0 12px 32px -22px rgba(15, 16, 20, 0.26)",
        hairline: "0 0 0 1px rgba(15, 16, 20, 0.06)",
        glow: "0 18px 48px -26px rgba(29, 78, 216, 0.45)",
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
