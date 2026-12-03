import * as acorn from "acorn"
import {fromMarkdown} from "mdast-util-from-markdown"
import {mdxJsxFromMarkdown} from "mdast-util-mdx-jsx"
import {mdxJsx} from "micromark-extension-mdx-jsx"

// Markdown reads 4+ leading spaces as an indented code block, which swallows
// the multi-line JSX a `render()` template literal returns
const dedent = (markup) => markup.replace(/^[ \t]+/gm, "").trim()

export const toJsxNode = (markup) => {
  const tree = fromMarkdown(dedent(markup), {
    // acorn gives the {expression} attributes the estree MDX compiles
    extensions: [mdxJsx({acorn, addResult: true})],
    mdastExtensions: [mdxJsxFromMarkdown()],
  })
  const [jsxNode] = tree.children

  if (!jsxNode || jsxNode.type !== "mdxJsxFlowElement") {
    throw new Error("The markup is not a single JSX element")
  }

  // Its position points into the markup, not into the document
  delete jsxNode.position

  return jsxNode
}
