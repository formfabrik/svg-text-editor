<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import SvgRichText from './SvgRichText.vue';
import SvgTextToolbar from './SvgTextToolbar.vue';

defineOptions({ inheritAttrs: false });

const props = defineProps({
  modelValue: { type: Array, default: () => [{ text: '' }] },
  width: { type: Number, default: 600 },
  height: { type: Number, default: 240 },
  padding: { type: Number, default: 20 },
  fontFamily: { type: String, default: 'sans-serif' },
  fontSize: { type: Number, default: 16 },
  fill: { type: String, default: '#000' },
  outlineColor: { type: String, default: '#808080' },
  outlineWidth: { type: Number, default: 1 },
  letterSpacing: { type: Number, default: 0 },
  lineHeight: { type: Number, default: 1.25 },
  align: { type: String, default: 'left' },
  curve: { type: Object, default: () => ({ mode: 'none', angle: 90, startAngle: 0 }) },
  toolbar: {
    type: String,
    default: 'floating',
    validator: (value) => ['floating', 'inline', 'none'].includes(value),
  },
  toolbarMinWidth: { type: Number, default: 160 },
  fontOptions: {
    type: Array,
    default: () => [
      { label: 'Sans Serif', value: 'sans-serif' },
      { label: 'Serif', value: 'serif' },
      { label: 'Monospace', value: 'monospace' },
    ],
  },
  fontSizeOptions: {
    type: Array,
    default: () => [8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48, 64, 72],
  },
});

const emit = defineEmits(['update:modelValue', 'update:align', 'update:lineHeight', 'update:curve', 'selection', 'focus', 'blur', 'escape', 'overflow']);
const root = ref(null);
const editor = ref(null);
const toolbarElement = ref(null);
const active = ref(false);
const overflow = ref(false);
const selection = ref({ start: 0, end: 0, format: { mixed: {} } });
const currentAlign = ref(props.align);
const currentLineHeight = ref(props.lineHeight);
const currentCurve = ref({ ...props.curve });
let blurTimer = null;

watch(() => props.align, (value) => {
  currentAlign.value = value;
});
watch(() => props.lineHeight, (value) => {
  currentLineHeight.value = value;
});
watch(() => props.curve, (value) => {
  currentCurve.value = { ...value };
  if (value.mode === 'none') overflow.value = false;
}, { deep: true });

function containsFocus(target = document.activeElement) {
  const textarea = editor.value?.editor()?.ta;
  return root.value?.contains(target) || target === textarea;
}

function handleDocumentFocus(event) {
  if (active.value && !containsFocus(event.target)) active.value = false;
}

onMounted(() => document.addEventListener('focusin', handleDocumentFocus));

onBeforeUnmount(() => {
  if (blurTimer) clearTimeout(blurTimer);
  document.removeEventListener('focusin', handleDocumentFocus);
});

const textX = computed(() => props.padding);
const textY = computed(() => props.toolbar === 'floating' ? Math.max(props.padding, 64) : props.padding);
const textWidth = computed(() => Math.max(0, props.width - props.padding * 2));
const textHeight = computed(() => Math.max(0, props.height - textY.value - props.padding));
const viewBox = computed(() => `0 0 ${props.width} ${props.height}`);
const rootStyle = computed(() => ({
  '--svg-rte-toolbar-min-width': `${props.toolbarMinWidth}px`,
}));

function handleSelection(value) {
  selection.value = value;
  emit('selection', value);
}

function handleFocus() {
  if (blurTimer) {
    clearTimeout(blurTimer);
    blurTimer = null;
  }
  active.value = true;
  emit('focus');
}

function handleBlur(event) {
  if (blurTimer) clearTimeout(blurTimer);
  blurTimer = setTimeout(() => {
    blurTimer = null;
    if (!containsFocus()) active.value = false;
  }, 0);
  emit('blur', event);
}

function toggle(property) {
  editor.value?.toggle(property);
  editor.value?.focus();
}

function setColor(fill) {
  editor.value?.format({ fill });
  editor.value?.focus();
}

function setOutlineColor(outlineColor) {
  editor.value?.format({ outlineColor });
}

function setOutlineWidth(outlineWidth) {
  editor.value?.format({ outlineWidth });
}

function setLetterSpacing(letterSpacing) {
  editor.value?.format({ letterSpacing });
}

function setEffect(patch) {
  editor.value?.format(patch);
}

function setLineHeight(lineHeight) {
  currentLineHeight.value = lineHeight;
  emit('update:lineHeight', lineHeight);
}

function setCurve(curve) {
  currentCurve.value = { ...curve };
  if (curve.mode === 'none') overflow.value = false;
  emit('update:curve', { ...curve });
}

function handleOverflow(value) {
  overflow.value = value && currentCurve.value.mode !== 'none';
  emit('overflow', value);
}

function setSize(size) {
  editor.value?.format({ size });
  editor.value?.focus();
}

