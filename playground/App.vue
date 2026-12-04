<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { SvgRichText, SvgRichTextEditor } from '../src/vue/index.js';
import { getMessages, interpolate } from '../src/locales/index.js';

const locale = ref('en-us');
const messages = computed(() => getMessages(locale.value));
watch(locale, (value) => { document.documentElement.lang = value; }, { immediate: true });
const editor = ref(null);
const svg = ref(null);
const editorX = 40;
const editorWidth = ref(500);
const resizing = ref(false);
const selection = ref({ start: 0, end: 0, format: {} });
const layoutSnapshot = ref(null);
const moduleEditor = ref(null);
const moduleSnapshot = ref(null);
const moduleContent = ref({
  runs: [
    { text: 'Click in this editor. ' },
    { text: 'The toolbar appears automatically.', bold: true },
  ],
  align: 'left',
  lineHeight: 1.25,
  curve: { mode: 'none', angle: 90, startAngle: 0 },
});
const runs = ref([
  { text: 'Hello ' },
  { text: 'SVG', bold: true, fill: '#2563eb' },
  {
    text: ' Editor! This text wraps automatically. Select text and format it with the toolbar.',
  },
]);

const selectedLength = computed(() => selection.value.end - selection.value.start);
const currentColor = computed(() => {
  const fill = selection.value.format.fill;
  return /^#[0-9a-f]{6}$/i.test(fill) ? fill : '#000000';
});
const currentFont = computed(() => selection.value.format.family || 'sans-serif');

async function captureModuleSnapshot() {
  await nextTick();
  moduleSnapshot.value = moduleEditor.value?.getLayoutSnapshot() ?? null;
}

onMounted(captureModuleSnapshot);
watch(moduleContent, captureModuleSnapshot, { deep: true, flush: 'post' });

function isActive(property) {
  return !isMixed(property) && !!selection.value.format[property];
}

function isMixed(property) {
  return !!selection.value.format.mixed?.[property];
}

function toggle(property) {
  editor.value?.toggle(property);
  editor.value?.focus();
}

function captureSnapshot() {
  layoutSnapshot.value = editor.value?.getLayoutSnapshot() ?? null;
}

function setColor(event) {
  editor.value?.format({ fill: event.target.value });
  captureSnapshot();
  editor.value?.focus();
}

async function setFont(event) {
  const family = event.target.value;
  editor.value?.format({ family });
  await Promise.all([
    document.fonts.load(`400 22px "${family}"`),
    document.fonts.load(`700 22px "${family}"`),
  ]);
  editor.value?.refresh();
  captureSnapshot();
  editor.value?.focus();
}

function setEditorWidth(width) {
  editorWidth.value = Math.min(620, Math.max(160, width));
}

function resizeToPointer(event) {
  if (!resizing.value) return;
  const matrix = svg.value?.getScreenCTM();
  if (!matrix) return;

  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  setEditorWidth(point.x - editorX);
}

function startResize(event) {
  resizing.value = true;
  event.currentTarget.setPointerCapture(event.pointerId);
  resizeToPointer(event);
}

function stopResize(event) {
  resizing.value = false;
  if (event.currentTarget.hasPointerCapture(event.pointerId)) {
    event.currentTarget.releasePointerCapture(event.pointerId);
  }
  captureSnapshot();
  editor.value?.focus();
}

function resizeWithKeyboard(event) {
  const step = event.shiftKey ? 50 : 10;
  if (event.key === 'ArrowLeft') setEditorWidth(editorWidth.value - step);
  else if (event.key === 'ArrowRight') setEditorWidth(editorWidth.value + step);
  else if (event.key === 'Home') setEditorWidth(160);
  else if (event.key === 'End') setEditorWidth(620);
  else return;
  event.preventDefault();
}
</script>

