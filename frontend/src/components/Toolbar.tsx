import { useEditorState, type Editor } from '@tiptap/react'
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
  type LucideIcon,
} from 'lucide-react'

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

  const chain = () => editor.chain().focus()
  const setBlock = (block: Block) => {
    if (block === 'p') chain().setParagraph().run()
    else
      chain()
        .setHeading({ level: Number(block[1]) as 1 | 2 | 3 })
        .run()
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
      <Tool icon={Undo2} label="Undo" keys="Ctrl+Z" disabled={!state.canUndo} onClick={() => chain().undo().run()} />
      <Tool icon={Redo2} label="Redo" keys="Ctrl+Y" disabled={!state.canRedo} onClick={() => chain().redo().run()} />
      <span className="sep" />
      <select value={state.block} onChange={(e) => setBlock(e.target.value as Block)} aria-label="Text style">
        <option value="p">Normal text</option>
        <option value="h1">Heading 1</option>
        <option value="h2">Heading 2</option>
        <option value="h3">Heading 3</option>
      </select>
      <span className="sep" />
      <Tool icon={Bold} label="Bold" keys="Ctrl+B" active={state.bold} onClick={() => chain().toggleBold().run()} />
      <Tool
        icon={Italic}
        label="Italic"
        keys="Ctrl+I"
        active={state.italic}
        onClick={() => chain().toggleItalic().run()}
      />
      <Tool
        icon={Underline}
        label="Underline"
        keys="Ctrl+U"
        active={state.underline}
        onClick={() => chain().toggleUnderline().run()}
      />
      <Tool
        icon={Strikethrough}
        label="Strikethrough"
        active={state.strike}
        onClick={() => chain().toggleStrike().run()}
      />
      <span className="sep" />
      <Tool icon={List} label="Bulleted list" active={state.bullet} onClick={() => chain().toggleBulletList().run()} />
      <Tool
        icon={ListOrdered}
        label="Numbered list"
        active={state.ordered}
        onClick={() => chain().toggleOrderedList().run()}
      />
      <Tool icon={Quote} label="Quote" active={state.quote} onClick={() => chain().toggleBlockquote().run()} />
      <Tool icon={Minus} label="Divider" onClick={() => chain().setHorizontalRule().run()} />
      <span className="sep" />
      <Tool
        icon={RemoveFormatting}
        label="Clear formatting"
        onClick={() => chain().unsetAllMarks().clearNodes().run()}
      />
    </div>
  )
}

function Tool({
  icon: Icon,
  label,
  keys,
  active = false,
  disabled = false,
  onClick,
}: {
  icon: LucideIcon
  label: string
  keys?: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  const title = keys ? `${label} (${keys})` : label
  return (
    <button
      className={active ? 'on' : ''}
      aria-pressed={active}
      aria-label={label}
      title={title}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size={17} strokeWidth={2.2} aria-hidden />
    </button>
  )
}
