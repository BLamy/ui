// @vitest-environment happy-dom
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { mount } from "../__fixtures__/dom"
import { MarkdownContent } from "./DocsRenderer"
import { HighlightedCode } from "./HighlightedCode"
import { FALLBACK_MAX_LENGTH, FONT_MAX_LINE_LENGTH, fallbackSpans, fontHighlighter } from "@brett_lamy/ui/lib/syntax-lexer"

const TS = 'import { useState } from "react"\n// the count\nexport const count: number = 42\nfunction App() { return useState(count) }'

describe("HighlightedCode", () => {
  it("renders the text as it is and leaves the colors to the code font, on a server too", () => {
    expect(renderToStaticMarkup(<HighlightedCode code={"SELECT id\nFROM users"} language="sql" />))
      .toBe('<code data-highlighter="font"><span>SELECT id\nFROM users</span></code>')
  })

  it("numbers lines beside the code, not in it", async () => {
    const view = await mount(<pre><HighlightedCode code={"/* one\ntwo */\nconst x = 1"} language="js" lineNumbers /></pre>)
    const lines = [...view.host.querySelectorAll(".docs-code-line")]
    expect(lines.map((line) => line.lastElementChild!.innerHTML)).toEqual(["/* one", "two */", "const x = 1"])
    expect(lines.map((line) => line.querySelector("[data-code-aside]")!.textContent)).toEqual(["1", "2", "3"])
    await view.unmount()
  })

  it("draws long code in blocks the browser can skip, with every character there", async () => {
    const code = Array.from({ length: 95 }, (_, i) => (i % 7 ? `line ${i}` : "")).join("\n")
    const view = await mount(<pre><HighlightedCode code={code} language="ts" /></pre>)
    const chunks = [...view.host.querySelectorAll<HTMLElement>(".bl-code-chunk")]
    expect(chunks).toHaveLength(10)
    expect(view.host.querySelector("code")!.textContent).toBe(code)
    expect(chunks.at(-1)!.getAttribute("style")).toContain("5 * 1lh")
    await view.unmount()
  })

  it("leaves plain-text fences, and lines too long for the font, plain", () => {
    for (const [code, language] of [["just words 42", "text"], [`a\n${"x".repeat(FONT_MAX_LINE_LENGTH + 1)}\nb`, "js"]] as const) {
      expect(renderToStaticMarkup(<HighlightedCode code={code} language={language} />)).toContain('data-highlighter="none"')
    }
    expect(fontHighlighter("just words", " Text ")).toBe("none")
    expect(fontHighlighter("x\n".repeat(FONT_MAX_LINE_LENGTH), "js")).toBe("font")
    expect(fontHighlighter("x".repeat(FONT_MAX_LINE_LENGTH), "js")).toBe("font")
  })

  it("highlights markdown code fences end to end", async () => {
    const view = await mount(<MarkdownContent markdown={"```python\ndef run(n: int) -> None:\n    return None  # done\n```"} />)
    const code = view.host.querySelector(".docs-code pre code")!
    expect(code.getAttribute("data-highlighter")).toBe("font")
    expect(code.textContent).toBe("def run(n: int) -> None:\n    return None  # done")
    await view.unmount()
  })
})

/** `type:text` for each span the fallback finds. */
const lex = (code: string, language: string | null) => fallbackSpans(code, language).map((s) => `${s.type}:${code.slice(s.start, s.end)}`)

