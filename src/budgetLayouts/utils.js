import * as FileSystem from 'expo-file-system/legacy';
import { Asset } from 'expo-asset';
import { Platform } from 'react-native';

export const clean = (value) => String(value ?? '').trim();

const MONTHS_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export const currentYear = () => String(new Date().getFullYear());

export const todayPT = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')} de ${MONTHS_PT[d.getMonth()]} de ${d.getFullYear()}`;
};

export const formatBudgetNumber = (numero, ano) => {
  const number = clean(numero).replace(/\D/g, '');
  return `${number ? number.padStart(3, '0') : '___'}/${clean(ano) || currentYear()}`;
};

export const formatCurrency = (value) => {
  const text = clean(value);
  if (!text) return '-';
  return text.includes('€') ? text : `${text} €`;
};

export const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

export const nl2br = (value) => escapeHtml(value).replace(/\n/g, '<br>');

const isAssetMetadata = (value) =>
  value &&
  typeof value === 'object' &&
  typeof value.hash === 'string' &&
  typeof value.name === 'string' &&
  typeof value.type === 'string';

const createAsset = (moduleRef) =>
  isAssetMetadata(moduleRef)
    ? Asset.fromMetadata(moduleRef)
    : Asset.fromModule(moduleRef);

const isReadableFileSystemUri = (uri) =>
  typeof uri === 'string' && /^(file|content):\/\//i.test(uri);

const getReadableAssetUri = async (moduleRef) => {
  const asset = createAsset(moduleRef);

  await asset.downloadAsync();
  const uri = asset.localUri || asset.uri;

  if (isReadableFileSystemUri(uri)) {
    return uri;
  }

  if (Platform.OS === 'android' && uri) {
    const androidResourceAsset = new Asset({
      name: asset.name,
      type: asset.type,
      hash: null,
      uri,
      width: asset.width,
      height: asset.height,
    });

    await androidResourceAsset.downloadAsync();
    const localUri = androidResourceAsset.localUri || androidResourceAsset.uri;

    if (isReadableFileSystemUri(localUri)) {
      return localUri;
    }
  }

  return uri;
};

export const loadTextAsset = async (moduleRef) => {
  const uri = await getReadableAssetUri(moduleRef);
  return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 });
};

export const loadAssetAsDataUri = async (moduleRef, mimeType = 'application/octet-stream') => {
  const uri = await getReadableAssetUri(moduleRef);
  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  return `data:${mimeType};base64,${base64}`;
};
