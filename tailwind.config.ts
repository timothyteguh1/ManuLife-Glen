import type { Config } from "tailwindcss";

const config: Config = {
  // Memberitahu Tailwind di folder mana saja kita menggunakan class-nya
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // Menambahkan animasi custom untuk Rainbow Banner
      keyframes: {
        "moving-banner": {
          from: { backgroundPosition: "0% 0" },
          to: { backgroundPosition: "100% 0" },
        },
      },
      animation: {
        "moving-banner": "moving-banner 20s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;