module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // Path aliases (mirrors tsconfig "paths"). Requires
      // `babel-plugin-module-resolver` (added in devDependencies).
      [
        'module-resolver',
        {
          root: ['./'],
          alias: {
            '@': './src',
            '@apm/shared': '../shared/src/index.ts',
          },
          extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'],
        },
      ],
      // Reanimated's plugin must be listed LAST.
      'react-native-reanimated/plugin',
    ],
  };
};