describe("fallbackSpans", () => {
  it("returns sorted, non-overlapping spans (touching spans of one type merge)", () => {
    for (const [code, language] of [[TS, "tsx"], ["a { color: red }", "css"], ["<p>x</p>", "html"], ["# x\n```js\nlet a\n```", "md"]] as const) {
      const spans = fallbackSpans(code, language)
      spans.forEach((s, i) => {
        expect(s.end).toBeGreaterThan(s.start)
        if (i) expect(s.start).toBeGreaterThanOrEqual(spans[i - 1]!.end)
      })
    }
  })

  it("json: keys, strings, numbers, constants and punctuation", () => {
    expect(lex('{"name": "docstream", "n": -2.5, "ok": true, "x": null}', "json")).toEqual([
      "operator:{", 'keyword:"name"', "operator::", 'string:"docstream"', "operator:,", 'keyword:"n"', "operator::", "number:-2.5",
      "operator:,", 'keyword:"ok"', "operator::", "constant:true", "operator:,", 'keyword:"x"', "operator::", "constant:null", "operator:}",
    ])
  })

  it("css: at-rules, selectors, pseudo-classes, properties, values, functions and comments", () => {
    const out = lex("/* c */\n@media (min-width: 600px) {\n  .card:hover, #main { color: #fff; margin: 0 auto; background: var(--x) !important; }\n}", "css")
    expect(out).toEqual(expect.arrayContaining([
      "comment:/* c */", "keyword:@media", "number:600px", "type:.card", "keyword::hover", "type:#main", "type:color", "number:#fff",
      "type:margin", "number:0", "function:var", "constant:--x", "keyword:!important",
    ]))
    expect(out).not.toContain("keyword:auto")
  })

  it("html: tags, attributes, values, entities, comments, and script and style bodies", () => {
    expect(lex('<!-- hi -->\n<div class="a">A &amp; B</div><script>const x = 1</script>', "html")).toEqual([
      "comment:<!-- hi -->", "operator:<", "keyword:div", "type:class", "operator:=", 'string:"a"', "operator:>", "constant:&amp;",
      "operator:</", "keyword:div", "operator:><", "keyword:script", "operator:>", "keyword:const", "operator:=", "number:1",
      "operator:</", "keyword:script", "operator:>",
    ])
  })

  it("bash: comments, prompts, commands, keywords, strings and variables", () => {
    expect(lex('# install\n$ npm install docstream && echo "done $HOME"\nexport NODE_ENV=production\nif [ -f x ]; then cat x | grep -v y; fi', "bash")).toEqual([
      "comment:# install", "operator:$", "function:npm", "operator:&&", "function:echo", 'string:"done $HOME"', "keyword:export",
      "constant:NODE_ENV", "operator:=", "keyword:if", "operator:[", "operator:];", "keyword:then", "function:cat", "operator:|",
      "function:grep", "operator:;", "keyword:fi",
    ])
  })

  it("python: decorators, classes, defs, docstrings, constants and comments", () => {
    expect(lex('@dataclass\nclass Foo(Base):\n    """Doc."""\n    def run(self) -> None:  # go\n        return 3', "python")).toEqual([
      "function:@dataclass", "keyword:class", "type:Foo", "operator:(", "type:Base", "operator:):", 'string:"""Doc."""', "keyword:def",
      "function:run", "operator:(", "constant:self", "operator:)", "operator:->", "constant:None", "operator::", "comment:# go",
      "keyword:return", "number:3",
    ])
  })

  it("sql: keywords in any case, tables, types, functions, strings and comments", () => {
    expect(lex("-- top\nselect count(*) from users where name = 'bob''s';\nCREATE TABLE t (id INTEGER NOT NULL);", "sql")).toEqual([
      "comment:-- top", "keyword:select", "function:count", "operator:(*)", "keyword:from", "type:users", "keyword:where", "operator:=",
      "string:'bob''s'", "operator:;", "keyword:CREATE", "keyword:TABLE", "type:t", "operator:(", "type:INTEGER", "keyword:NOT",
      "constant:NULL", "operator:);",
    ])
  })

  it("markdown: headings, emphasis, code, links, list markers, and fences in their own language", () => {
    expect(lex("# Title\n\nSome **bold** and `code` and [a link](https://x.dev).\n- item\n```ts\nconst a = 1\n```", "md")).toEqual([
      "keyword:# Title", "constant:**bold**", "string:`code`", "operator:[", "function:](https://x.dev)", "operator:-", "comment:```ts",
      "keyword:const", "operator:=", "number:1", "comment:```",
    ])
  })

  it("other languages get the C-family default; plain text and huge sources get nothing", () => {
    expect(lex('fn main() { let x = 5; println!("{}", x); }', "rust")).toEqual(expect.arrayContaining(["keyword:fn", "function:main", "keyword:let", "number:5", 'string:"{}"']))
    expect(lex("const a = 1", null)).toEqual(["keyword:const", "operator:=", "number:1"])
    expect(lex("const a = 1", "text")).toEqual([])
    expect(fallbackSpans("x".repeat(FALLBACK_MAX_LENGTH + 1), "ts")).toEqual([])
  })
})
