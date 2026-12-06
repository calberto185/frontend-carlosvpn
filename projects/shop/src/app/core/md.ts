// Markdown mínimo para los textos legales: # / ## títulos, "- " listas, **negrita**, [texto](https://…) y enlaces sueltos.
// Todo se escapa antes de dar formato (el texto viene del panel, pero nunca se confía en HTML).
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (s: string) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a class="link" href="$2" target="_blank" rel="noopener">$1</a>')
  .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a class="link" href="$2" target="_blank" rel="noopener">$2</a>');
export function md(src: string): string {
  const out: string[] = []; let list: string[] | null = null, para: string[] = [];
  const flush = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; } };
  for (const raw of String(src || '').split('\n')) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) { flush(); out.push(`<h${h[1].length + 1}>${inline(h[2])}</h${h[1].length + 1}>`); continue; }
    if (/^[-*]\s+/.test(line)) { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } (list ||= []).push(`<li>${inline(line.replace(/^[-*]\s+/, ''))}</li>`); continue; }
    if (list) flush();
    para.push(line);
  }
  flush();
  return out.join('\n');
}
