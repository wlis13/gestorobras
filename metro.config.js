const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const textAssetExts = ['html', 'css'];

config.resolver.sourceExts = config.resolver.sourceExts.filter(
  (ext) => !textAssetExts.includes(ext)
);

config.resolver.assetExts = Array.from(
  new Set([...config.resolver.assetExts, ...textAssetExts])
);

module.exports = config;
