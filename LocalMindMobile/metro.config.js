const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');

/**
 * Metro configuration for LocalMind Mobile.
 */
const defaultConfig = getDefaultConfig(__dirname);

const config = {
  resolver: {
    // Block ONLY machine-generated Gradle/CMake output from the file watcher.
    // IMPORTANT: do NOT block a bare `build/` folder — `pretty-format/build/`
    // contains real JS source. Target Android/CMake output paths specifically:
    //   node_modules/<pkg>/android/build/...
    //   */build/intermediates/..., */build/generated/...
    blockList: [
      /.*\.cxx[/\\]+.*/,
      /.*\.gradle[/\\]+.*/,
      /.*[/\\]android[/\\]build[/\\].*/,
      /.*[/\\]build[/\\]intermediates[/\\].*/,
      /.*[/\\]build[/\\]generated[/\\].*/,
      /.*[/\\]build[/\\]cxx[/\\].*/,
      /.*[/\\]\.buckd[/\\].*/,
    ],
  },
  transformer: {
    getTransformOptions: async () => ({
      transform: {
        experimentalImportSupport: false,
        inlineRequires: true,
      },
    }),
  },
};

module.exports = mergeConfig(defaultConfig, config);
