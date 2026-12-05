// A folder can live on Drive, another web server, or at a path on this site.
export function productResourceUrl(value) {
  if (typeof value !== 'string') return '';
  const address = value.trim();
  if (!address || /[\\\u0000-\u001f\u007f]/.test(address)) return '';
  if (address.startsWith('/') && !address.startsWith('//')) return address;
  if (!/^https?:\/\//i.test(address)) return '';
  try {
    const url = new URL(address);
    return url.username || url.password ? '' : url.href;
  } catch {
    return '';
  }
}

export function productResources(photo, collection) {
  const photoUrl = productResourceUrl(photo);
  const collectionUrl = productResourceUrl(collection);
  return { ...(photoUrl && { photoUrl }), ...(collectionUrl && { collectionUrl }) };
}
