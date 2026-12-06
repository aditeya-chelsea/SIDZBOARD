/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "var(--bg-canvas)",
        surface: {
          primary: "var(--bg-surface-primary)",
          secondary: "var(--bg-surface-secondary)",
          elevated: "var(--bg-surface-elevated)",
        },
        sidebar: {
          DEFAULT: "var(--bg-sidebar)",
          hover: "var(--bg-sidebar-hover)",
          border: "var(--border-sidebar)",
        },
        ink: {
          primary: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
          inverse: "var(--text-inverse)",
        },
        accent: {
          DEFAULT: "var(--accent-primary)",
          soft: "var(--accent-soft)",
          hover: "var(--accent-hover)",
        },
        line: {
          DEFAULT: "var(--border-primary)",
          subtle: "var(--border-subtle)",
          strong: "var(--border-strong)",
        },
        status: {
          ok: "var(--status-ok)",
          "ok-bg": "var(--status-ok-bg)",
          warn: "var(--status-warn)",
          "warn-bg": "var(--status-warn-bg)",
          crit: "var(--status-crit)",
          "crit-bg": "var(--status-crit-bg)",
        },
      },
      fontFamily: {
        sans: ['"Playfair Display"', "Georgia", "serif"],
        mono: ['"Playfair Display"', "Georgia", "serif"],
      },
      boxShadow: {
        hairline: "0 1px 2px rgba(28, 29, 25, 0.04)",
        panel: "0 1px 3px rgba(28, 29, 25, 0.05), 0 1px 2px rgba(28, 29, 25, 0.03)",
      },
    },
  },
  plugins: [],
};

