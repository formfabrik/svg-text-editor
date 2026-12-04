import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import SvgRichTextEditor from '../../src/vue/SvgRichTextEditor.vue';
import Playground from '../../playground/App.vue';

let app;

beforeEach(() => {
  vi.spyOn(Element.prototype, 'animate').mockReturnValue({ cancel() {} });
});

afterEach(() => {
  app?.unmount();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete document.fonts;
  document.body.textContent = '';
});

async function mountEditor(toolbar = 'inline', options = {}) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const lineHeight = ref(1.25);
  const runs = ref([{ text: 'Test\nText' }]);
  let component;
  app = createApp({
    render: () => h(SvgRichTextEditor, {
      ref: (value) => { component = value; },
      modelValue: runs.value,
      'onUpdate:modelValue': (value) => { runs.value = value; },
      toolbar,
      lineHeight: lineHeight.value,
      'onUpdate:lineHeight': (value) => { lineHeight.value = value; },
      ...options,
    }),
  });
  app.mount(host);
  const editor = component.editor();
  editor.focus();
  editor.selectAll();
  await nextTick();
  return { host, editor, lineHeight, component };
}

async function click(host, selector) {
  const button = host.querySelector(selector);
  expect(button).not.toBeNull();
  button.click();
  await nextTick();
}

