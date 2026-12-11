import { useEditorState, type Editor } from '@tiptap/react'

type Block = 'p' | 'h1' | 'h2' | 'h3'

/** Formatting toolbar; `useEditorState` re-renders it only when the active marks change. */
export function Toolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      quote: e.isActive('blockquote'),
      block: (e.isActive('heading', { level: 1 })
        ? 'h1'
        : e.isActive('heading', { level: 2 })
          ? 'h2'
          : e.isActive('heading', { level: 3 })
            ? 'h3'
            : 'p') as Block,
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  })

  const setBlock = (block: Block) => {
    const chain = editor.chain().focus()
    if (block === 'p') chain.setParagraph().run()
    else chain.setHeading({ level: Number(block[1]) as 1 | 2 | 3 }).run()
  }

  return (
    <div
      className="toolbar"
      role="toolbar"
      aria-label="Formatting"
      // Keep focus and selection in the document when a button is clicked, so
      // typing continues immediately and the formatted range isn't lost.
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) e.preventDefault()
      }}
    >
      <button onClick={() => editor.chain().focus().undo().run()} disabled={!state.canUndo} title="Undo (Ctrl+Z)">
        ↶
      </button>
      <button onClick={() => editor.chain().focus().redo().run()} disabled={!state.canRedo} title="Redo (Ctrl+Y)">
        ↷
      </button>
      <span className="sep" />
      <select value={state.block} onChange={(e) => setBlock(e.target.value as Block)} aria-label="Text style">
        <option value="p">Normal text</option>
        <option value="h1">Heading 1</option>
        <option value="h2">Heading 2</option>
        <option value="h3">Heading 3</option>
      </select>
      <span className="sep" />
      <Mark active={state.bold} onClick={() => editor.chain().focus().toggleBold().run()} title="Bold (Ctrl+B)">
        <b>B</b>
      </Mark>
      <Mark active={state.italic} onClick={() => editor.chain().focus().toggleItalic().run()} title="Italic (Ctrl+I)">
        <i>I</i>
      </Mark>
      <Mark
        active={state.underline}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
        title="Underline (Ctrl+U)"
      >
        <u>U</u>
      </Mark>
      <Mark active={state.strike} onClick={() => editor.chain().focus().toggleStrike().run()} title="Strikethrough">
        <s>S</s>
      </Mark>
      <span className="sep" />
      <Mark active={state.bullet} onClick={() => editor.chain().focus().toggleBulletList().run()} title="Bulleted list">
        • List
      </Mark>
      <Mark
        active={state.ordered}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        title="Numbered list"
      >
        1. List
      </Mark>
      <Mark active={state.quote} onClick={() => editor.chain().focus().toggleBlockquote().run()} title="Quote">
        ❝
      </Mark>
    </div>
  )
}

function Mark({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean
  onClick: () => void
  title: string
  children: React.ReactNode
}) {
  return (
    <button className={active ? 'on' : ''} aria-pressed={active} onClick={onClick} title={title}>
      {children}
    </button>
  )
}
