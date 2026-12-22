import type { CSSProperties } from "react"
import { CODE_CHUNK_FROM, CODE_CHUNK_LINES, fontHighlighter } from "@brett_lamy/ui/lib/syntax-lexer"

/* Code is colored by its font, Geist Mono Highlight (../code-font.css), so this renders the text and nothing else: the same on a
   server, in every browser, for any language, with no script. `data-highlighter` on the <code> says which: "font", or "none" for a
   plain-text language or a line too long for the font.

   Long code is drawn in blocks of a few lines that the browser skips while they're off screen, since shaping a line is what
   costs. The text is still all there, for find, selection and copying. */

export function HighlightedCode({ code, language, lineNumbers = false }: {
  code: string
  language: string | null
  lineNumbers?: boolean
}) {
  const lines = code.split("\n")
  const highlighter = fontHighlighter(code, language)
  // The text of [from, to), each line with the line break after it, but for the code's last.
  const text = (from: number, to: number) => lines.slice(from, to).join("\n") + (to < lines.length ? "\n" : "")
  const draw = (from: number, to: number) => lineNumbers
    ? lines.slice(from, to).map((line, i) => (
        <span key={from + i} className="docs-code-line">
          <span className="docs-code-lineno" data-code-aside="">{from + i + 1}</span>
          <span>{line}</span>
        </span>
      ))
    : text(from, to)

  if (lines.length <= CODE_CHUNK_FROM) {
    return <code data-highlighter={highlighter}>{lineNumbers ? draw(0, lines.length) : <span>{draw(0, lines.length)}</span>}</code>
  }
  // A skipped block has no width of its own: each says the longest line's, so the scroll width doesn't jump.
  const longest = lines.reduce((n, line) => Math.max(n, line.length), 0)
  const starts = Array.from({ length: Math.ceil(lines.length / CODE_CHUNK_LINES) }, (_, i) => i * CODE_CHUNK_LINES)
  return (
    <code data-highlighter={highlighter}>
      {starts.map((from) => {
        const to = Math.min(lines.length, from + CODE_CHUNK_LINES)
        const style: CSSProperties = { containIntrinsicBlockSize: `auto calc(${to - from} * 1lh)`, containIntrinsicInlineSize: `${longest}ch` }
        return <span key={from} className="bl-code-chunk" style={style}>{draw(from, to)}</span>
      })}
    </code>
  )
}