describe('compact text palette', () => {
  it('updates the displayed saved content and snapshot for the embedded editor', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    app = createApp(Playground);
    app.mount(host);
    host.parentElement.querySelectorAll('textarea')[1].focus();
    await nextTick();
    await click(host, '[aria-label="Krümmung"]');
    await click(host, '[aria-label="Krümmungsmodus"] button:nth-child(3)');
    const angle = host.querySelector('[aria-label="Startwinkel in Grad"]');
    angle.value = '45';
    angle.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => {
      const content = JSON.parse(host.querySelector('[aria-label="Inhalt der einbettbaren Komponente"]').textContent);
      const snapshot = JSON.parse(host.querySelector('[aria-label="Layout-Snapshot der einbettbaren Komponente"]').textContent);
      expect(content.curve).toEqual({ mode: 'circle', angle: 90, startAngle: 45 });
      expect(snapshot.layout.curve).toEqual(content.curve);
      expect(snapshot.runs.map((run) => run.text).join('')).toBe(content.runs.map((run) => run.text).join(''));
    });
  });

  it('previews and searches fonts without loading files until selection', async () => {
    const loaded = [];
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { add: vi.fn(), load: vi.fn().mockResolvedValue([]), ready: Promise.resolve() },
    });
    vi.stubGlobal('FontFace', class {
      constructor(family, source, descriptors) {
        loaded.push({ family, source, descriptors });
      }
      async load() { return this; }
    });
    const { host, editor, component } = await mountEditor('inline', {
      fontOptions: [
        { label: 'Neue Schrift', value: 'Neue Schrift', previewUrl: '/preview.svg',
          faces: [{ url: '/regular.woff2' }, { url: '/bold.woff2', weight: '700' }] },
        { label: 'Serif', value: 'serif' },
      ],
    });
    await click(host, '[aria-label="Schriftart"]');
    expect(loaded).toHaveLength(0);
    const preview = host.querySelector('img[src="/preview.svg"]');
    expect(preview).not.toBeNull();
    const search = host.querySelector('[aria-label="Schriftarten suchen"]');
    search.value = 'neue';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    expect(host.querySelectorAll('.svg-rte-font-list button')).toHaveLength(1);
    await click(host, '.svg-rte-font-list button');
    await vi.waitFor(() => expect(loaded).toHaveLength(2));
    await component.waitForFonts();
    expect(loaded).toHaveLength(2);
    expect(editor.getRuns().every((run) => run.family === 'Neue Schrift')).toBe(true);
    expect(loaded[1]).toMatchObject({ family: 'Neue Schrift', descriptors: { weight: '700', style: 'normal' } });
  });

  it('reports a font loading failure and falls back when a preview fails', async () => {
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { add: vi.fn(), load: vi.fn().mockResolvedValue([]), ready: Promise.resolve() },
    });
    vi.stubGlobal('FontFace', class {
      async load() { throw new Error('font unavailable'); }
    });
    const onFontError = vi.fn();
    const { host, component } = await mountEditor('inline', {
      fontOptions: [{ label: 'Fehler', value: 'Broken', previewUrl: '/broken.svg',
        faces: [{ url: '/broken.woff2' }] }],
      onFontError,
    });
    await click(host, '[aria-label="Schriftart"]');
    host.querySelector('img').dispatchEvent(new Event('error'));
    await nextTick();
    expect(host.querySelector('.svg-rte-font-list button[aria-label="Fehler"]').textContent).toContain('Fehler');
    await click(host, '.svg-rte-font-list button[aria-label="Fehler"]');
    await vi.waitFor(() => expect(onFontError).toHaveBeenCalled());
    expect(host.querySelector('[role="alert"]').textContent).toContain('Broken');
    await expect(component.waitForFonts()).rejects.toThrow();
  });

  it('loads configured fonts already used by an existing document', async () => {
    let finish;
    const loading = new Promise((resolve) => { finish = resolve; });
    const add = vi.fn();
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { add, load: vi.fn().mockResolvedValue([]), ready: Promise.resolve() },
    });
    vi.stubGlobal('FontFace', class {
      async load() { await loading; return this; }
    });
    const { editor, component } = await mountEditor('inline', {
      modelValue: [{ text: 'Bestehender Text', family: 'Gespeichert' }],
      fontOptions: [{ label: 'Gespeichert', value: 'Gespeichert',
        faces: [{ url: '/saved.woff2' }] }],
    });
    const refresh = vi.spyOn(editor, 'refresh');
    let ready = false;
    const waiting = component.waitForFonts().then(() => { ready = true; });
    await nextTick();
    expect(ready).toBe(false);
    finish();
    await waiting;
    expect(add).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalled();
  });

  it.each([['inline', 200], ['floating', 156]])('passes the %s text box height and curve to the real core', async (toolbar, height) => {
    const { host, editor } = await mountEditor(toolbar);
    await click(host, 'button[aria-label="Krümmung"]');
    await click(host, '[aria-label="Krümmungsmodus"] button:nth-child(2)');
    expect(editor.getLayoutSnapshot()).toMatchObject({
      version: 2,
      layout: { height, curve: { mode: 'arc', angle: 90, startAngle: 0 } },
    });
  });

  it('toggles strikethrough after underline and handles mixed selections', async () => {
    const { host, editor } = await mountEditor();
    const button = host.querySelector('[aria-label="Durchgestrichen"]');
    expect(button.previousElementSibling.title).toBe('Unterstrichen');
    editor.anchor = 0;
    editor.head = 4;
    editor.format({ strike: true });
    editor.selectAll();
    await nextTick();
    expect(button.getAttribute('aria-pressed')).toBe('mixed');
    await click(host, '[aria-label="Durchgestrichen"]');
    expect(editor.getRuns().every((run) => run.strike)).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(editor.textGroup.querySelector('tspan').getAttribute('text-decoration')).toBe('line-through');
    await click(host, '[aria-label="Durchgestrichen"]');
    expect(editor.getRuns().every((run) => !run.strike)).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('searches and inserts an emoji at the current selection', async () => {
    const { host, editor } = await mountEditor('inline', { emojiFontFamily: 'Noto Emoji' });
    await click(host, '[aria-label="Emoji einfügen"]');
    const search = host.querySelector('[aria-label="Emojis suchen"]');
    search.value = 'daumen hoch';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    const emoji = host.querySelector('[aria-label="👍 daumen hoch gut"]');
    expect(emoji).not.toBeNull();
    emoji.click();
    await nextTick();
    expect(editor.getText()).toBe('👍');
    expect(editor.getRuns()[0].family).toBe('Noto Emoji');
    editor.insertText('x');
    expect(editor.getRuns().map((run) => run.family)).toEqual(['Noto Emoji', 'sans-serif']);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it.each(['inline', 'floating'])('moves spacing and exclusive effects into %s popovers', async (toolbar) => {
    const { host, editor, lineHeight } = await mountEditor(toolbar);
    expect(host.querySelector('[aria-label="Outline-Farbe"]')).toBeNull();
    expect(host.querySelector('[aria-label="Buchstabenabstand"]')).toBeNull();

    await click(host, 'button[aria-label="Erweiterte Texteinstellungen"]');
    const spacing = host.querySelector('[aria-label="Buchstabenabstand in px"]');
    spacing.value = '-1.5';
    spacing.dispatchEvent(new Event('change', { bubbles: true }));
    await nextTick();
    expect(editor.getRuns()[0].letterSpacing).toBe(-1.5);
    expect(editor.anchor).toBe(0);
    expect(editor.head).toBe(9);

    const heightInput = host.querySelector('[aria-label="Zeilenabstand als Faktor"]');
    heightInput.focus();
    heightInput.value = '2';
    heightInput.dispatchEvent(new Event('change', { bubbles: true }));
    await nextTick();
    expect(lineHeight.value).toBe(2);
    expect(editor.getLayoutSnapshot().layout.lineHeight).toBe(2);
    expect(editor.lines[1].y - editor.lines[0].y).toBe(32);
    expect(document.activeElement).toBe(heightInput);
    lineHeight.value = 1.5;
    await nextTick();
    expect(heightInput.value).toBe('1.5');
    expect(editor.getLayoutSnapshot().layout.lineHeight).toBe(1.5);

    await click(host, '.svg-rte-toolbar-row > button:last-of-type');
    expect(host.querySelector('[aria-label="Buchstabenabstand"]')).toBeNull();
    for (const effect of ['outline', 'shadow', 'glow', 'echo', 'none']) {
      await click(host, `.svg-rte-effect-tile:has(.preview-${effect})`);
      expect(editor.getRuns()[0]).toMatchObject({
        outline: effect === 'outline',
        effect: effect === 'outline' ? 'none' : effect,
      });
    }

    await click(host, '.svg-rte-effect-tile:has(.preview-shadow)');
    const opacity = host.querySelector('[aria-label="Deckkraft in %"]');
    opacity.focus();
    opacity.value = '75';
    opacity.dispatchEvent(new Event('change', { bubbles: true }));
    await nextTick();
    expect(editor.getRuns()[0].effectOpacity).toBe(0.75);
    expect(document.activeElement).toBe(opacity);
    expect(host.querySelector('[role="dialog"]')).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await nextTick();
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it('closes menus on outside clicks and leaves empty spacing inputs unchanged', async () => {
    const { host, editor, lineHeight } = await mountEditor();
    await click(host, 'button[aria-label="Erweiterte Texteinstellungen"]');
    for (const label of ['Buchstabenabstand in px', 'Zeilenabstand als Faktor']) {
      const input = host.querySelector(`[aria-label="${label}"]`);
      input.value = '';
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    expect(editor.getRuns()[0].letterSpacing).toBe(0);
    expect(lineHeight.value).toBe(1.25);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await nextTick();
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });
});
