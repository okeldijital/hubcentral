import { compileMDX } from "next-mdx-remote/rsc";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { articleMdxOptions } from "./mdx-render";
import { getReadingTime, getWordCount, segmentMdx, splitMdxAroundAd } from "./mdx";

const proseAndNoise = `
import { Callout } from "./components"

export const draft = true;

Visible sentence here.

\`npm install secret-package\`

\`\`\`ts
const hidden = "do not count these words at all";
\`\`\`

<Callout type="info" title="Attribute title is not prose">
This callout sentence counts.
</Callout>

Before <FAQ items={[{ question: "Hidden question text", answer: "Hidden answer text" }]} /> after words.

| Tool | Cost |
| --- | --- |
| ChatGPT | Free |
`;

describe("prose word count", () => {
  it("counts prose and excludes code, imports, exports, and JSX components", () => {
    const words = getWordCount(proseAndNoise);
    // Visible sentence here. This callout sentence counts. Before after words. Tool Cost ChatGPT Free
    expect(words).toBe(getWordCount(
      "Visible sentence here. This callout sentence counts. Before after words. Tool Cost ChatGPT Free"
    ));
    expect(getWordCount(proseAndNoise)).toBe(14);
  });

  it("does not count fenced or inline code", () => {
    expect(getWordCount("Hello world\n\n```js\nconst secret = 12345\n```\n\nMore words")).toBe(4);
    expect(getWordCount("Use `npm install foo` today")).toBe(2);
  });

  it("does not count a multiline import", () => {
    const source = `import {\n  Alpha\n} from "./alpha";\n\nCounted words only`;
    expect(getWordCount(source)).toBe(3);
  });

  it("keeps link text and drops the url", () => {
    expect(getWordCount("See [the guide](https://example.com/some/long/path) today")).toBe(4);
  });

  it("returns at least one minute", () => {
    expect(getReadingTime("Hi")).toBe(1);
    expect(getReadingTime("word ".repeat(201))).toBe(2);
  });
});

const standardTable = `Intro paragraph.\n\n| A | B |\n| --- | --- |\n| one | two |\n\nAfter table.`;

const faqWithBlankLine = `Intro paragraph.\n\n<FAQ items={[\n  { question: "First question", answer: "Alpha answer" },\n\n  { question: "Second question", answer: "Beta answer" }\n]} />\n\nClosing paragraph.`;

describe("MDX segmentation", () => {
  it("keeps a well-formed GFM table intact, which a blank-line split also does", () => {
    const naive = standardTable.split(/\n\n+/);
    const tableChunk = naive.find((chunk) => chunk.includes("| A |"));
    expect(tableChunk).toContain("| one | two |");
    expect(tableChunk).not.toMatch(/\n\n/);

    const segments = segmentMdx(standardTable);
    const table = segments.find((chunk) => chunk.includes("| A |"));
    expect(table).toBe("| A | B |\n| --- | --- |\n| one | two |");
  });

  it("keeps a FAQ component with an internal blank line in one segment", () => {
    const naive = faqWithBlankLine.split(/\n\n+/);
    expect(naive.some((chunk) => chunk.includes("<FAQ") && chunk.includes("]} />"))).toBe(false);

    const segments = segmentMdx(faqWithBlankLine);
    const faq = segments.find((chunk) => chunk.includes("<FAQ"));
    expect(faq).toContain("First question");
    expect(faq).toContain("Second question");
    expect(faq).toContain("]} />");
  });

  it("does not cut an ad slot through a table or a JSX block", () => {
    const filler = Array.from({ length: 40 }, () => "alpha beta gamma delta epsilon").join(" ");
    const source = `${filler}\n\n${standardTable}\n\n${faqWithBlankLine}`;
    const split = splitMdxAroundAd(source, 20);
    expect(split).not.toBeNull();
    const joined = `${split?.before}\n\n${split?.after}`;
    expect(joined).toContain("| one | two |");
    expect(joined).toContain("Second question");
    expect(split?.before.includes("| A |") && split.after.includes("| one | two |")).toBe(false);
    expect(split?.before.includes("<FAQ") && split.after.includes("]} />")).toBe(false);
  });

  it("leaves articles that already place MidArticleAd unsplit", () => {
    expect(splitMdxAroundAd("Lots of words.\n\n<MidArticleAd />\n\nMore words.")).toBeNull();
  });
});

function FaqStub({
  items = [],
}: {
  items?: { question: string; answer: string }[];
}) {
  return React.createElement(
    "section",
    { "aria-label": "Frequently Asked Questions" },
    items.map((item) =>
      React.createElement("details", { key: item.question }, React.createElement("summary", null, item.question))
    )
  );
}

const articleFixture = `# Tools

| Tool | Best for |
| --- | --- |
| Claude | Long form |

<FAQ items={[
  { question: "Can Google detect AI content?", answer: "Quality is what matters." }
]} />
`;

describe("MDX table and FAQ rendering", () => {
  it("renders a GFM table and FAQ items when article options are used", async () => {
    const { content } = await compileMDX({
      source: articleFixture,
      options: articleMdxOptions,
      components: { FAQ: FaqStub },
    });
    const html = renderToStaticMarkup(content);
    expect(html).toContain("<table");
    expect(html).toContain("<th");
    expect(html).toContain("Claude");
    expect(html).toContain("Can Google detect AI content?");
  });

  it("drops FAQ item expressions under the default blockJS behaviour", async () => {
    const { content } = await compileMDX({
      source: articleFixture,
      components: { FAQ: FaqStub },
    });
    const html = renderToStaticMarkup(content);
    expect(html).not.toContain("<table");
    expect(html).not.toContain("Can Google detect AI content?");
  });
});
