# svg-text-editor

Native SVG rich-text editing for Vue 3. Text, cursor, selection and line wrapping
are rendered directly in SVG without `foreignObject`.

## Installation

```bash
npm install svg-text-editor@beta
```

Import the component styles once in the application entry:

```js
import 'svg-text-editor/style.css';
```

## Language

The editor, low-level `SvgRichText`, and standalone toolbar accept a reactive `locale` prop: `en-us`
(default) or `de-de`. For example:

```vue
<SvgRichTextEditor v-model="runs" :locale="locale" />
<SvgTextToolbar :locale="locale" />
```

Changing the prop updates interface labels, accessibility text, and emoji
search terms without changing document content. Unsupported locales throw an
error. The Playground has a language selector. Translation catalogs are
maintained as JSON5 in `src/locales/de-de.json5` and `src/locales/en-us.json5`.
The framework-independent core accepts the same `locale` option and supports
changing it via `setOptions({ locale })`.

## Editor with toolbar

```vue
<script setup>
import { ref } from 'vue';
import { SvgRichTextEditor } from 'svg-text-editor/vue';

const runs = ref([
  { text: 'Editable ' },
  { text: 'SVG text', bold: true, fill: '#2563eb' },
]);
const align = ref('left');
const curve = ref({ mode: 'none', angle: 90, startAngle: 0 });
</script>

<template>
  <SvgRichTextEditor
    v-model="runs"
    v-model:align="align"
    v-model:curve="curve"
    :width="700"
    :height="260"
    :font-size="22"
    toolbar="floating"
    :toolbar-min-width="160"
  />
</template>
```

`toolbar` accepts:

- `floating`: appears inside the editor after it receives focus
- `inline`: stays above the SVG
- `none`: renders only the editor

The floating toolbar is positioned at the top-left of the editor and remains on
one line. Its maximum width follows the editor width. `toolbarMinWidth`
configures the minimum width retained when the editor becomes narrower.

The main palette contains bold, italic, underline, strikethrough, alignment, font choices and an
**A with a color bar** for text color. **Advanced text settings** opens a
compact popover for letter spacing and line height. **Effects** opens preview
tiles for **None**, **Outline**, **Shadow**, **Glow** and **Echo**, with controls
for the selected effect. Selecting a tile replaces the previous effect;
**None** removes it. **Insert emoji** opens a searchable picker of common
emojis grouped by category; selecting one inserts it at the caret or replaces
the current selection. Emojis stay as Unicode text and use the same font
fallback as other text. Make the needed emoji font available to both the
browser and the PDF conversion server. Popovers close on an outside click or
Escape.

`v-model:align` controls the alignment of the complete text box and accepts
`left`, `center` or `right`.

`v-model:curve` configures the whole text box, independently of the selected
text. Its default is `{ mode: 'none', angle: 90, startAngle: 0 }`.
**Curve** offers **Straight**, **Arc** and **Circle**. For an arc, `angle`
is a signed angle in degrees from -359 to 359; zero means straight text. For a
circle, its sign determines the direction and `startAngle` is the starting
angle in degrees (zero is at the top). Switching to a circle with angle zero
sets it to 90. Newlines are displayed as spaces while curved, but remain in the
stored text. Wrapping and line height do not apply in curved mode.
The editor displays a status message when the core reports text overflow and
also emits `overflow` with the reported boolean whenever it changes. Returning
to straight text clears the status. Text beyond the path or fixed box remains
in the model; switch to **Straight** to inspect and edit any hidden text.

The text `v-model` contains runs only; save the box-level settings separately.
For example, store and restore them together in the host application:

```vue
<script setup>
import { ref } from 'vue';

const content = ref({
  runs: [{ text: 'Curved text' }],
  align: 'center',
  lineHeight: 1.25,
  curve: { mode: 'arc', angle: 90, startAngle: 0 },
});
// Save JSON.stringify(content.value); parse it back to restore the settings.
</script>

<template>
  <SvgRichTextEditor
    v-model="content.runs"
    v-model:align="content.align"
    v-model:line-height="content.lineHeight"
    v-model:curve="content.curve"
  />
</template>
```

`v-model:line-height` controls line spacing for the complete text box as a
font-size multiplier (default `1.25`). It can also be adjusted using the slider
or numeric field in **Advanced text settings**.

`fontSizeOptions` configures the sizes shown in the toolbar. The default is
`[8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48, 64, 72]`.

The toolbar can add an outline to every font without requiring a dedicated
outline font variant. Fill and outline colors remain independent, and the
outline width is stored per run:

```js
const runs = [{
  text: 'Outlined SVG text',
  fill: '#ffffff',
  outline: true,
  outlineColor: '#2563eb',
  outlineWidth: 2,
}];
```

`outlineColor` and `outlineWidth` props configure the defaults for new text.
Their defaults are `#808080` (RGB 128 gray) and `1`.

Shadow, glow and echo are stored per run and rendered with native SVG filters.
Their definitions are included inside `editor.textGroup`, so exporting that
group preserves the effects without CSS or external resources. Filters are
applied to complete SVG text elements for Firefox compatibility; mixed effects
use separate text layers that preserve the original character positions:

```js
const runs = [{
  text: 'Text with shadow',
  effect: 'shadow', // 'none' (default), 'shadow', 'glow' or 'echo'
  effectColor: '#000000',
  effectOffset: 4, // distance in SVG units; ignored by glow
  effectAngle: 45, // degrees; 0 = right, 90 = down
  effectBlur: 4, // ignored by echo
  effectOpacity: 0.5, // 0..1
}];
```

