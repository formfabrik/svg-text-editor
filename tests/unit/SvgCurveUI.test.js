import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import SvgRichText from '../../src/vue/SvgRichText.vue';
import SvgRichTextEditor from '../../src/vue/SvgRichTextEditor.vue';

const mocks = vi.hoisted(() => ({ instances: [] }));
vi.mock('../../src/core/SvgTextEditor.js', () => ({
  SvgTextEditor: class {
    constructor(root, options) {
      this.options = options;
      this.setOptions = vi.fn();
      mocks.instances.push(this);
    }
    startEditing() {}
    stopEditing() {}
    destroy() {}
    focus() { this.options.onFocus(); }
  },
}));

let app;
let host;
beforeEach(() => {
  mocks.instances.length = 0;
  host = document.createElement('div');
  document.body.appendChild(host);
  vi.spyOn(Element.prototype, 'animate').mockReturnValue({ cancel() {} });
});
afterEach(() => {
  app?.unmount();
  vi.restoreAllMocks();
  document.body.textContent = '';
});

async function click(selector) {
  const element = host.querySelector(selector);
  expect(element).not.toBeNull();
  element.click();
  await nextTick();
}

async function change(label, value) {
  const element = host.querySelector(`[aria-label="${label}"]`);
  expect(element).not.toBeNull();
  element.value = value;
  element.dispatchEvent(new Event('change', { bubbles: true }));
  await nextTick();
}

describe('curve Vue API', () => {
  it('passes optional height, curve updates, and overflow through the low-level component', async () => {
    const curve = ref({ mode: 'arc', angle: 45, startAngle: 10 });
    const height = ref(null);
    const overflow = vi.fn();
    app = createApp({
      render: () => h('svg', [h(SvgRichText, {
        curve: curve.value, curveHeight: height.value, onOverflow: overflow,
      })]),
    });
    app.mount(host);
    const editor = mocks.instances[0];
    expect(editor.options).toMatchObject({ curve: curve.value, curveHeight: null });
    editor.options.onOverflow(true);
    editor.options.onOverflow(false);
    expect(overflow.mock.calls).toEqual([[true], [false]]);
    curve.value.angle = -120;
    height.value = 140;
    await nextTick();
    expect(editor.setOptions).toHaveBeenLastCalledWith(expect.objectContaining({
      curve: { mode: 'arc', angle: -120, startAngle: 10 }, curveHeight: 140,
    }));
  });

  it('keeps curve height and defaults independent for each text box', () => {
    app = createApp({
      render: () => h('svg', [
        h(SvgRichText, { curveHeight: 80 }),
        h(SvgRichText, { curveHeight: 140 }),
      ]),
    });
    app.mount(host);
    expect(mocks.instances.map((editor) => editor.options.curveHeight)).toEqual([80, 140]);
    expect(mocks.instances.map((editor) => editor.options.curve)).toEqual([
      { mode: 'none', angle: 90, startAngle: 0 },
      { mode: 'none', angle: 90, startAngle: 0 },
    ]);
  });

  it.each(['inline', 'floating'])('edits whole-box curve and overflow in the %s toolbar', async (toolbar) => {
    const curve = ref({ mode: 'none', angle: 90, startAngle: 0 });
    const height = ref(240);
    const padding = ref(20);
    const overflow = vi.fn();
    app = createApp({
      render: () => h(SvgRichTextEditor, {
        toolbar, curve: curve.value, height: height.value, padding: padding.value,
        'onUpdate:curve': (value) => { curve.value = value; }, onOverflow: overflow,
      }),
    });
    app.mount(host);
    const editor = mocks.instances[0];
    const textHeight = toolbar === 'floating' ? 156 : 200;
    expect(editor.options.curveHeight).toBe(textHeight);
    if (toolbar === 'floating') {
      editor.options.onFocus();
      await nextTick();
    }
    await click('button[aria-label="Krümmung"]');
    expect(host.querySelector('[role="dialog"][aria-label="Krümmung"]')).not.toBeNull();
    await click('[aria-label="Krümmungsmodus"] button:nth-child(2)');
    await click('button[aria-label="Krümmung"]');
    expect(host.querySelector('button[aria-label="Krümmung"]').classList.contains('active')).toBe(true);
    await click('button[aria-label="Krümmung"]');
    await change('Bogenwinkel in Grad', '-359');
    expect(curve.value).toEqual({ mode: 'arc', angle: -359, startAngle: 0 });
    expect(editor.setOptions).toHaveBeenLastCalledWith(expect.objectContaining({ curve: curve.value, curveHeight: textHeight }));
    await change('Bogenwinkel in Grad', '360');
    expect(curve.value.angle).toBe(-359);
    await change('Bogenwinkel in Grad', '0');
    await click('[aria-label="Krümmungsmodus"] button:nth-child(3)');
    expect(curve.value.angle).toBe(90);
    await click('button[aria-label="Krümmung"]');
    expect(host.querySelector('button[aria-label="Krümmung"]').classList.contains('active')).toBe(true);
    await click('button[aria-label="Krümmung"]');
    await change('Kreisrichtung', 'negative');
    await change('Startwinkel in Grad', '-45');
    expect(curve.value).toEqual({ mode: 'circle', angle: -90, startAngle: -45 });
    editor.options.onOverflow(true);
    await nextTick();
    expect(host.querySelector('[role="status"]')).not.toBeNull();
    expect(overflow).toHaveBeenLastCalledWith(true);
    editor.options.onOverflow(false);
    await nextTick();
    expect(host.querySelector('[role="status"]')).toBeNull();
    editor.options.onOverflow(true);
    await click('[aria-label="Krümmungsmodus"] button:nth-child(1)');
    expect(host.querySelector('[role="status"]')).toBeNull();
    await click('button[aria-label="Krümmung"]');
    expect(host.querySelector('button[aria-label="Krümmung"]').classList.contains('active')).toBe(false);
    await click('button[aria-label="Krümmung"]');
    curve.value = { mode: 'arc', angle: 30, startAngle: 12 };
    height.value = 10;
    await nextTick();
    expect(editor.setOptions).toHaveBeenLastCalledWith(expect.objectContaining({ curve: curve.value, curveHeight: 0 }));
    expect(host.querySelector('[aria-label="Bogenwinkel in Grad"]').value).toBe('30');
    curve.value.angle = -15;
    await nextTick();
    expect(host.querySelector('[aria-label="Bogenwinkel in Grad"]').value).toBe('-15');
    editor.options.onOverflow(true);
    curve.value.mode = 'none';
    await nextTick();
    expect(host.querySelector('[role="status"]')).toBeNull();
  });
});
