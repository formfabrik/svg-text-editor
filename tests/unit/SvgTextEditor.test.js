import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SvgTextEditor } from '../../src/index.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const editors = [];

function createEditor(options = {}) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  document.body.appendChild(svg);
  const editor = new SvgTextEditor(svg, options);
  editors.push(editor);
  return editor;
}

function lineTexts(editor) {
  return editor.lines.map((line) => editor.chars.slice(line.s, line.e).join(''));
}

describe('SvgTextEditor', () => {
  beforeEach(() => {
    globalThis.__testFontWidthFactors = {};
    globalThis.__unloadedTestFonts = new Set();
  });

  afterEach(() => {
    for (const editor of editors.splice(0)) editor.destroy();
    vi.restoreAllMocks();
    document.body.textContent = '';
    delete globalThis.__testFontWidthFactors;
    delete globalThis.__unloadedTestFonts;
  });

  it('normalizes line endings and preserves formatted runs', () => {
    const editor = createEditor({
      runs: [
        { text: 'Hello\r\n', bold: true },
        { text: 'SVG', fill: '#2563eb' },
      ],
    });

    expect(editor.getText()).toBe('Hello\nSVG');
    expect(editor.getRuns()).toEqual([
      {
        text: 'Hello\n',
        bold: true,
        italic: false,
        underline: false,
        strike: false,
        outline: false,
        fill: '#000',
        outlineColor: '#808080',
        outlineWidth: 1,
        letterSpacing: 0,
        effect: 'none',
        effectColor: '#000000',
        effectOffset: 4,
        effectAngle: 45,
        effectBlur: 4,
        effectOpacity: 0.5,
        size: 16,
        family: 'sans-serif',
      },
      {
        text: 'SVG',
        bold: false,
        italic: false,
        underline: false,
        strike: false,
        outline: false,
        fill: '#2563eb',
        outlineColor: '#808080',
        outlineWidth: 1,
        letterSpacing: 0,
        effect: 'none',
        effectColor: '#000000',
        effectOffset: 4,
        effectAngle: 45,
        effectBlur: 4,
        effectOpacity: 0.5,
        size: 16,
        family: 'sans-serif',
      },
    ]);
  });

  it('inserts a combined emoji as one editable grapheme', () => {
    const editor = createEditor({ text: 'AB' });
    editor.anchor = editor.head = 1;

    editor.insertText('👨‍👩‍👧‍👦');

    expect(editor.getText()).toBe('A👨‍👩‍👧‍👦B');
    expect(editor.chars).toEqual(['A', '👨‍👩‍👧‍👦', 'B']);
    editor._del(-1, false);
    expect(editor.getText()).toBe('AB');
  });

  it('wraps words within the configured width', () => {
    const editor = createEditor({
      text: 'aaaa aaaa aaaa',
      width: 55,
      fontSize: 10,
    });

    expect(lineTexts(editor)).toEqual(['aaaa aaaa ', 'aaaa']);
  });

  it('renders formatted text on an exportable arc without changing line breaks', () => {
    const editor = createEditor({
      runs: [{ text: 'A\n', bold: true }, { text: 'B', effect: 'shadow' }],
      width: 200, curveHeight: 120,
      curve: { mode: 'arc', angle: 90, startAngle: 0 },
    });
    const path = editor.textGroup.querySelector('path');
    const textPath = editor.textGroup.querySelector('textPath');
    expect(textPath.getAttribute('href')).toBe(`#${path.id}`);
    expect(textPath.textContent).toBe('A B');
    expect(textPath.querySelector('tspan').getAttribute('font-weight')).toBe('bold');
    expect(editor.textGroup.querySelector('text[filter] textPath')).not.toBeNull();
    expect(editor.textGroup.querySelector('clipPath rect').getAttribute('height')).toBe('120');
    expect(editor.getText()).toBe('A\nB');
    expect(editor.getLayoutSnapshot()).toMatchObject({ version: 2, layout: { curve: { mode: 'arc' } } });

    editor.setOptions({ curve: { mode: 'none' } });
    expect(editor.textGroup.querySelector('textPath')).toBeNull();
    expect(lineTexts(editor)).toEqual(['A', 'B']);
    expect(editor.getText()).toBe('A\nB');
  });

  it.each([
    { mode: 'arc', angle: -120, startAngle: 0 },
    { mode: 'circle', angle: -90, startAngle: 45 },
  ])('restores curved text and its layout from saved content: $mode', (curve) => {
    const editor = createEditor({
      runs: [{ text: 'First\nLine', bold: true }, { text: ' two', fill: '#2563eb' }],
      width: 240, curveHeight: 160, align: 'center', curve,
    });
    const content = JSON.parse(JSON.stringify({
      runs: editor.getRuns(), align: editor.o.align, curve: editor.o.curve,
    }));
    const restored = createEditor({ ...content, width: 240, curveHeight: 160 });
    const snapshot = restored.getLayoutSnapshot();
    expect(snapshot.layout.curve).toEqual(curve);
    expect(snapshot.layout.align).toBe('center');
    expect(snapshot.runs).toEqual(editor.getRuns());
    expect(snapshot.path).toBe(editor.getLayoutSnapshot().path);
    expect(restored.getText()).toBe('First\nLine two');
  });

  it('supports a full circle, selection, editing and overflow notification', () => {
    vi.spyOn(Element.prototype, 'animate').mockReturnValue({ cancel() {} });
    const changes = [];
    const editor = createEditor({
      text: 'A'.repeat(60), width: 100, curveHeight: 100, editing: true,
      curve: { mode: 'circle', angle: -90, startAngle: 30 },
      onOverflow: (value) => changes.push(value),
    });
    const path = editor.textGroup.querySelector('path');
    expect(path.getAttribute('d').match(/A /g)).toHaveLength(2);
    expect(changes.at(-1)).toBe(true);
    editor.anchor = 1;
    editor.head = 3;
    editor._update();
    expect(editor.gSel.querySelectorAll('polygon')).toHaveLength(2);
    editor._insertText('XY', false);
    expect(editor.getText()).toBe(`AXY${'A'.repeat(57)}`);
    editor.undoOp();
    expect(editor.getText()).toBe('A'.repeat(60));
    editor.setText('Hi');
    expect(changes.at(-1)).toBe(false);
    editor.setOptions({ curve: { mode: 'none' } });
    expect(editor.getLayoutSnapshot().version).toBe(1);
  });

  it('validates curve options', () => {
    const editor = createEditor();
    expect(() => editor.setOptions({ curve: { mode: 'spiral' } })).toThrow(RangeError);
    expect(() => editor.setOptions({ curve: { angle: 360 } })).toThrow(RangeError);
    expect(() => editor.setOptions({ curveHeight: -1 })).toThrow(RangeError);
  });

  it('localizes core validation errors and changes locale at runtime', () => {
    const editor = createEditor();
    expect(() => editor.setOptions({ curveHeight: -1 })).toThrow('Invalid curve height');
    editor.setOptions({ locale: 'de-de' });
    expect(() => editor.setOptions({ curveHeight: -1 })).toThrow('Ungültige Höhe für die Krümmung');
    expect(() => editor.setOptions({ locale: 'fr-fr' })).toThrow('Unsupported locale');
  });

  it('reports mixed formats and applies a toggle to the whole selection', () => {
    const editor = createEditor({
      runs: [
        { text: 'A' },
        { text: 'B', bold: true, fill: '#2563eb' },
      ],
    });

    editor.anchor = 0;
    editor.head = 2;

    expect(editor.getFormat()).toMatchObject({
      bold: false,
      mixed: { bold: true, fill: true },
    });

    editor.toggle('bold');

    expect(editor.getRuns().every((run) => run.bold)).toBe(true);
    expect(editor.getFormat().mixed.bold).toBeUndefined();
  });

  it('renders a font-independent outline with separate color and width', () => {
    const editor = createEditor({
      runs: [{
        text: 'Outline',
        fill: '#ffffff',
        outline: true,
        outlineColor: '#2563eb',
        outlineWidth: 2.5,
      }],
    });

    const tspan = editor.textGroup.querySelector('tspan');
    expect(tspan.getAttribute('fill')).toBe('#ffffff');
    expect(tspan.getAttribute('stroke')).toBe('#2563eb');
    expect(tspan.getAttribute('stroke-width')).toBe('2.5');
    expect(tspan.getAttribute('paint-order')).toBe('stroke fill');
    expect(editor.getRuns()[0]).toMatchObject({
      outline: true,
      outlineColor: '#2563eb',
      outlineWidth: 2.5,
    });
  });

  it('renders and measures letter spacing per run', () => {
    const editor = createEditor({
      runs: [{ text: 'AAAA', letterSpacing: 2 }],
      width: 23,
      fontSize: 10,
    });

    expect(editor.textGroup.querySelector('tspan').getAttribute('letter-spacing')).toBe('2');
    expect(editor.getRuns()[0].letterSpacing).toBe(2);
    expect(lineTexts(editor)).toEqual(['AAA', 'A']);
  });

  it.each(['shadow', 'glow', 'echo'])('renders exportable %s without changing text geometry', (effect) => {
    const editor = createEditor({ text: 'AAAA AAAA', width: 55, fontSize: 10 });
    const before = editor.getLayoutSnapshot().lines;
    editor.selectAll();
    editor.format({
      effect, effectColor: '#2563eb', effectOffset: 12, effectAngle: 0,
      effectBlur: 3, effectOpacity: 0.6,
    });

    expect(editor.getLayoutSnapshot().lines).toEqual(before);
    const filter = editor.textGroup.querySelector('filter');
    const text = editor.textGroup.querySelector('text');
    expect(text.getAttribute('filter')).toBe(`url(#${filter.id})`);
    expect(text.querySelector('[filter]')).toBeNull();
    expect(filter.querySelector('feFlood').getAttribute('flood-color')).toBe('#2563eb');
    expect(filter.querySelectorAll('feOffset')).toHaveLength(effect === 'echo' ? 2 : 1);
    expect(Number(filter.querySelector('feOffset').getAttribute('dx'))).toBe(
      effect === 'glow' ? 0 : effect === 'echo' ? 24 : 12,
    );
    expect(filter.querySelector('feGaussianBlur').getAttribute('stdDeviation')).toBe(effect === 'echo' ? '0' : '3');
    expect(filter.querySelectorAll('feMergeNode')).toHaveLength(effect === 'echo' ? 3 : 2);
    expect(editor.getRuns()[0]).toMatchObject({ effect, effectOpacity: 0.6 });

    const copy = createEditor({ runs: editor.getRuns(), width: 55, fontSize: 10 });
    expect(copy.getRuns()).toEqual(editor.getRuns());
    expect(copy.textGroup.querySelector('filter').id).not.toBe(filter.id);
    expect(copy.getLayoutSnapshot().styles[0]).toMatchObject({ effect });

    editor.undoOp();
    expect(editor.textGroup.querySelector('filter')).toBeNull();
    editor.redoOp();
    expect(editor.getFormat().effect).toBe(effect);
    editor.format({ effect: 'none' });
    expect(editor.textGroup.querySelector('[filter]')).toBeNull();
    expect(editor.textGroup.querySelector('defs')).toBeNull();
  });

  it('keeps effect styles distinct and reports mixed effect settings', () => {
    const editor = createEditor({
      runs: [
        { text: 'A', effect: 'shadow', effectOffset: 5 },
        { text: 'B', effect: 'echo', effectOffset: 10 },
        { text: 'C', effect: 'shadow', effectOffset: 5 },
      ],
    });

    editor.selectAll();
    expect(editor.getFormat().mixed).toMatchObject({ effect: true, effectOffset: true });
    expect(editor.textGroup.querySelectorAll('filter')).toHaveLength(2);
    editor.format({ effect: 'glow', effectOffset: 0 });
    expect(editor.getRuns()).toHaveLength(1);
    expect(editor.getFormat().mixed.effect).toBeUndefined();
  });

  it('renders mixed colors and effects on text layers while preserving shaped character positions', () => {
    const editor = createEditor({
      align: 'center', width: 200,
      runs: [{ text: 'AB' }, { text: 'CD', fill: '#ff0000' }, { text: 'EF', fill: '#00ff00' }],
    });
    const before = editor.getLayoutSnapshot().lines;
    editor.anchor = 2;
    editor.head = 4;
    editor.format({ effect: 'shadow', effectColor: '#0000ff' });
    editor.anchor = 4;
    editor.head = 6;
    editor.format({ effect: 'glow', effectColor: '#ff00ff' });

    expect(editor.getLayoutSnapshot().lines).toEqual(before);
    expect(editor.textGroup.querySelectorAll('tspan[filter]')).toHaveLength(0);
    const layers = [...editor.textGroup.querySelectorAll('text[filter]')];
    expect(layers).toHaveLength(2);
    expect(layers.map((layer) => [...layer.querySelectorAll('tspan:not([visibility="hidden"])')]
      .map((span) => [span.textContent, span.getAttribute('fill')]))).toEqual([
      [['CD', '#ff0000']], [['EF', '#00ff00']],
    ]);
    expect(layers.every((layer) => layer.textContent === 'ABCDEF')).toBe(true);
    const base = editor.lines[0].node;
    expect([...base.querySelectorAll('tspan:not([visibility="hidden"])')]
      .map((span) => span.textContent)).toEqual(['AB']);
    expect([...editor.textGroup.querySelectorAll('feFlood')]
      .map((flood) => flood.getAttribute('flood-color'))).toEqual(['#0000ff', '#ff00ff']);
  });

  it.each(['center', 'right'])('keeps unwrapped %s-aligned effects inside the filter region', (align) => {
    const editor = createEditor({
      x: 100, align, fontSize: 10,
      runs: [{ text: 'AAAA', effect: 'echo', effectOffset: 0, effectBlur: 0 }],
    });
    const filter = editor.textGroup.querySelector('filter');
    const left = align === 'right' ? 80 : 90;
    expect(Number(filter.getAttribute('x'))).toBeLessThan(left);
    expect(Number(filter.getAttribute('x')) + Number(filter.getAttribute('width'))).toBeGreaterThan(left + 20);
  });

  it('creates a serializable word-level layout snapshot', () => {
    const editor = createEditor({
      runs: [
        { text: 'Hello ' },
        { text: 'SVG', bold: true, fill: '#2563eb' },
      ],
      x: 40,
      y: 20,
      width: 100,
      fontSize: 10,
    });

    const snapshot = editor.getLayoutSnapshot();

    expect(snapshot).toMatchObject({
      version: 1,
      layout: {
        x: 40,
        y: 20,
        width: 100,
        fontSize: 10,
      },
      styles: [
        {
          bold: false,
          fill: '#000',
          size: 10,
          family: 'sans-serif',
        },
        {
          bold: true,
          fill: '#2563eb',
          size: 10,
          family: 'sans-serif',
        },
      ],
      lines: [
        {
          start: 0,
          end: 9,
          segments: [
            {
              text: 'Hello ',
              start: 0,
              end: 6,
              fragments: [{ text: 'Hello ', styleId: 0 }],
            },
            {
              text: 'SVG',
              start: 6,
              end: 9,
              fragments: [
                {
                  text: 'SVG',
                  styleId: 1,
                },
              ],
            },
          ],
        },
      ],
    });
    expect(() => JSON.stringify(snapshot)).not.toThrow();
  });

  it('restores text changes with undo and redo', () => {
    const editor = createEditor({ text: 'SVG' });
    editor.anchor = editor.head = editor.getText().length;

    editor._insertText(' Text');
    expect(editor.getText()).toBe('SVG Text');

    editor.undoOp();
    expect(editor.getText()).toBe('SVG');

    editor.redoOp();
    expect(editor.getText()).toBe('SVG Text');
  });

  it('remeasures wrapping after a dynamically loaded font becomes available', () => {
    globalThis.__testFontWidthFactors = {
      Caveat: 0.5,
      'Noto Sans': 1,
    };
    globalThis.__unloadedTestFonts.add('Noto Sans');

    const editor = createEditor({
      runs: [{ text: 'aaaa aaaa aaaa', family: 'Caveat' }],
      width: 55,
      fontSize: 10,
    });
    editor.anchor = 0;
    editor.head = editor.getText().length;
    editor.format({ family: 'Noto Sans' });

    expect(editor.lines).toHaveLength(2);

    globalThis.__unloadedTestFonts.delete('Noto Sans');
    editor.refresh();

    expect(lineTexts(editor)).toEqual(['aaaa ', 'aaaa ', 'aaaa']);
  });
});
