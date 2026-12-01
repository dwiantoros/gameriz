import { useEffect, useState } from 'react';
import { EditorContent, useEditor, Node, mergeAttributes, type Editor as TEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import { MediaPicker } from './MediaLibrary';

// CMS-1: visual editor. Content is saved twice: TipTap JSON (to edit again) and HTML (to render).

/** Embed for YouTube / TikTok / Instagram. Stored as <div data-embed data-url>; the public site turns it into a lazy facade. */
const Embed = Node.create({
  name: 'embed',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      provider: { default: 'youtube', renderHTML: () => ({}) },
      url: { default: '', renderHTML: () => ({}) },
    };
  },
  parseHTML() {
    return [
      {
        tag: 'div[data-embed]',
        getAttrs: (el) => ({ provider: (el as HTMLElement).getAttribute('data-embed'), url: (el as HTMLElement).getAttribute('data-url') }),
      },
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-embed': node.attrs.provider, 'data-url': node.attrs.url })];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div');
      dom.className = 'embed-node';
      dom.textContent = `▶ ${node.attrs.provider}: ${node.attrs.url}`;
      return { dom };
    };
  },
});

function detectProvider(url: string): 'youtube' | 'tiktok' | 'instagram' | null {
  if (/youtube\.com|youtu\.be/.test(url)) return 'youtube';
  if (/tiktok\.com/.test(url)) return 'tiktok';
  if (/instagram\.com/.test(url)) return 'instagram';
  return null;
}

function Toolbar({ editor, onImage }: { editor: TEditor; onImage: () => void }) {
  const btn = (label: string, active: boolean, run: () => void, title?: string) => (
    <button type="button" className={active ? 'tb active' : 'tb'} onMouseDown={(e) => e.preventDefault()} onClick={run} title={title ?? label}>
      {label}
    </button>
  );
  const chain = () => editor.chain().focus();
  return (
    <div className="toolbar">
      {btn('P', editor.isActive('paragraph'), () => chain().setParagraph().run(), 'Paragraf')}
      {btn('H2', editor.isActive('heading', { level: 2 }), () => chain().toggleHeading({ level: 2 }).run())}
      {btn('H3', editor.isActive('heading', { level: 3 }), () => chain().toggleHeading({ level: 3 }).run())}
      <span className="sep" />
      {btn('B', editor.isActive('bold'), () => chain().toggleBold().run(), 'Tebal')}
      {btn('I', editor.isActive('italic'), () => chain().toggleItalic().run(), 'Miring')}
      {btn('S', editor.isActive('strike'), () => chain().toggleStrike().run(), 'Coret')}
      {btn('🔗', editor.isActive('link'), () => {
        const prev = editor.getAttributes('link').href as string | undefined;
        const url = window.prompt('URL tautan (kosongkan untuk hapus):', prev ?? 'https://');
        if (url === null) return;
        if (!url) chain().unsetLink().run();
        else chain().extendMarkRange('link').setLink({ href: url }).run();
      }, 'Tautan')}
      <span className="sep" />
      {btn('• List', editor.isActive('bulletList'), () => chain().toggleBulletList().run())}
      {btn('1. List', editor.isActive('orderedList'), () => chain().toggleOrderedList().run())}
      {btn('❝ Kutipan', editor.isActive('blockquote'), () => chain().toggleBlockquote().run())}
      {btn('―', false, () => chain().setHorizontalRule().run(), 'Garis')}
      <span className="sep" />
      {btn('🖼 Gambar', false, onImage)}
      {btn('▦ Tabel', editor.isActive('table'), () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())}
      {editor.isActive('table') && (
        <>
          {btn('+Baris', false, () => chain().addRowAfter().run())}
          {btn('+Kolom', false, () => chain().addColumnAfter().run())}
          {btn('−Baris', false, () => chain().deleteRow().run())}
          {btn('−Kolom', false, () => chain().deleteColumn().run())}
          {btn('✕Tabel', false, () => chain().deleteTable().run())}
        </>
      )}
      {btn('▶ Embed', false, () => {
        const url = window.prompt('Tempel URL YouTube, TikTok, atau Instagram:');
        if (!url) return;
        const provider = detectProvider(url);
        if (!provider) return window.alert('Hanya YouTube, TikTok, dan Instagram yang didukung.');
        chain().insertContent({ type: 'embed', attrs: { provider, url } }).run();
      })}
      <span className="sep" />
      {btn('↶', false, () => chain().undo().run(), 'Undo')}
      {btn('↷', false, () => chain().redo().run(), 'Redo')}
    </div>
  );
}

export interface EditorValue {
  json: Record<string, unknown>;
  html: string;
}

export function RichEditor({
  initial,
  onChange,
  editable = true,
  resetKey,
}: {
  initial: Record<string, unknown> | string;
  onChange: (v: EditorValue) => void;
  editable?: boolean;
  resetKey?: unknown;
}) {
  const [picking, setPicking] = useState(false);
  const editor = useEditor({
    editable,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3, 4] } }),
      Link.configure({ openOnClick: false, autolink: true }),
      Image,
      Placeholder.configure({ placeholder: 'Tulis isi artikel di sini…' }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Embed,
    ],
    content: initial && (typeof initial === 'string' || Object.keys(initial).length) ? initial : '',
    onUpdate: ({ editor }) => onChange({ json: editor.getJSON() as Record<string, unknown>, html: editor.getHTML() }),
  });

  // Restore a revision: replace content when resetKey changes.
  useEffect(() => {
    if (editor && resetKey !== undefined) {
      editor.commands.setContent(initial as never, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  if (!editor) return null;
  return (
    <div className="editor">
      {editable && <Toolbar editor={editor} onImage={() => setPicking(true)} />}
      <EditorContent editor={editor} className="editor-content" />
      {picking && (
        <MediaPicker
          onClose={() => setPicking(false)}
          onPick={(m) => {
            setPicking(false);
            editor.chain().focus().setImage({ src: m.url, alt: m.alt, title: m.credit || undefined }).run();
          }}
        />
      )}
    </div>
  );
}
