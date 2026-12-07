import fs from "fs";
import path from "path";
import matter from "gray-matter";

import { isPublished } from "./date";

const blogDirectory = path.join(process.cwd(), "src/content/HubCentral Posts");

export interface PostFrontmatter {
  title: string;
  date: string;
  lastmod?: string;
  summary: string;
  description?: string;
  tags: string[];
  category?: string; // New field
  image?: string;
  author: string;
  draft?: boolean;
  published?: boolean; // New field
  featured?: boolean; // New field
}

export interface Post {
  slug: string;
  frontmatter: PostFrontmatter;
  content: string;
  readingTime: number; // Pre-computed
}

const WORD_PATTERN = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

interface JsxScan {
  depth: number;
  inTag: boolean;
  tagIsClose: boolean;
  inString: string | null;
  brace: number;
  escape: boolean;
  slash: boolean;
}

function freshScan(): JsxScan {
  return {
    depth: 0,
    inTag: false,
    tagIsClose: false,
    inString: null,
    brace: 0,
    escape: false,
    slash: false,
  };
}

/**
 * Advance a JSX scanner across `line`. Depth counts unclosed elements.
 * When `stopAtDepth` is set, stop once an element returns to that depth
 * (used to find the end of one element that may share a line with prose).
 * Returns how many characters were consumed.
 */
function feedJsx(scan: JsxScan, line: string, stopAtDepth?: number): number {
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (scan.escape) {
      scan.escape = false;
      continue;
    }
    if (scan.inString) {
      if (c === "\\") scan.escape = true;
      else if (c === scan.inString) scan.inString = null;
      continue;
    }
    if (scan.inTag) {
      if (c === '"' || c === "'" || c === "`") {
        scan.inString = c;
        scan.slash = false;
        continue;
      }
      if (c === "{") {
        scan.brace++;
        scan.slash = false;
        continue;
      }
      if (c === "}") {
        scan.brace = Math.max(0, scan.brace - 1);
        scan.slash = false;
        continue;
      }
      if (scan.brace === 0 && c === "/") {
        scan.slash = true;
        continue;
      }
      if (scan.brace === 0 && c === ">") {
        if (scan.tagIsClose || scan.slash) scan.depth = Math.max(0, scan.depth - 1);
        scan.inTag = false;
        scan.slash = false;
      } else if (!/\s/.test(c)) {
        scan.slash = false;
      }
      if (stopAtDepth !== undefined && !scan.inTag && scan.depth === stopAtDepth && i > 0) {
        return i + 1;
      }
      continue;
    }
    if (c === "<" && i + 1 < line.length && /[A-Za-z/]/.test(line[i + 1])) {
      const isClose = line[i + 1] === "/";
      let j = i + 1 + (isClose ? 1 : 0);
      const nameStart = j;
      while (j < line.length && /[\w.:-]/.test(line[j])) j++;
      if (j === nameStart) continue;
      scan.inTag = true;
      scan.tagIsClose = isClose;
      scan.brace = 0;
      scan.slash = false;
      scan.inString = null;
      if (!isClose) scan.depth += 1;
      i = j - 1;
    }
    if (stopAtDepth !== undefined && !scan.inTag && scan.depth === stopAtDepth && i > 0) {
      return i + 1;
    }
  }
  return line.length;
}

function isFenceOpen(line: string): string | null {
  const match = line.match(/^[ \t]{0,3}(```+|~~~+)/);
  return match ? match[1] : null;
}

function isTableLine(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith("|") && trimmed.includes("|", 1);
}

/**
 * Drop fenced code, inline code, import/export statements, and JSX/MDX
 * tags (including their attributes). Prose between an opening tag and its
 * matching close tag is kept. Self-closing components contribute nothing.
 */
export function extractProse(content: string): string {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const kept: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const fence = isFenceOpen(line);
    if (fence) {
      const marker = fence.slice(0, 3);
      i += 1;
      while (i < lines.length && !new RegExp(`^[ \\t]{0,3}${marker}`).test(lines[i])) i += 1;
      if (i < lines.length) i += 1;
      continue;
    }
    if (/^\s*(import|export)\b/.test(line)) {
      let statement = line;
      i += 1;
      while (i < lines.length && !/;\s*$/.test(statement) && !/\bfrom\s+['"][^'"]+['"]\s*;?\s*$/.test(statement)) {
        statement += `\n${lines[i]}`;
        i += 1;
        if (statement.length > 5000) break;
      }
      continue;
    }
    kept.push(line);
    i += 1;
  }

  let text = stripJsx(kept.join("\n"));
  text = text.replace(/`[^`\n]*`/g, " ");
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, " $1 ");
  text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, " $1 ");
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, "");
  text = text.replace(/^\s{0,3}>\s?/gm, "");
  text = text.replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, "");
  text = text.replace(/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/gm, " ");
  text = text.replace(/\|/g, " ");
  text = text.replace(/[*_~]/g, " ");
  return text;
}

