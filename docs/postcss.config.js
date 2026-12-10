module.exports = {
  plugins: {
    'postcss-import': {},
    '@tailwindcss/postcss': {},
    'postcss-custom-media': {},
    [require.resolve('./scripts/postcss-autoprefix-selected.cjs')]: {},
  },
};
