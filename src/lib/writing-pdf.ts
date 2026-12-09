import pdfMake from "pdfmake/build/pdfmake";
import pdfFonts from "pdfmake/build/vfs_fonts";
import type { Content, ContentText, Style } from "pdfmake/interfaces";
import { sanitizeHtml } from "./html";

const blockTags = new Set([
  "P",
  "DIV",
  "H1",
  "H2",
  "H3",
  "BLOCKQUOTE",
  "OL",
  "UL",
  "LI",
]);
const inlineStyles: Record<string, Style> = {
  B: { bold: true },
  STRONG: { bold: true },
  I: { italics: true },
  EM: { italics: true },
  U: { decoration: "underline" },
};

function inline(node: Node, style: Style = {}): ContentText[] {
  if (node.nodeType === Node.TEXT_NODE)
    return [{ ...style, text: node.textContent ?? "" }];
  if (!(node instanceof Element)) return [];
  if (node.tagName === "BR") return [{ ...style, text: "\n" }];
  const nested = { ...style, ...inlineStyles[node.tagName] };
  return Array.from(node.childNodes).flatMap((child) => inline(child, nested));
}

function blocks(parent: ParentNode, indented: boolean): Content[] {
  const output: Content[] = [];
  let pending: ContentText[] = [];
  function paragraph(text: ContentText[]) {
    return {
      text,
      style: "paragraph",
      leadingIndent:
        indented && text.some((part) => String(part.text).trim()) ? 22 : 0,
    } satisfies ContentText;
  }
  function flush() {
    if (pending.some((part) => String(part.text).trim() || part.text === "\n"))
      output.push(paragraph(pending));
    pending = [];
  }

  for (const node of parent.childNodes) {
    if (!(node instanceof Element) || !blockTags.has(node.tagName)) {
      pending.push(...inline(node));
      continue;
    }
    flush();
    switch (node.tagName) {
      case "H1":
      case "H2":
      case "H3":
        output.push({
          text: inline(node),
          style: node.tagName.toLowerCase(),
          headlineLevel: Number(node.tagName.slice(1)),
        });
        break;
      case "BLOCKQUOTE":
        output.push({ stack: blocks(node, false), style: "quote" });
        break;
      case "OL":
      case "UL": {
        const items = Array.from(node.children)
          .filter((child) => child.tagName === "LI")
          .map((child) => ({ stack: blocks(child, false) }));
        if (items.length)
          output.push(
            node.tagName === "OL"
              ? { ol: items, style: "list" }
              : { ul: items, style: "list" },
          );
        break;
      }
      default:
        if (
          Array.from(node.children).some((child) =>
            blockTags.has(child.tagName),
          )
        ) {
          output.push(...blocks(node, indented));
        } else {
          output.push(paragraph(inline(node)));
        }
    }
  }
  flush();
  return output;
}

export async function downloadWritingPdf({
  title,
  html,
  bookTitle,
  indent,
}: {
  title: string;
  html: string;
  bookTitle?: string;
  indent: boolean;
}) {
  const chapterTitle = title.trim() || "Sem título";
  const document = new DOMParser().parseFromString(
    sanitizeHtml(html),
    "text/html",
  );
  const body = blocks(document.body, indent);
  const fileName =
    chapterTitle
      .replace(/[<>:"/\\|?*\p{Cc}]/gu, "_")
      .slice(0, 120)
      .replace(/[ .]+$/, "") || "capitulo";
  const book = bookTitle?.trim();

  pdfMake.addVirtualFileSystem(pdfFonts);
  await pdfMake
    .createPdf({
      pageSize: "A4",
      pageMargins: [56, 56, 56, 58],
      info: { title: chapterTitle },
      defaultStyle: { fontSize: 11.5, lineHeight: 1.4, color: "#25222a" },
      footer: (page, total) => ({
        text: `${page} / ${total}`,
        alignment: "center",
        color: "#625b68",
        fontSize: 9,
        margin: [0, 15, 0, 0],
      }),
      content: [
        ...(book && book !== chapterTitle
          ? [{ text: book, style: "book" }]
          : []),
        { text: chapterTitle, style: "title", headlineLevel: 1 },
        ...body,
      ],
      styles: {
        book: {
          alignment: "center",
          fontSize: 10,
          lineHeight: 1.1,
          color: "#625b68",
          margin: [0, 0, 0, 6],
        },
        title: {
          alignment: "center",
          fontSize: 24,
          lineHeight: 1.08,
          bold: true,
          color: "#3b273b",
          margin: [0, 0, 0, 8],
        },
        paragraph: { margin: [0, 0, 0, 8] },
        h1: { fontSize: 17, bold: true, margin: [0, 12, 0, 7] },
        h2: { fontSize: 14, bold: true, margin: [0, 10, 0, 6] },
        h3: { fontSize: 12, bold: true, margin: [0, 8, 0, 5] },
        quote: { italics: true, color: "#554759", margin: [22, 4, 12, 5] },
        list: { margin: [10, 0, 0, 5] },
      },
      pageBreakBefore: (node, context) =>
        Boolean(
          node.headlineLevel &&
          context.getFollowingNodesOnPage().length === 0 &&
          context.getNodesOnNextPage().length > 0,
        ),
    })
    .download(fileName + ".pdf");
}