<template>
  <main>
    <h1>SVG Text Editor</h1>
    <label>
      {{ messages.playground.language }}
      <select v-model="locale" :aria-label="messages.playground.language">
        <option value="de-de">Deutsch</option>
        <option value="en-us">English</option>
      </select>
    </label>

    <div class="toolbar">
      <button
        type="button"
        :title="messages.toolbar.bold"
        :class="{ active: isActive('bold'), mixed: isMixed('bold') }"
        :aria-pressed="isMixed('bold') ? 'mixed' : isActive('bold')"
        @mousedown.prevent="toggle('bold')"
      >
        <strong>B</strong>
      </button>
      <button
        type="button"
        :title="messages.toolbar.italic"
        :class="{ active: isActive('italic'), mixed: isMixed('italic') }"
        :aria-pressed="isMixed('italic') ? 'mixed' : isActive('italic')"
        @mousedown.prevent="toggle('italic')"
      >
        <em>I</em>
      </button>
      <button
        type="button"
        :title="messages.toolbar.underline"
        :class="{ active: isActive('underline'), mixed: isMixed('underline') }"
        :aria-pressed="isMixed('underline') ? 'mixed' : isActive('underline')"
        @mousedown.prevent="toggle('underline')"
      >
        <u>U</u>
      </button>
      <label :class="{ mixed: isMixed('fill') }">
        {{ messages.toolbar.color }}
        <input type="color" :value="currentColor" @input="setColor">
        <span v-if="isMixed('fill')" class="mixed-label">{{ messages.playground.mixed }}</span>
      </label>
      <label :class="{ mixed: isMixed('family') }">
        {{ messages.playground.font }}
        <select :value="currentFont" @change="setFont">
          <option value="sans-serif">System Sans</option>
          <option value="Roboto">Roboto</option>
          <option value="Lora">Lora</option>
          <option value="Roboto Slab">Roboto Slab</option>
          <option value="Caveat">Caveat</option>
          <option value="Noto Sans">Noto Sans</option>
        </select>
        <span v-if="isMixed('family')" class="mixed-label">{{ messages.playground.mixed }}</span>
      </label>
      <span class="selection-status">
        {{
          selectedLength
            ? interpolate(messages.playground.selected, { count: selectedLength })
            : interpolate(messages.playground.cursor, { position: selection.start })
        }}
      </span>
      <output>{{ interpolate(messages.playground.width, { width: Math.round(editorWidth) }) }}</output>
    </div>

    <svg ref="svg" viewBox="0 0 700 320" :aria-label="messages.editor.label">
      <rect
        class="editor-boundary"
        :x="editorX"
        y="20"
        :width="editorWidth"
        height="280"
      />
      <SvgRichText
        ref="editor"
        v-model="runs"
        :locale="locale"
        :x="editorX"
        :y="40"
        :width="editorWidth"
        :font-size="22"
        editing
        @selection="selection = $event"
        @blur="captureSnapshot"
      />
      <line
        class="resize-line"
        :class="{ active: resizing }"
        :x1="editorX + editorWidth"
        :x2="editorX + editorWidth"
        y1="20"
        y2="300"
      />
      <rect
        class="resize-handle"
        :class="{ active: resizing }"
        :x="editorX + editorWidth - 6"
        y="20"
        width="12"
        height="280"
        role="slider"
        tabindex="0"
        :aria-label="messages.playground.widthLabel"
        aria-valuemin="160"
        aria-valuemax="620"
        :aria-valuenow="Math.round(editorWidth)"
        @pointerdown.stop.prevent="startResize"
        @pointermove.stop.prevent="resizeToPointer"
        @pointerup.stop.prevent="stopResize"
        @pointercancel.stop.prevent="stopResize"
        @keydown="resizeWithKeyboard"
      />
    </svg>

    <h2>{{ messages.playground.content }}</h2>
    <pre>{{ JSON.stringify(runs, null, 2) }}</pre>

    <h2>{{ messages.playground.snapshot }}</h2>
    <p v-if="!layoutSnapshot">
      {{ messages.playground.snapshotHint }}
    </p>
    <pre v-else>{{ JSON.stringify(layoutSnapshot, null, 2) }}</pre>

    <h2>{{ messages.playground.component }}</h2>
    <SvgRichTextEditor
      ref="moduleEditor"
      v-model="moduleContent.runs"
      v-model:align="moduleContent.align"
      v-model:line-height="moduleContent.lineHeight"
      v-model:curve="moduleContent.curve"
      :width="700"
      :height="220"
      :font-size="20"
      toolbar="floating"
      :locale="locale"
      :font-options="[
        { label: 'Roboto', value: 'Roboto' },
        { label: 'Lora', value: 'Lora' },
        { label: 'Noto Sans', value: 'Noto Sans' },
      ]"
    />

    <h3>{{ messages.playground.componentContent }}</h3>
    <pre :aria-label="messages.playground.componentContentLabel">{{ JSON.stringify(moduleContent, null, 2) }}</pre>

    <h3>{{ messages.playground.componentSnapshot }}</h3>
    <pre :aria-label="messages.playground.componentSnapshot">{{ JSON.stringify(moduleSnapshot, null, 2) }}</pre>
  </main>
</template>
