import { marked } from "marked";
import DOMPurify from "dompurify";

// Markdown to sanitized HTML for dangerouslySetInnerHTML.
export const md = (text) => ({ __html: DOMPurify.sanitize(marked.parse(text || "")) });
