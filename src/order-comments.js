export const commentLimit = 1200;

export function commentText(value) {
  const text = String(value ?? '').trim();
  if (text.length > commentLimit) throw new Error('Сократите комментарий до ' + commentLimit + ' символов.');
  return text;
}

export function initialOrderComment(value, author, now = new Date()) {
  const text = commentText(value);
  if (!text) return {};
  return { notes: [{
    id: 'placement', author: author.id, name: author.role === 'admin' ? 'Флорсток' : author.name,
    text, at: now.toISOString(),
  }] };
}