function stripJsx(input: string): string {
  let out = "";
  let i = 0;
  while (i < input.length) {
    if (input.startsWith("{/*", i)) {
      const end = input.indexOf("*/}", i + 3);
      i = end === -1 ? input.length : end + 3;
      continue;
    }
    if (input[i] === "<" && i + 1 < input.length && /[A-Za-z]/.test(input[i + 1])) {
      const consumed = consumeElement(input, i);
      if (consumed.inner) out += stripJsx(consumed.inner);
      i = consumed.end;
      continue;
    }
    out += input[i];
    i += 1;
  }
  return out;
}

/** End index of the opening tag that begins at the start of `element`, or -1. */
function findTagEnd(element: string): number {
  if (element[0] !== "<") return -1;
  let i = 1;
  while (i < element.length && /[\w.:-]/.test(element[i])) i += 1;
  let inString: string | null = null;
  let brace = 0;
  let escape = false;
  for (; i < element.length; i++) {
    const c = element[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (inString) {
      if (c === "\\") escape = true;
      else if (c === inString) inString = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      inString = c;
      continue;
    }
    if (c === "{") {
      brace += 1;
      continue;
    }
    if (c === "}") {
      brace = Math.max(0, brace - 1);
      continue;
    }
    if (c === ">" && brace === 0) return i + 1;
  }
  return -1;
}

function consumeElement(input: string, start: number): { end: number; inner: string | null } {
  const scan = freshScan();
  const consumed = feedJsx(scan, input.slice(start), 0);
  const end = start + Math.max(consumed, 1);
  const element = input.slice(start, end);
  const openEnd = findTagEnd(element);
  if (openEnd < 0) return { end: start + 1, inner: null };
  if (/\/\s*>$/.test(element.slice(0, openEnd))) return { end, inner: null };
  const closeAt = element.lastIndexOf("</");
  const inner = closeAt > openEnd ? element.slice(openEnd, closeAt) : "";
  return { end, inner };
}

export function getWordCount(content: string): number {
  const prose = extractProse(content);
  const words = prose.match(WORD_PATTERN);
  return words ? words.length : 0;
}

export function getReadingTime(content: string): number {
  const words = getWordCount(content);
  // Average reading speed is ~238 words per minute, we use 200 for technical content
  const minutes = Math.ceil(words / 200);
  return minutes > 0 ? minutes : 1;
}

const MANUAL_AD = /<MidArticleAd\b|\{MidArticleAd\b/;

/**
 * Split an article so a mid-article ad can be inserted without cutting a
 * fenced block, a GFM table, or a JSX/MDX component.
 *
 * Hypothesis check: `content.split(/\\n\\n+/)` does NOT break a well-formed
 * GFM table or the current `<FAQ items={[...]} />` blocks, because neither
 * contains a blank line. Tables were rendering as paragraphs because GFM was
 * not enabled, and FAQ items were empty because next-mdx-remote strips JSX
 * expressions by default. A blank line inside either construct DOES break the
 * naive split, so the ad cut uses these segments instead.
 */
export function segmentMdx(content: string): string[] {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];
  let current: string[] = [];
  const scan = freshScan();
  let inFence: string | null = null;
  let inTable = false;

  const flush = () => {
    if (current.length === 0) return;
    blocks.push(current.join("\n"));
    current = [];
  };

  const nextNonEmptyIsTable = (index: number): boolean => {
    for (let j = index; j < lines.length; j++) {
      if (lines[j].trim() === "") continue;
      return isTableLine(lines[j]);
    }
    return false;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (inFence) {
      current.push(line);
      if (new RegExp(`^[ \\t]{0,3}${inFence.slice(0, 3)}`).test(line)) {
        inFence = null;
        flush();
      }
      continue;
    }

    const insideJsx = scan.depth > 0 || scan.inTag;
    if (insideJsx) {
      current.push(line);
      feedJsx(scan, line);
      if (scan.depth === 0 && !scan.inTag) flush();
      continue;
    }

    const fence = isFenceOpen(line);
    if (fence) {
      flush();
      inTable = false;
      current.push(line);
      const sameLineClose = line.trim().length > fence.length && line.trim().endsWith(fence.slice(0, 3));
      if (sameLineClose) flush();
      else inFence = fence;
      continue;
    }

    if (inTable) {
      if (isTableLine(line) || (line.trim() === "" && nextNonEmptyIsTable(i + 1))) {
        current.push(line);
        continue;
      }
      flush();
      inTable = false;
    }

    if (line.trim() === "") {
      flush();
      continue;
    }

    if (isTableLine(line)) {
      flush();
      inTable = true;
      current.push(line);
      continue;
    }

    const beforeDepth = scan.depth;
    const beforeTag = scan.inTag;
    feedJsx(scan, line);
    const opened = scan.depth > beforeDepth || scan.inTag || (beforeTag === false && scan.depth !== beforeDepth);
    if ((scan.depth > 0 || scan.inTag) && current.length > 0 && opened) {
      flush();
    }
    current.push(line);
    if (scan.depth === 0 && !scan.inTag && opened && beforeDepth === 0) {
      // A single-line component stays with the paragraph it shares, and is
      // its own block when it occupies the line. Flush only when the line is
      // nothing but the component, so a following paragraph can split.
      if (/^\s*<[A-Za-z][\s\S]*>\s*$/.test(line)) flush();
    }
  }
  flush();
  return blocks.filter((block) => block.trim().length > 0);
}

export function splitMdxAroundAd(
  content: string,
  minWords = 300
): { before: string; after: string } | null {
  if (MANUAL_AD.test(content)) return null;
  const blocks = segmentMdx(content);
  if (blocks.length < 3) return null;

  let words = 0;
  let cut = -1;
  for (let i = 0; i < blocks.length; i++) {
    words += getWordCount(blocks[i]);
    if (words >= minWords && i < blocks.length - 2) {
      cut = i + 1;
      break;
    }
  }
  if (cut < 0) return null;
  return {
    before: blocks.slice(0, cut).join("\n\n"),
    after: blocks.slice(cut).join("\n\n"),
  };
}

export function getPostSlugs(): string[] {
  if (!fs.existsSync(blogDirectory)) {
    return [];
  }
  return fs
    .readdirSync(blogDirectory)
    .filter((file) => file.endsWith(".mdx"))
    .map((file) => file.replace(/\.mdx$/, ""));
}

export function getPostBySlug(slug: string): Post | null {
  const realSlug = slug.replace(/\.mdx$/, "");
  const fullPath = path.join(blogDirectory, `${realSlug}.mdx`);

  if (!fs.existsSync(fullPath)) {
    return null;
  }

  const fileContents = fs.readFileSync(fullPath, "utf8");
  const { data, content } = matter(fileContents);

  return {
    slug: realSlug,
    frontmatter: data as PostFrontmatter,
    content,
    readingTime: getReadingTime(content)
  };
}

export function getAllPosts(): Post[] {
  const slugs = getPostSlugs();
  const posts = slugs
    .map((slug) => getPostBySlug(slug))
    .filter((post): post is Post => 
      post !== null && 
      post.frontmatter && 
      !post.frontmatter.draft &&
      isPublished(post.frontmatter.date, post.frontmatter.published)
    )
    .sort((a, b) => (new Date(b.frontmatter.date).getTime() - new Date(a.frontmatter.date).getTime()));

  return posts;
}

export function getPostsByTag(tag: string): Post[] {
  const allPosts = getAllPosts();
  return allPosts.filter((post) =>
    post.frontmatter.tags?.map((t) => t.toLowerCase()).includes(tag.toLowerCase())
  );
}

export function getPostsByCategory(categorySlug: string): Post[] {
  const allPosts = getAllPosts();
  return allPosts.filter((post) => {
    // either matches category field exactly, or matches one of the tags
    if (post.frontmatter.category?.toLowerCase() === categorySlug.replace(/-/g, " ")) return true;
    return post.frontmatter.tags?.some(t => t.toLowerCase() === categorySlug.replace(/-/g, " "));
  });
}

export function getAllTags(): Record<string, number> {
  const posts = getAllPosts();
  const tags: Record<string, number> = {};

  posts.forEach((post) => {
    post.frontmatter.tags?.forEach((tag) => {
      const normalizedTag = tag.toLowerCase();
      tags[normalizedTag] = (tags[normalizedTag] || 0) + 1;
    });
  });

  return tags;
}

export function getAllCategories(): Record<string, number> {
  const posts = getAllPosts();
  const categories: Record<string, number> = {};

  posts.forEach((post) => {
    // If it has explicit category, count it
    if (post.frontmatter.category) {
      const category = post.frontmatter.category.toLowerCase();
      categories[category] = (categories[category] || 0) + 1;
    } else {
      // Otherwise use the first tag as category
      const firstTag = post.frontmatter.tags?.[0]?.toLowerCase();
      if (firstTag) {
        categories[firstTag] = (categories[firstTag] || 0) + 1;
      }
    }
  });

  return categories;
}

export function formatDate(date: string): string {
  return new Date(date).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}