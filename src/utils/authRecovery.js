export function parseAuthParamsFromUrl(rawUrl) {
  const url = (rawUrl ?? '').trim();
  if (!url) return {};

  const fragments = [];
  const queryIdx = url.indexOf('?');
  const hashIdx = url.indexOf('#');

  if (queryIdx !== -1) {
    const queryEnd = hashIdx !== -1 && hashIdx > queryIdx ? hashIdx : url.length;
    fragments.push(url.slice(queryIdx + 1, queryEnd));
  }

  if (hashIdx !== -1) {
    fragments.push(url.slice(hashIdx + 1));
  }

  return fragments.reduce((params, fragment) => {
    fragment.split('&').forEach((pair) => {
      const eqIdx = pair.indexOf('=');
      if (eqIdx === -1) return;

      try {
        const key = decodeURIComponent(pair.slice(0, eqIdx));
        const value = decodeURIComponent(pair.slice(eqIdx + 1));
        if (key) params[key] = value;
      } catch {
        // Ignore malformed URL parts and keep parsing the rest.
      }
    });

    return params;
  }, {});
}