The values above are the defaults. Glow is a centered blur; echo draws two
offset copies with decreasing opacity. Effects do not change wrapping or caret
geometry. The toolbar chooses either `outline: true` or an `effect`, never both.
When using `SvgTextToolbar` separately, handle `@effect` with
`editor.format($event)`; it emits a run-format patch. Supply `:line-height` and
handle `@line-height` to control the low-level editor's `lineHeight` option.

Letter spacing can also be configured per run and from the toolbar. Positive
values loosen the text, while negative values tighten it:

```js
const runs = [{ text: 'Spaced text', letterSpacing: 1.5 }];
```

The `letterSpacing` prop configures the default and is `0` unless specified.

Custom font choices can be supplied without bundling fonts into the library:

```vue
<SvgRichTextEditor
  v-model="runs"
  :font-options="[
    { label: 'System Sans', value: 'sans-serif' },
    {
      label: 'Inter',
      value: 'Inter',
      previewUrl: '/fonts/inter-preview.svg',
      faces: [
        { url: '/fonts/inter-regular.woff2', weight: '400', style: 'normal' },
        { url: '/fonts/inter-bold.woff2', weight: '700', style: 'normal' },
        { url: '/fonts/inter-italic.woff2', weight: '400', style: 'italic' },
      ],
    },
  ]"
  @font-error="({ family, error }) => console.error(`Unable to load ${family}`, error)"
/>
```

The searchable font menu displays `previewUrl` images without loading the font
files. SVG previews should contain outlined glyphs rather than `<text>` that
depends on the font. Without a preview, the label uses the named font if it is
available; a broken image also falls back to the label. The application creates
the previews and provides their URLs (for example from Strapi); the editor does
not generate them. Preview images are fetched by the browser and should come
from a trusted source.

Set `emojiFontFamily` to apply a specific font family to emojis inserted from
the picker. Add that family to `fontOptions` with the corresponding font file,
and install the same font on the SVG/PDF conversion server:

```vue
<SvgRichTextEditor
  v-model="runs"
  emoji-font-family="Noto Emoji"
  :font-options="[
    { label: 'Sans Serif', value: 'sans-serif' },
    {
      label: 'Noto Emoji',
      value: 'Noto Emoji',
      faces: [{ url: '/fonts/NotoEmoji-Regular.ttf', weight: '400' }],
    },
  ]"
/>
```

Only the inserted emoji receives this family; subsequent typed text keeps its
previous style. The SVG references the family name and does not embed the font
file.

For options with `faces`, the editor loads the supplied files only when the font
is used, including fonts already present in `modelValue`. All faces for that
family are loaded together, registered with `document.fonts`, and reused. Use
`weight` and `style` to describe the actual files; omitted values default to
`400` and `normal`. Font files must be accessible to the browser with suitable
CORS and CSP headers. Loading failures show an error and emit `font-error` with
`{ family, error }`; a subsequent selection can retry. Existing string options
and `{ label, value }` options still work with fonts provided by the host.

SVG export references font family names; it does not embed the font files.
The host application must ensure the fonts are available to the eventual SVG
viewer, and wait for loading to finish before exporting. When using
`SvgTextToolbar` separately, the host handles `@font` and font loading itself.
The `SvgRichTextEditor` component exposes `await editorRef.waitForFonts()` for
this purpose; it rejects if a required font fails to load.

## Editor inside an existing SVG

Use the low-level component when the text must be part of an existing SVG:

```vue
<script setup>
import { ref } from 'vue';
import { SvgRichText, SvgTextToolbar } from 'svg-text-editor/vue';

const editor = ref();
const runs = ref([{ text: 'SVG text' }]);
const selection = ref({ format: { mixed: {} } });
const curve = ref({ mode: 'none', angle: 90, startAngle: 0 });
</script>

<template>
  <SvgTextToolbar
    :format="selection.format"
    :curve="curve"
    @curve="curve = $event"
    @toggle="editor.toggle($event)"
    @color="editor.format({ fill: $event })"
    @size="editor.format({ size: $event })"
  />
  <svg viewBox="0 0 800 300">
    <SvgRichText
      ref="editor"
      v-model="runs"
      :x="40"
      :y="40"
      :width="500"
      :curve="curve"
      :curve-height="220"
      editing
      @selection="selection = $event"
    />
  </svg>
</template>
```

`SvgRichText` forwards `curve` and the optional `curveHeight` prop as the core
options `curve` and `curveHeight`. Omit `curveHeight` when no fixed text-box height
is available. `SvgRichText` emits `overflow` when the core reports a change.
`SvgRichTextEditor` supplies the available height below the text origin, leaving
the configured bottom padding.

## Framework-independent core

```js
import { SvgTextEditor } from 'svg-text-editor';

const editor = new SvgTextEditor(svgElement, {
  width: 500,
  runs,
});
```

Both Vue editor components expose `focus`, `toggle`, `format`, `undo`, `redo`,
`insertText`, `refresh`, `getFormat`, `getLayoutSnapshot` and the underlying editor instance.
`insertText(text, format?)` inserts at the caret or replaces the selection;
`format` can override run styles such as `family`. When using
`SvgTextToolbar` separately, handle its `insert-text` event; it emits the text
and optionally the configured emoji family as a second argument. Pass the
family as `editor.insertText(text, { family })` when it is present.

For curved text, `getLayoutSnapshot()` returns version 2:
`{ version: 2, layout: { x, y, width, height, align, curve }, path, overflow, runs }`.
`path` is the SVG path data and `overflow` is a boolean. Straight text retains
the version 1 snapshot format. The core's `onOverflow(value)` callback reports
overflow changes; the Vue components forward it as the `overflow` event.
