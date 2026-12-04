<!--
  Usage (inside an <svg>):
  <svg viewBox="0 0 800 600">
    <SvgRichText ref="rt" v-model="runs" :x="40" :y="40" :width="360" :font-size="20"
                 :editing="editing" @blur="editing = false" />
  </svg>
  Toolbar: rt.value.toggle('bold'), rt.value.format({ fill: '#f00' }).
  Use @mousedown.prevent on toolbar buttons to keep focus in the editor.
-->
<template>
  <g ref="root" :lang="locale" />
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue';
import { SvgTextEditor } from '../core/SvgTextEditor.js';

const props = defineProps({
  modelValue: { type: Array, default: () => [{ text: '' }] }, // Runs: [{ text, bold?, italic?, underline?, strike?, outline?, fill?, outlineColor?, outlineWidth?, letterSpacing?, size?, family? }]
  locale: { type: String, default: 'en-us' },
  x: { type: Number, default: 0 },
  y: { type: Number, default: 0 },
  width: { type: Number, default: null }, // null = no automatic wrapping
  fontFamily: { type: String, default: 'sans-serif' },
  fontSize: { type: Number, default: 16 },
  fill: { type: String, default: '#000' },
  outlineColor: { type: String, default: '#808080' },
  outlineWidth: { type: Number, default: 1 },
  letterSpacing: { type: Number, default: 0 },
  lineHeight: { type: Number, default: 1.25 },
  align: { type: String, default: 'left' },
  curve: { type: Object, default: () => ({ mode: 'none', angle: 90, startAngle: 0 }) },
  curveHeight: { type: Number, default: null },
  editing: { type: Boolean, default: false },
  autofocus: { type: Boolean, default: true },
});
const emit = defineEmits(['update:modelValue', 'selection', 'focus', 'blur', 'escape', 'overflow']);

const root = ref(null);
let ed = null;
let lastEmitted = null;

const options = () => ({
  locale: props.locale,
  x: props.x, y: props.y, width: props.width, fontFamily: props.fontFamily, fontSize: props.fontSize,
  fill: props.fill, outlineColor: props.outlineColor, outlineWidth: props.outlineWidth,
  letterSpacing: props.letterSpacing, lineHeight: props.lineHeight, align: props.align,
  curve: props.curve, curveHeight: props.curveHeight,
});

onMounted(() => {
  ed = new SvgTextEditor(root.value, {
    ...options(),
    runs: props.modelValue,
    onChange: (runs) => { lastEmitted = runs; emit('update:modelValue', runs); },
    onSelection: (s) => emit('selection', s),
    onFocus: () => emit('focus'),
    onBlur: (instance, event) => emit('blur', event),
    onEscape: () => emit('escape'),
    onOverflow: (overflow) => emit('overflow', overflow),
  });
  if (props.editing) ed.startEditing({ focus: props.autofocus });
});

onBeforeUnmount(() => ed && ed.destroy());

watch(() => props.modelValue, (v) => { if (ed && v !== lastEmitted) ed.setRuns(v); }, { deep: false });
watch(() => props.editing, (v) => ed && (v ? ed.startEditing() : ed.stopEditing()));
watch(options, (o) => ed && ed.setOptions(o), { deep: true });

defineExpose({
  toggle: (p) => ed && ed.toggle(p),
  format: (p) => ed && ed.format(p),
  getFormat: () => ed && ed.getFormat(),
  getLayoutSnapshot: () => ed && ed.getLayoutSnapshot(),
  undo: () => ed && ed.undoOp(),
  redo: () => ed && ed.redoOp(),
  insertText: (text, format) => ed && ed.insertText(text, format),
  focus: () => ed && ed.focus(),
  refresh: () => ed && ed.refresh(),
  editor: () => ed, // Access the instance, e.g. ed.textGroup for export.
});
</script>
