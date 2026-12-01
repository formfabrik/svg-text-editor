import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import SvgRichTextEditor from '../../src/vue/SvgRichTextEditor.vue';

let app;

beforeEach(() => {
  vi.spyOn(Element.prototype, 'animate').mockReturnValue({ cancel() {} });
});

afterEach(() => {
  app?.unmount();
  vi.restoreAllMocks();
  document.body.textContent = '';
});

async function mountEditor(toolbar = 'inline') {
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
    }),
  });
  app.mount(host);
  const editor = component.editor();
  editor.focus();
  editor.selectAll();
  await nextTick();
  return { host, editor, lineHeight };
}

async function click(host, selector) {
  const button = host.querySelector(selector);
  expect(button).not.toBeNull();
  button.click();
  await nextTick();
}

describe('compact text palette', () => {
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
