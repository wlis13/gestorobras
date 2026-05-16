import * as FileSystem from 'expo-file-system/legacy';
import { Asset } from 'expo-asset';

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

export const loadTextAsset = async (moduleRef) => {
  const asset = isAssetMetadata(moduleRef)
    ? Asset.fromMetadata(moduleRef)
    : Asset.fromModule(moduleRef);

  await asset.downloadAsync();
  const uri = asset.localUri || asset.uri;
  return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 });
};
