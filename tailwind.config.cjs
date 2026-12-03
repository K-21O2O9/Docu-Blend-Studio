/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./public/index.html'],
  theme: { extend: {} },
  plugins: [],
  // Keep the application's always-used structural states even where a class is
  // only toggled dynamically by JavaScript rather than present in initial markup.
  safelist: [
    'hidden', 'block', 'flex', 'inline-flex', 'grid', 'flex-col', 'flex-row',
    'items-center', 'items-start', 'justify-center', 'justify-between',
    'w-full', 'h-full', 'min-w-0', 'min-h-0', 'overflow-hidden', 'overflow-auto'
  ]
};