function setAlign(align) {
  currentAlign.value = align;
  editor.value?.editor()?.setOptions({ align });
  emit('update:align', align);
  editor.value?.focus();
}

async function setFont(family) {
  editor.value?.format({ family });
  editor.value?.focus();
  if (document.fonts) {
    await Promise.all([
      document.fonts.load(`400 ${props.fontSize}px "${family}"`),
      document.fonts.load(`700 ${props.fontSize}px "${family}"`),
    ]);
    editor.value?.refresh();
  }
}

defineExpose({
  focus: () => editor.value?.focus(),
  toggle: (property) => editor.value?.toggle(property),
  format: (patch) => editor.value?.format(patch),
  setAlign,
  setLineHeight,
  setCurve,
  getFormat: () => editor.value?.getFormat(),
  getLayoutSnapshot: () => editor.value?.getLayoutSnapshot(),
  undo: () => editor.value?.undo(),
  redo: () => editor.value?.redo(),
  refresh: () => editor.value?.refresh(),
  editor: () => editor.value?.editor(),
});
</script>

<template>
  <div ref="root" class="svg-rte" :style="rootStyle">
    <div v-if="toolbar === 'inline'" ref="toolbarElement" class="svg-rte-inline-toolbar">
      <SvgTextToolbar
        :format="selection.format"
        :align="currentAlign"
        :line-height="currentLineHeight"
        :curve="currentCurve"
        :font-options="fontOptions"
        :font-size-options="fontSizeOptions"
        @toggle="toggle"
        @color="setColor"
        @outline-color="setOutlineColor"
        @outline-width="setOutlineWidth"
        @letter-spacing="setLetterSpacing"
        @effect="setEffect"
        @line-height="setLineHeight"
        @curve="setCurve"
        @font="setFont"
        @size="setSize"
        @align="setAlign"
      >
        <slot name="toolbar" />
      </SvgTextToolbar>
    </div>

    <div class="svg-rte-stage">
      <Transition name="svg-rte-palette">
        <div
          v-if="toolbar === 'floating' && active"
          ref="toolbarElement"
          class="svg-rte-floating-toolbar"
        >
          <SvgTextToolbar
            :format="selection.format"
            :align="currentAlign"
            :line-height="currentLineHeight"
            :curve="currentCurve"
            :font-options="fontOptions"
            :font-size-options="fontSizeOptions"
            @toggle="toggle"
            @color="setColor"
            @outline-color="setOutlineColor"
            @outline-width="setOutlineWidth"
            @letter-spacing="setLetterSpacing"
            @effect="setEffect"
            @line-height="setLineHeight"
            @curve="setCurve"
            @font="setFont"
            @size="setSize"
            @align="setAlign"
          >
            <slot name="toolbar" />
          </SvgTextToolbar>
        </div>
      </Transition>

      <svg
        class="svg-rte-canvas"
        :viewBox="viewBox"
        :aria-label="$attrs['aria-label'] || 'SVG-Texteditor'"
      >
        <SvgRichText
          ref="editor"
          :model-value="modelValue"
          :x="textX"
          :y="textY"
          :width="textWidth"
          :font-family="fontFamily"
          :font-size="fontSize"
          :fill="fill"
          :outline-color="outlineColor"
          :outline-width="outlineWidth"
          :letter-spacing="letterSpacing"
          :line-height="currentLineHeight"
          :align="currentAlign"
          :curve="currentCurve"
          :curve-height="textHeight"
          editing
          :autofocus="false"
          @update:model-value="emit('update:modelValue', $event)"
          @selection="handleSelection"
          @focus="handleFocus"
          @blur="handleBlur"
          @escape="emit('escape')"
          @overflow="handleOverflow"
        />
      </svg>
      <p v-if="overflow" class="svg-rte-overflow" role="status">Der Text passt nicht vollständig auf die Krümmung.</p>
    </div>
  </div>
</template>

<style scoped>
.svg-rte {
  width: 100%;
}

.svg-rte-inline-toolbar {
  margin-bottom: 8px;
}

.svg-rte-stage {
  position: relative;
}

.svg-rte-canvas {
  display: block;
  width: 100%;
  height: auto;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  background: #fff;
}

.svg-rte-overflow {
  margin: 6px 0 0;
  color: #9a3412;
  font: 13px/1.4 sans-serif;
}

.svg-rte-floating-toolbar {
  position: absolute;
  z-index: 1;
  top: 8px;
  left: 8px;
  width: max-content;
  min-width: var(--svg-rte-toolbar-min-width);
  max-width: max(var(--svg-rte-toolbar-min-width), calc(100% - 16px));
}

.svg-rte-palette-enter-active,
.svg-rte-palette-leave-active {
  transition: opacity 120ms ease, transform 120ms ease;
}

.svg-rte-palette-enter-from,
.svg-rte-palette-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
