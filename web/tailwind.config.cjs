/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./index.html"
  ],
  theme: {
    extend: {
      // VS Code theme colours, through the bridge in src/index.css.
      // Use as bg-vs-*, text-vs-*, border-vs-*. Opacity modifiers (/50) don't work on these.
      colors: {
        vs: {
          bg: "var(--bg)",
          fg: "var(--fg)",
          muted: "var(--muted)",
          border: "var(--border)",
          "widget-border": "var(--widget-border)",
          widget: "var(--panel-bg)",
          header: "var(--header-bg)",
          code: "var(--code-bg)",
          hover: "var(--hover-bg)",
          link: "var(--link)",
          error: "var(--error)",
          warning: "var(--warning)",
          info: "var(--info)",
          passed: "var(--success)",
          failed: "var(--danger)",
          easy: "var(--easy)",
          medium: "var(--medium)",
          hard: "var(--hard)",
          "badge-bg": "var(--badge-bg)",
          "badge-fg": "var(--badge-fg)",
          "tab-active": "var(--tab-active-fg)",
          "tab-inactive": "var(--tab-inactive-fg)",
          "tab-border": "var(--tab-active-border)",
          focus: "var(--focus)",
        },
      },
    },
  },
  plugins: [],
}
