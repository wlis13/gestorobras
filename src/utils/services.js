import { generateId } from './helpers';

const toText = (value) => (value ?? '').toString().trim();

export const normalizeServiceItems = (services, fallbackDescription = '') => {
  const source = Array.isArray(services) ? services : [];
  const normalized = source
    .map((service) => {
      const title = toText(service?.title ?? service?.description ?? service?.text ?? service);
      if (!title) return null;

      return {
        id: toText(service?.id) || generateId(),
        title,
        completed: Boolean(service?.completed),
        createdAt: service?.createdAt || new Date().toISOString(),
        updatedAt: service?.updatedAt || new Date().toISOString(),
      };
    })
    .filter(Boolean);

  if (normalized.length > 0) return normalized;

  const legacyDescription = toText(fallbackDescription);
  if (!legacyDescription) return [];

  return legacyDescription
    .split(/\r?\n/)
    .map((line) => toText(line.replace(/^[-*]\s*/, '')))
    .filter(Boolean)
    .map((title) => ({
      id: generateId(),
      title,
      completed: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));
};

export const servicesToDescription = (services) => (
  normalizeServiceItems(services)
    .map((service) => service.title)
    .join('\n')
);

export const getServicesProgress = (services) => {
  const normalized = normalizeServiceItems(services);
  const total = normalized.length;
  const completed = normalized.filter((service) => service.completed).length;

  return {
    total,
    completed,
    percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
  };
};
