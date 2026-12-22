import type { CSSProperties } from 'react'
import { CodeEditor } from '@/components/ui/code-editor'

// Lines 7–11 of src/queue.ts
const excerpt = `
  /** Claim up to \`limit\` jobs that are due, skipping locked rows. */
  async claim(limit = 10): Promise<JobRecord[]> {
    const rows = await this.adapter.claim({ limit, now: new Date() })
    return rows.map((row) => ({ ...row, attempts: row.attempts + 1 }))
  }`.slice(1)

// A palette is a CSS rule, in any stylesheet of yours: comment, string, number, keyword, type, function, constant, text.
const css = `
@font-palette-values --queue-github-light {
  font-family: "Geist Mono Highlight";
  base-palette: 0;
  override-colors: 0 #59636e, 1 #0a3069, 2 #0550ae, 3 #cf222e, 4 #953800, 5 #8250df, 6 #0550ae, 7 #1f2328;
}
@font-palette-values --queue-github-dark {
  font-family: "Geist Mono Highlight";
  base-palette: 1;
  override-colors: 0 #9198a1, 1 #a5d6ff, 2 #79c0ff, 3 #ff7b72, 4 #ffa657, 5 #d2a8ff, 6 #79c0ff, 7 #f0f6fc;
}`

const themes: Record<string, CSSProperties> = {
  default: {},
  github: {
    '--bl-syntax-palette-light': '--queue-github-light',
    '--bl-syntax-palette-dark': '--queue-github-dark',
    '--bl-syntax-radius': '6px',
  } as CSSProperties,
  // One of the font's own themes (2 is Dracula), on a dark card in either appearance.
  midnight: {
    colorScheme: 'dark',
    '--bl-syntax-theme': '2',
    '--bl-syntax-surface': '#0f1226',
    '--bl-syntax-fg': '#d7dcff',
    '--bl-syntax-border': '#2a2f55',
    '--bl-syntax-header-bg': '#161a36',
    '--bl-syntax-line-number': '#4b5286',
    '--bl-syntax-highlight': 'rgba(255,121,198,.14)',
    '--bl-syntax-highlight-bar': '#ff79c6',
    '--foreground': '#d7dcff',
  } as CSSProperties,
}

export default function CustomTheme({
  variant = 'default',
}: {
  variant?: string
}) {
  // Set --bl-syntax-* on the block or on any ancestor (a page, a theme root).
  return (
    <div style={themes[variant]}>
      <style>{css}</style>
      <CodeEditor
        readOnly
        value={excerpt}
        language="ts"
        title="src/queue.ts"
        lineNumbers
        startLine={7}
        highlightLines={[9]}
      />
    </div>
  )
}
