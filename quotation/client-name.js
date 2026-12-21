export const salutations = ['', 'Mr.', 'Mrs.', 'Ms.', 'Miss', 'Architect', 'Dr.', 'Prof.'];
export function clientName(client) {
  const name = String(client?.name || '').trim(), title = String(client?.salutation || '').trim();
  if (!title || name.toLowerCase().startsWith(title.toLowerCase() + ' ')) return name;
  return `${title} ${name}`.trim();
}
