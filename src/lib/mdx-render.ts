import remarkGfm from "remark-gfm";

interface HastNode {
  type?: string;
  tagName?: string;
  properties?: { className?: string[] };
  children?: HastNode[];
}

/** Keep wide GFM tables scrollable on a 390px screen without turning the table into a block. */
function rehypeWrapTables() {
  return (tree: HastNode) => {
    const walk = (node: HastNode) => {
      const children = node.children;
      if (!children) return;
      for (let index = 0; index < children.length; index++) {
        const child = children[index];
        if (child.type === "element" && child.tagName === "table") {
          children[index] = {
            type: "element",
            tagName: "div",
            properties: { className: ["table-scroll"] },
            children: [child],
          };
          continue;
        }
        walk(child);
      }
    };
    walk(tree);
  };
}

/**
 * Shared MDX compile options for article bodies.
 *
 * `blockJS: false` keeps JSX attribute expressions such as
 * `<FAQ items={[...]} />`. next-mdx-remote defaults `blockJS` to true, which
 * deletes those expressions and renders an empty FAQ. `blockDangerousJS`
 * stays on, so eval, Function, process, and similar calls still fail closed.
 *
 * `remark-gfm` turns pipe tables into HTML tables. Without it, a well-formed
 * GFM table survives the blank-line ad split as one paragraph of pipe text.
 */
export const articleMdxOptions = {
  blockJS: false,
  blockDangerousJS: true,
  mdxOptions: {
    remarkPlugins: [remarkGfm],
    rehypePlugins: [rehypeWrapTables],
  },
};
