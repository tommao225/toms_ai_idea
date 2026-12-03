const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

export function excerpt(value: string | undefined, length = 72): string {
  if (!value) return '';
  const clean = value.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  return clean.length > length ? `${clean.slice(0, length)}…` : clean;
}

export function paragraphs(value: string | undefined): string {
  if (!value) return '';
  return value
    .split(/\n{2,}/)
    .map((part) => `<p>${escapeHtml(part).replace(/\n/g, '<br />')}</p>`)
    .join('');
}

export function asset(path: string): string {
  return `${import.meta.env.BASE_URL}assets/${path.replace(/^\/+/, '')}`;
}

export function seal(text: string, className = ''): string {
  const label = [...text].slice(0, 2).join('');
  return `<span class="seal ${className}" aria-hidden="true">${escapeHtml(label)}</span>`;
}

export function verticalChars(text: string): string {
  return [...text].map((char) => `<span>${escapeHtml(char)}</span>`).join('');
}

export function stat(value: number | string, label: string): string {
  return `<span class="stat"><strong>${escapeHtml(String(value))}</strong><span>${escapeHtml(label)}</span></span>`;
}

export function kindClass(kind: string): string {
  return `kind-${kind}`;
}

export function roman(index: number): string {
  return ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'][index - 1] ?? String(index);
}
