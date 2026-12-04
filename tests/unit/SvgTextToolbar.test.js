import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import SvgRichTextEditor from '../../src/vue/SvgRichTextEditor.vue';
import Playground from '../../playground/App.vue';
import { getMessages } from '../../src/locales/index.js';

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
  document.documentElement.lang = 'en-us';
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
    await click(host, '[aria-label="Curve"]');
    await click(host, '[aria-label="Curve mode"] button:nth-child(3)');
    const angle = host.querySelector('[aria-label="Start angle in degrees"]');
    angle.value = '45';
    angle.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => {
      const content = JSON.parse(host.querySelector('[aria-label="Embeddable component content"]').textContent);
      const snapshot = JSON.parse(host.querySelector('[aria-label="Embeddable component layout snapshot"]').textContent);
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
        { label: 'New Font', value: 'New Font', previewUrl: '/preview.svg',
          faces: [{ url: '/regular.woff2' }, { url: '/bold.woff2', weight: '700' }] },
        { label: 'Serif', value: 'serif' },
      ],
    });
    await click(host, '[aria-label="Font"]');
    expect(loaded).toHaveLength(0);
    const preview = host.querySelector('img[src="/preview.svg"]');
    expect(preview).not.toBeNull();
    const search = host.querySelector('[aria-label="Search fonts"]');
    search.value = 'new';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    expect(host.querySelectorAll('.svg-rte-font-list button')).toHaveLength(1);
    await click(host, '.svg-rte-font-list button');
    await vi.waitFor(() => expect(loaded).toHaveLength(2));
    await component.waitForFonts();
    expect(loaded).toHaveLength(2);
    expect(editor.getRuns().every((run) => run.family === 'New Font')).toBe(true);
    expect(loaded[1]).toMatchObject({ family: 'New Font', descriptors: { weight: '700', style: 'normal' } });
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
      fontOptions: [{ label: 'Error', value: 'Broken', previewUrl: '/broken.svg',
        faces: [{ url: '/broken.woff2' }] }],
      onFontError,
    });
    await click(host, '[aria-label="Font"]');
    host.querySelector('img').dispatchEvent(new Event('error'));
    await nextTick();
    expect(host.querySelector('.svg-rte-font-list button[aria-label="Error"]').textContent).toContain('Error');
    await click(host, '.svg-rte-font-list button[aria-label="Error"]');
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
      modelValue: [{ text: 'Existing text', family: 'Saved' }],
      fontOptions: [{ label: 'Saved', value: 'Saved',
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
    await click(host, 'button[aria-label="Curve"]');
    await click(host, '[aria-label="Curve mode"] button:nth-child(2)');
    expect(editor.getLayoutSnapshot()).toMatchObject({
      version: 2,
      layout: { height, curve: { mode: 'arc', angle: 90, startAngle: 0 } },
    });
  });

  it('toggles strikethrough after underline and handles mixed selections', async () => {
    const { host, editor } = await mountEditor();
    const button = host.querySelector('[aria-label="Strikethrough"]');
    expect(button.previousElementSibling.title).toBe('Underline');
    editor.anchor = 0;
    editor.head = 4;
    editor.format({ strike: true });
    editor.selectAll();
    await nextTick();
    expect(button.getAttribute('aria-pressed')).toBe('mixed');
    await click(host, '[aria-label="Strikethrough"]');
    expect(editor.getRuns().every((run) => run.strike)).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(editor.textGroup.querySelector('tspan').getAttribute('text-decoration')).toBe('line-through');
    await click(host, '[aria-label="Strikethrough"]');
    expect(editor.getRuns().every((run) => !run.strike)).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('searches and inserts an emoji at the current selection', async () => {
    const { host, editor } = await mountEditor('inline', { emojiFontFamily: 'Noto Emoji' });
    await click(host, '[aria-label="Insert emoji"]');
    const search = host.querySelector('[aria-label="Search emojis"]');
    search.value = 'thumbs up';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    const emoji = host.querySelector('[aria-label="👍 thumbs up good"]');
    expect(emoji).not.toBeNull();
    emoji.click();
    await nextTick();
    expect(editor.getText()).toBe('👍');
    expect(editor.getRuns()[0].family).toBe('Noto Emoji');
    editor.insertText('x');
    expect(editor.getRuns().map((run) => run.family)).toEqual(['Noto Emoji', 'sans-serif']);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it('switches labels and emoji search language without changing content', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const locale = ref('de-de');
    const runs = ref([{ text: 'Keep this text' }]);
    app = createApp({
      render: () => h(SvgRichTextEditor, {
        modelValue: runs.value,
        'onUpdate:modelValue': (value) => { runs.value = value; },
        toolbar: 'inline',
        locale: locale.value,
      }),
    });
    app.mount(host);
    await click(host, '[aria-label="Emoji einfügen"]');
    expect(host.querySelector('[aria-label="Emoji-Kategorien"]')).not.toBeNull();

    locale.value = 'en-us';
    await nextTick();
    expect(host.querySelector('.svg-rte').getAttribute('lang')).toBe('en-us');
    expect(host.querySelector('[aria-label="Insert emoji"]')).not.toBeNull();
    expect(host.querySelector('[aria-label="Emoji categories"]')).not.toBeNull();
    const search = host.querySelector('[aria-label="Search emojis"]');
    search.value = 'thumbs up';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    expect(host.querySelector('[aria-label="👍 thumbs up good"]')).not.toBeNull();
    expect(runs.value[0].text).toBe('Keep this text');

    locale.value = 'de-de';
    await nextTick();
    expect(host.querySelector('[aria-label="Emoji-Kategorien"]')).not.toBeNull();
    expect(host.querySelector('[aria-label="👍 thumbs up good"]')).toBeNull();
  });

  it('updates the playground language without replacing editable text', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    app = createApp(Playground);
    app.mount(host);
    const language = host.querySelector('[aria-label="Language"]');
    expect(language).not.toBeNull();
    expect(language.value).toBe('en-us');
    expect(document.documentElement.lang).toBe('en-us');
    expect(host.querySelector('[aria-label="Embeddable component content"]').textContent).toContain('Click in this editor');
    language.value = 'de-de';
    language.dispatchEvent(new Event('change', { bubbles: true }));
    await nextTick();
    expect(host.querySelector('[aria-label="Sprache"]')).not.toBeNull();
    expect(host.textContent).toContain('Einbettbare Vue-Komponente');
    expect(host.querySelector('[aria-label="Inhalt der einbettbaren Komponente"]').textContent).toContain('Click in this editor');
    expect(document.documentElement.lang).toBe('de-de');
  });

  it('provides matching translation keys for both locales', () => {
    const keys = (value) => Object.fromEntries(Object.entries(value).map(([key, item]) =>
      [key, typeof item === 'object' ? keys(item) : true]));
    expect(getMessages().toolbar.bold).toBe('Bold');
    expect(keys(getMessages('en-us'))).toEqual(keys(getMessages('de-de')));
    expect(() => getMessages('fr-fr')).toThrow('Unsupported locale');
  });

  it('localizes font loading failures', async () => {
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { add: vi.fn(), load: vi.fn().mockResolvedValue([]), ready: Promise.resolve() },
    });
    vi.stubGlobal('FontFace', class {
      async load() { throw new Error('font unavailable'); }
    });
    const { host, component } = await mountEditor('inline', {
      locale: 'en-us',
      fontFamily: 'Broken',
      fontOptions: [{ label: 'Broken', value: 'Broken', faces: [{ url: '/broken.woff2' }] }],
    });
    await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent)
      .toBe('The font “Broken” could not be loaded.'));
    await expect(component.waitForFonts()).rejects.toThrow('Not all fonts could be loaded.');
  });

  it.each(['inline', 'floating'])('moves spacing and exclusive effects into %s popovers', async (toolbar) => {
    const { host, editor, lineHeight } = await mountEditor(toolbar);
    expect(host.querySelector('[aria-label="Outline color"]')).toBeNull();
    expect(host.querySelector('[aria-label="Letter spacing"]')).toBeNull();

    await click(host, 'button[aria-label="Advanced text settings"]');
    const spacing = host.querySelector('[aria-label="Letter spacing in px"]');
    spacing.value = '-1.5';
    spacing.dispatchEvent(new Event('change', { bubbles: true }));
    await nextTick();
    expect(editor.getRuns()[0].letterSpacing).toBe(-1.5);
    expect(editor.anchor).toBe(0);
    expect(editor.head).toBe(9);

    const heightInput = host.querySelector('[aria-label="Line height as factor"]');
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
    expect(host.querySelector('[aria-label="Letter spacing"]')).toBeNull();
    for (const effect of ['outline', 'shadow', 'glow', 'echo', 'none']) {
      await click(host, `.svg-rte-effect-tile:has(.preview-${effect})`);
      expect(editor.getRuns()[0]).toMatchObject({
        outline: effect === 'outline',
        effect: effect === 'outline' ? 'none' : effect,
      });
    }

    await click(host, '.svg-rte-effect-tile:has(.preview-shadow)');
    const opacity = host.querySelector('[aria-label="Opacity in %"]');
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
    await click(host, 'button[aria-label="Advanced text settings"]');
    for (const label of ['Letter spacing in px', 'Line height as factor']) {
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
