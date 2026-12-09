import DOMPurify from "dompurify";
import { marked } from "marked";

marked.setOptions({ gfm: true, breaks: true });

/** Basit Markdown → güvenli HTML (başlık, kalın, liste, kod, bağlantı...) */
export function renderMarkdown(src: string): string {
  const html = marked.parse(src ?? "", { async: false }) as string;
  return DOMPurify.sanitize(html, { ADD_ATTR: ["target"] }).replace(
    /<a /g,
    '<a target="_blank" rel="noopener noreferrer" ',
  );
}
