/**
 * SvgTextEditor - inline rich-text editor that renders native SVG <text>.
 * Independent of Vue and SVG.js.
 *
 * The editing view is already the final SVG (<text> per line, <tspan> per
 * style run). Cursor and selection use getExtentOfChar() on the same element,
 * so ending editing requires no conversion.
 */
import { getMessages, interpolate } from '../locales/index.js';

const SVG = 'http://www.w3.org/2000/svg';
const XML = 'http://www.w3.org/XML/1998/namespace';
const MIME = 'application/x-svg-text-editor';
const graphemeSegmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  : null;
const splitGraphemes = (text) => graphemeSegmenter
  ? Array.from(graphemeSegmenter.segment(text), ({ segment }) => segment)
  : Array.from(text);
let nextEditorId = 0;
const EFFECT_DEFAULTS = {
  effect: 'none', effectColor: '#000000', effectOffset: 4,
  effectAngle: 45, effectBlur: 4, effectOpacity: 0.5,
};
const EFFECT_KEYS = Object.keys(EFFECT_DEFAULTS);

const mk = (tag, attrs, parent) => {
  const n = document.createElementNS(SVG, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
};
const isSp = (c) => c === ' ' || c === '\t';
const isWord = (c) => c !== undefined && c !== '\n' && !isSp(c);

export class SvgTextEditor {
  /**
   * @param {SVGElement} parent  <svg> or <g> containing the editor's group
   * @param {object} opts  x, y (top left), width (null = no wrapping), fontFamily, fontSize,
   *   fill, lineHeight, align ('left'|'center'|'right'), runs | text, editing,
   *   onChange(runs), onSelection({start,end,format}), onBlur(), onFocus(), onEscape()
   */
  constructor(parent, opts = {}) {
    this.o = {
      x: 0, y: 0, width: null, fontFamily: 'sans-serif', fontSize: 16, fill: '#000', locale: 'en-us',
      outlineColor: '#808080', outlineWidth: 1, letterSpacing: 0,
      lineHeight: 1.25, align: 'left', caretColor: '#1a73e8', selectionColor: 'rgba(26,115,232,.3)',
      curve: { mode: 'none', angle: 90, startAngle: 0 }, curveHeight: null,
      text: '', runs: null, editing: false,
      onChange() {}, onSelection() {}, onOverflow() {}, onBlur() {}, onFocus() {}, onEscape: null,
    };
    this._merge(opts);
    this._setBase();
    this._pool = new Map(); // Style interning
    this._mc = new Map(); // Measurement cache
    this.chars = []; this.st = []; this.lines = [];
    this.anchor = this.head = 0;
    this.goalX = null; this.affEnd = false; this.pend = null; this.comp = null;
    this.undo = []; this.redo = []; this.editing = false;
    this._effectId = `svg-rte-${++nextEditorId}`;

    this.g = mk('g', { class: 'svg-text-editor' }, parent);
    this.hit = mk('rect', { fill: 'transparent', 'pointer-events': 'none' }, this.g);
    this.gSel = mk('g', { 'pointer-events': 'none' }, this.g);
    this.gText = mk('g', {}, this.g);
    this.caret = mk('line', { stroke: this.o.caretColor, 'stroke-width': 1.5, visibility: 'hidden', 'pointer-events': 'none' }, this.g);
    this.meas = mk('text', { visibility: 'hidden', 'pointer-events': 'none', style: 'white-space:pre' }, this.g);
    this.meas.setAttributeNS(XML, 'xml:space', 'preserve');

    this._load(this.o.runs || [{ text: this.o.text }]);
    this._render();
    if (this.o.editing) this.startEditing();
    // Recalculate measurements after fonts load.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { if (this.g.isConnected) this.refresh(); });
    }
  }

  /* ───────────── public API ───────────── */

  get textGroup() { return this.gText; } // Contains the final native <text> elements.
  getText() { return this.chars.join(''); }
  insertText(text, format) { this._insertText(String(text), false, format); this.focus(); }

  getRuns(a = 0, b = this.chars.length) {
    const out = [];
    for (let i = a; i < b; i++) {
      const s = this.st[i], last = out[out.length - 1];
      if (last && last._s === s) last.text += this.chars[i];
      else out.push({ _s: s, text: this.chars[i] });
    }
    return out.map(({ _s, text }) => { const { key, ...p } = _s; return { text, ...p }; });
  }

  getLayoutSnapshot() {
    if (this.curveLayout) {
      return {
        version: 2,
        layout: {
          x: this.o.x, y: this.o.y, width: this.o.width, height: this.o.curveHeight,
          align: this.o.align, curve: { ...this.o.curve },
        },
        path: this.curveLayout.d,
        overflow: this.overflow,
        runs: this.getRuns(),
      };
    }
    const round = (value) => Math.round(value * 1000) / 1000;
    const styles = [];
    const styleIds = new Map();
    const styleId = (value) => {
      let id = styleIds.get(value);
      if (id === undefined) {
        const { key, ...publicStyle } = value;
        id = styles.length;
        styles.push(publicStyle);
        styleIds.set(value, id);
      }
      return id;
    };
    const lines = this.lines.map((line) => {
      const xs = this._xs(line);
      const segments = [];
      let i = line.s;
      while (i < line.e) {
        const start = i;
        if (isSp(this.chars[i])) {
          while (i < line.e && isSp(this.chars[i])) i++;
        } else {
          while (i < line.e && !isSp(this.chars[i])) i++;
          while (i < line.e && isSp(this.chars[i])) i++;
        }

        const fragments = [];
        let k = start;
        while (k < i) {
          let end = k + 1;
          while (end < i && this.st[end] === this.st[k]) end++;
          const x1 = xs[k - line.s], x2 = xs[end - line.s];
          fragments.push({
            text: this.chars.slice(k, end).join(''),
            x: round(x1),
            width: round(Math.abs(x2 - x1)),
            styleId: styleId(this.st[k]),
          });
          k = end;
        }

        const x1 = xs[start - line.s], x2 = xs[i - line.s];
        segments.push({
          text: this.chars.slice(start, i).join(''),
          start,
          end: i,
          x: round(x1),
          width: round(Math.abs(x2 - x1)),
          fragments,
        });
      }
      return {
        start: line.s,
        end: line.e,
        top: round(line.y),
        baseline: round(line.base),
        height: round(line.h),
        paragraphEnd: line.hard,
        segments,
      };
    });

    return {
      version: 1,
      layout: {
        x: this.o.x,
        y: this.o.y,
        width: this.o.width,
        height: round(this.height),
        fontFamily: this.o.fontFamily,
        fontSize: this.o.fontSize,
        fill: this.o.fill,
        lineHeight: this.o.lineHeight,
        align: this.o.align,
      },
      styles,
      lines,
    };
  }

  setRuns(runs) { this._load(runs); this.refresh(); }
  setText(text) { this.setRuns([{ text }]); }
  refresh() { this._mc.clear(); this._render(); this._update(); }

  setOptions(patch) {
    const old = this.base;
    this._merge(patch);
    this._setBase();
    this.caret.setAttribute('stroke', this.o.caretColor);
    // Characters still using the old defaults follow the new defaults.
    for (let i = 0; i < this.st.length; i++) {
      const s = this.st[i], q = {};
      if (s.size === old.size) q.size = this.base.size;
      if (s.family === old.family) q.family = this.base.family;
      if (s.fill === old.fill) q.fill = this.base.fill;
      if (s.outlineColor === old.outlineColor) q.outlineColor = this.base.outlineColor;
      if (s.outlineWidth === old.outlineWidth) q.outlineWidth = this.base.outlineWidth;
      if (s.letterSpacing === old.letterSpacing) q.letterSpacing = this.base.letterSpacing;
      this.st[i] = this._style({ ...s, ...q });
    }
    this.refresh();
  }

  startEditing({ focus = true } = {}) {
    if (this.editing) return;
    this.editing = true;
    this.hit.setAttribute('pointer-events', 'all');
    const ta = (this.ta = document.createElement('textarea'));
    Object.assign(ta.style, {
      position: 'fixed', left: '0px', top: '0px', width: '1px', height: '1px', opacity: '0',
      padding: '0', border: '0', outline: 'none', resize: 'none', overflow: 'hidden',
      pointerEvents: 'none', font: '16px sans-serif', zIndex: '-1',
    });
    ta.setAttribute('autocapitalize', 'off'); ta.setAttribute('autocomplete', 'off');
    ta.setAttribute('autocorrect', 'off'); ta.spellcheck = false; ta.setAttribute('aria-label', getMessages(this.o.locale).editor.text);
    document.body.appendChild(ta);

    this._on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); (this._offs ||= []).push(() => t.removeEventListener(ev, fn, opt)); };
    this._on(ta, 'keydown', (e) => this._key(e));
    this._on(ta, 'input', () => this._input());
    this._on(ta, 'beforeinput', (e) => this._beforeInput(e));
    this._on(ta, 'compositionstart', () => this._compStart());
    this._on(ta, 'compositionend', (e) => this._compEnd(e));
    this._on(ta, 'copy', (e) => this._copy(e, false));
    this._on(ta, 'cut', (e) => this._copy(e, true));
    this._on(ta, 'paste', (e) => this._paste(e));
    this._on(ta, 'focus', (e) => this.o.onFocus(this, e));
    this._on(ta, 'blur', (e) => this.o.onBlur(this, e));
    this._on(this.g, 'pointerdown', (e) => this._down(e));
    this._on(this.g, 'mousedown', (e) => e.preventDefault()); // Keep focus in the editor.

    this._blink = this.caret.animate
      ? this.caret.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5001 }, { opacity: 0 }], { duration: 1060, iterations: Infinity })
      : null;
    if (focus) ta.focus({ preventScroll: true });
    this._update();
  }

  stopEditing() {
    if (!this.editing) return;
    this.editing = false;
    (this._offs || []).forEach((f) => f()); this._offs = [];
    this._dragOff && this._dragOff();
    this.ta.remove(); this.ta = null;
    this._blink && this._blink.cancel();
    this.caret.setAttribute('visibility', 'hidden');
    this.gSel.textContent = '';
    this.hit.setAttribute('pointer-events', 'none');
    this.comp = null;
  }

  /** Stops editing without changing the SVG. */
  commit() {
    this.stopEditing();
    return { runs: this.getRuns(), group: this.gText, bbox: this._bbox() };
  }

  destroy() { this.stopEditing(); this.g.remove(); }
  focus() { this.ta && this.ta.focus({ preventScroll: true }); }
  selectAll() { this.anchor = 0; this.head = this.chars.length; this.pend = null; this._update(); }

  /** Formats the selection or subsequently typed text, e.g. {bold:true}, {fill:'#f00'}, {size:24}. */
  format(patch) {
    const [a, b] = this._rng();
    if (a === b) { this.pend = { ...this.pend, ...patch }; this._update(); return; }
    this._snap(false);
    for (let i = a; i < b; i++) this.st[i] = this._style({ ...this.st[i], ...patch });
    this._render(); this._update(); this.o.onChange(this.getRuns());
  }
  toggle(prop) { this.format({ [prop]: !this.getFormat()[prop] }); }
  getFormat() {
    const [a, b] = this._rng();
    if (a === b) return { ...this._ctxStyle(), mixed: {} };
    const f = { ...this.st[a] };
    const mixed = {};
    const keys = [
      'bold', 'italic', 'underline', 'strike', 'outline',
      'fill', 'outlineColor', 'outlineWidth', 'letterSpacing', 'size', 'family',
      ...EFFECT_KEYS,
    ];
    for (let i = a + 1; i < b; i++) {
      for (const k of keys) {
        if (this.st[i][k] !== this.st[a][k]) mixed[k] = true;
      }
    }
    for (const k of ['bold', 'italic', 'underline', 'strike', 'outline']) {
      if (mixed[k]) f[k] = false;
    }
    return { ...f, mixed };
  }
  undoOp() { const s = this.undo.pop(); if (s) { this.redo.push(this._shot()); this._restore(s); } }
  redoOp() { const s = this.redo.pop(); if (s) { this.undo.push(this._shot()); this._restore(s); } }

  /* ───────────── Model ───────────── */

  _merge(o) {
    const messages = getMessages(o.locale ?? this.o.locale);
    if (o.curve !== undefined) {
      const curve = { ...this.o.curve, ...o.curve };
      if (!['none', 'arc', 'circle'].includes(curve.mode)
        || !Number.isFinite(curve.angle) || Math.abs(curve.angle) > 359
        || !Number.isFinite(curve.startAngle)) throw new RangeError(messages.core.curveSettings);
      o = { ...o, curve };
    }
    if (o.curveHeight != null && (!Number.isFinite(o.curveHeight) || o.curveHeight < 0)) {
      throw new RangeError(messages.core.curveHeight);
    }
    for (const k in o) if (o[k] !== undefined) this.o[k] = o[k];
    if (this.ta) this.ta.setAttribute('aria-label', messages.editor.text);
  }
  _setBase() {
    const o = this.o;
    this.base = {
      bold: false, italic: false, underline: false, strike: false, outline: false,
      fill: o.fill, outlineColor: o.outlineColor, outlineWidth: o.outlineWidth,
      letterSpacing: o.letterSpacing, size: o.fontSize, family: o.fontFamily,
      ...EFFECT_DEFAULTS,
    };
  }
  _style(p) {
    const s = { ...this.base };
    for (const k in p) if (p[k] !== undefined && k !== 'key') s[k] = p[k];
    s.bold = !!s.bold; s.italic = !!s.italic; s.underline = !!s.underline; s.strike = !!s.strike;
    s.outline = !!s.outline;
    s.outlineWidth = Math.max(0, Number(s.outlineWidth) || 0);
    s.letterSpacing = Number(s.letterSpacing) || 0;
    if (!['none', 'shadow', 'glow', 'echo'].includes(s.effect)) {
      throw new RangeError(interpolate(getMessages(this.o.locale).core.unknownEffect, { effect: s.effect }));
    }
    for (const k of ['effectOffset', 'effectAngle', 'effectBlur', 'effectOpacity']) {
      s[k] = Number(s[k]);
      if (!Number.isFinite(s[k])) throw new RangeError(interpolate(getMessages(this.o.locale).core.invalidEffectValue, { key: k }));
    }
    s.effectOffset = Math.max(0, s.effectOffset);
    s.effectBlur = Math.max(0, s.effectBlur);
    s.effectOpacity = Math.max(0, Math.min(1, s.effectOpacity));
    const key = [
      +s.bold, +s.italic, +s.underline, +s.strike, +s.outline,
      s.fill, s.outlineColor, s.outlineWidth, s.letterSpacing, s.size, s.family,
      ...EFFECT_KEYS.map((k) => s[k]),
    ].join('|');
    let r = this._pool.get(key);
    if (!r) { r = Object.freeze({ ...s, key }); this._pool.set(key, r); }
    return r;
  }
  _load(runs) {
    this.chars = []; this.st = [];
    for (const r of runs) {
      const { text = '', ...p } = r, s = this._style(p);
      for (const c of splitGraphemes(String(text).replace(/\r\n?/g, '\n'))) { this.chars.push(c); this.st.push(s); }
    }
    this.anchor = Math.min(this.anchor, this.chars.length);
    this.head = Math.min(this.head, this.chars.length);
  }
  _rng() { return this.anchor < this.head ? [this.anchor, this.head] : [this.head, this.anchor]; }
  _ctxStyle() {
    const [a, b] = this._rng();
    const base = a !== b ? this.st[a] : this.st[a - 1] || this.st[a] || this._style({});
    return this.pend ? this._style({ ...base, ...this.pend }) : base;
  }

  /* ───────────── Layout ───────────── */

  _applyStyle(n, s) {
    n.setAttribute('font-family', s.family); n.setAttribute('font-size', s.size);
    n.setAttribute('font-weight', s.bold ? 'bold' : 'normal'); n.setAttribute('font-style', s.italic ? 'italic' : 'normal');
    n.setAttribute('fill', s.fill);
    n.setAttribute('stroke', s.outline ? s.outlineColor : 'none');
    n.setAttribute('stroke-width', s.outline ? s.outlineWidth : 0);
    n.setAttribute('stroke-linejoin', 'round');
    n.setAttribute('paint-order', 'stroke fill');
    n.setAttribute('letter-spacing', s.letterSpacing);
    n.setAttribute('text-decoration', [s.underline && 'underline', s.strike && 'line-through'].filter(Boolean).join(' ') || 'none');
  }
  _measure(text, s) {
    const k = s.key + '\u0000' + text;
    let w = this._mc.get(k);
    if (w === undefined) {
      this._applyStyle(this.meas, s); this.meas.textContent = text;
      w = this.meas.getComputedTextLength(); this._mc.set(k, w);
    }
    return w;
  }
  _range(a, b) {
    let w = 0, i = a;
    while (i < b) {
      let j = i + 1;
      while (j < b && this.st[j] === this.st[i]) j++;
      const text = this.chars.slice(i, j).join('');
      w += this._measure(this.o.curve.mode === 'none' ? text : text.replace(/\n/g, ' '), this.st[i]);
      i = j;
    }
    return w;
  }
  _wrap(s, e, W, push) {
    if (!W || s === e) { push(s, e, true); return; }
    const c = this.chars;
    let ls = s, lw = 0, i = s, hasWord = false;
    while (i < e) {
      let j = i; const sp = isSp(c[i]);
      while (j < e && isSp(c[j]) === sp) j++;
      const w = this._range(i, j);
      if (sp || lw + w <= W) { lw += w; i = j; if (!sp) hasWord = true; } // Keep spaces at the end of the line.
      else if (hasWord) { push(ls, i, false); ls = i; lw = 0; hasWord = false; }
      else { // Split a word longer than the line at character boundaries.
        let k = i;
        while (k < j) {
          const next = k + 1;
          if (lw + this._range(i, next) > W && k > i) break;
          k = next;
        }
        push(ls, k, false); ls = k; lw = 0; i = k; hasWord = false;
      }
    }
    push(ls, e, true);
  }
  _curveGeometry() {
    const { x, y, curve, curveHeight } = this.o;
    const width = this.o.width ?? Math.max(this._range(0, this.chars.length), 200);
    const height = curveHeight ?? width;
    const direction = curve.angle < 0 ? -1 : 1;
    const middleX = x + width / 2, middleY = y + height / 2;
    const maxSize = this.st.reduce((max, style) => Math.max(max, style.size), this.base.size);
    const availableWidth = Math.max(0.01, width - 2 * maxSize);
    const availableHeight = Math.max(0.01, height - 2 * maxSize);
    let cx, cy, radius, start, sweep;
    if (curve.mode === 'circle') {
      radius = Math.min(availableWidth, availableHeight) / 2;
      cx = middleX; cy = middleY;
      start = (curve.startAngle - 90) * Math.PI / 180;
      sweep = direction * Math.PI * 2;
    } else {
      sweep = curve.angle * Math.PI / 180;
      if (Math.abs(sweep) < 1e-8) {
        const left = middleX - availableWidth / 2;
        return {
          d: `M ${left} ${middleY} L ${left + availableWidth} ${middleY}`,
          length: availableWidth, width, height,
          point: (distance) => ({ x: left + distance, y: middleY, dx: 1, dy: 0 }),
        };
      }
      start = -direction * Math.PI / 2 - sweep / 2;
      const angles = [start, start + sweep];
      for (let k = -4; k <= 4; k++) {
        const angle = k * Math.PI / 2;
        const position = (angle - start) / sweep;
        if (position > 0 && position < 1) angles.push(angle);
      }
      const xs = angles.map((angle) => Math.cos(angle));
      const ys = angles.map((angle) => Math.sin(angle));
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      radius = Math.min(availableWidth / (maxX - minX), availableHeight / (maxY - minY));
      cx = middleX - radius * (minX + maxX) / 2;
      cy = middleY - radius * (minY + maxY) / 2;
    }
    const at = (angle) => ({ x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
    const point = (distance) => {
      const angle = start + direction * distance / radius;
      return { ...at(angle), dx: -direction * Math.sin(angle), dy: direction * Math.cos(angle) };
    };
    const first = at(start), end = at(start + sweep);
    const flag = direction > 0 ? 1 : 0;
    let d = `M ${first.x} ${first.y} `;
    if (curve.mode === 'circle') {
      const halfway = at(start + sweep / 2);
      d += `A ${radius} ${radius} 0 0 ${flag} ${halfway.x} ${halfway.y} `
        + `A ${radius} ${radius} 0 0 ${flag} ${first.x} ${first.y}`;
    } else {
      d += `A ${radius} ${radius} 0 ${Math.abs(sweep) > Math.PI ? 1 : 0} ${flag} ${end.x} ${end.y}`;
    }
    return { d, length: radius * Math.abs(sweep), width, height, point };
  }
  _layout() {
    const { chars, st, o } = this, n = chars.length, lines = [];
    if (o.curve.mode !== 'none') {
      const size = st.reduce((max, style) => Math.max(max, style.size), this.base.size);
      this.height = o.curveHeight ?? o.width ?? size * o.lineHeight;
      this.lines = [{ s: 0, e: n, hard: true, y: o.y, h: size * o.lineHeight, size, base: o.y }];
      return;
    }
    let y = o.y;
    const push = (s, e, hard) => {
      let size = 0;
      for (let k = s; k < e; k++) size = Math.max(size, st[k].size);
      if (!size) size = (st[s] || st[s - 1] || this.base).size;
      const h = size * o.lineHeight;
      lines.push({ s, e, hard, y, h, size, base: y + h / 2 + size * 0.32 });
      y += h;
    };
    let ps = 0;
    for (let p = 0; p <= n; p++) if (p === n || chars[p] === '\n') { this._wrap(ps, p, o.width, push); ps = p + 1; }
    this.lines = lines; this.height = y - o.y;
  }
  _render() {
    this._layout();
    this.curveLayout = this.o.curve.mode === 'none' ? null : this._curveGeometry();
    const { o } = this, W = o.width;
    const anchor = o.align === 'center' ? 'middle' : o.align === 'right' ? 'end' : 'start';
    const ax = W ? o.x + (o.align === 'center' ? W / 2 : o.align === 'right' ? W : 0) : o.x;
    this.gText.textContent = '';
    const filters = new Map();
    let defs;
    let textParent = this.gText;
    if (this.curveLayout) {
      defs = mk('defs', {}, this.gText);
      const pathId = `${this._effectId}-curve`;
      mk('path', { id: pathId, d: this.curveLayout.d }, defs);
      this.curveLayout.pathId = pathId;
      if (W != null && o.curveHeight != null) {
        const clipId = `${this._effectId}-clip`;
        const clip = mk('clipPath', { id: clipId, clipPathUnits: 'userSpaceOnUse' }, defs);
        mk('rect', { x: o.x, y: o.y, width: W, height: o.curveHeight }, clip);
        textParent = mk('g', { 'clip-path': `url(#${clipId})` }, this.gText);
      }
    }
    const effectFilter = (s) => {
      if (filters.has(s)) return filters.get(s);
      if (!defs) defs = mk('defs', {}, this.gText);
      const id = `${this._effectId}-effect-${filters.size}`;
      const padding = s.effectOffset * 2 + s.effectBlur * 3 + s.outlineWidth + 4;
      const width = this.lines.reduce((max, l) => Math.max(max, this._range(l.s, l.e)), W || 0);
      const filter = mk('filter', {
        id, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB',
        x: this.curveLayout ? o.x - width - padding : ax - (anchor === 'end' ? width : anchor === 'middle' ? width / 2 : 0) - padding,
        y: o.y - (this.curveLayout ? width : 0) - padding,
        width: width * (this.curveLayout ? 3 : 1) + padding * 2,
        height: this.height + (this.curveLayout ? width * 2 : 0) + padding * 2,
      }, defs);
      const angle = s.effectAngle * Math.PI / 180;
      const dx = s.effect === 'glow' ? 0 : Math.cos(angle) * s.effectOffset;
      const dy = s.effect === 'glow' ? 0 : Math.sin(angle) * s.effectOffset;
      const layers = s.effect === 'echo' ? [2, 1] : [1];
      for (const layer of layers) {
        mk('feGaussianBlur', {
          in: 'SourceAlpha', stdDeviation: s.effect === 'echo' ? 0 : s.effectBlur,
          result: 'blur',
        }, filter);
        mk('feOffset', { in: 'blur', dx: dx * layer, dy: dy * layer, result: 'offset' }, filter);
        mk('feFlood', {
          'flood-color': s.effectColor, 'flood-opacity': s.effectOpacity / layer, result: 'color',
        }, filter);
        mk('feComposite', { in: 'color', in2: 'offset', operator: 'in', result: `layer-${layer}` }, filter);
      }
      const merge = mk('feMerge', {}, filter);
      for (const layer of layers) mk('feMergeNode', { in: `layer-${layer}` }, merge);
      mk('feMergeNode', { in: 'SourceGraphic' }, merge);
      filters.set(s, `url(#${id})`);
      return filters.get(s);
    };
    for (const l of this.lines) {
      const t = mk('text', this.curveLayout ? { 'text-anchor': anchor } : { x: ax, y: l.base, 'text-anchor': anchor }, textParent);
      t.setAttributeNS(XML, 'xml:space', 'preserve');
      Object.assign(l, { node: t, ax, xs: null, offs: [] });
      const content = this.curveLayout
        ? mk('textPath', { href: `#${this.curveLayout.pathId}`, startOffset: anchor === 'middle' ? '50%' : anchor === 'end' ? '100%' : '0%' }, t)
        : t;
      let off = 0, codePointOff = 0, i = l.s;
      const codePointOffsets = [];
      const spanFilters = [];
      while (i < l.e) {
        let j = i + 1;
        while (j < l.e && this.st[j] === this.st[i]) j++;
        let str = '';
        for (let k = i; k < j; k++) {
          l.offs.push(off);
          codePointOffsets.push(codePointOff);
          off += this.chars[k].length;
          codePointOff += Array.from(this.chars[k]).length;
          str += this.curveLayout && this.chars[k] === '\n' ? ' ' : this.chars[k];
        }
        const ts = mk('tspan', {}, content); this._applyStyle(ts, this.st[i]); ts.textContent = str;
        spanFilters.push(this.st[i].effect !== 'none' ? effectFilter(this.st[i]) : null);
        i = j;
      }
      const layers = new Set(spanFilters.filter(Boolean));
      if (layers.size === 1 && spanFilters.every((filter) => filter === spanFilters[0])) {
        t.setAttribute('filter', spanFilters[0]);
      } else if (layers.size) {
        // Firefox ignores filters on tspan. Keep complete text layout in each effect layer.
        for (const filter of layers) {
          const layer = t.cloneNode(true);
          layer.setAttribute('filter', filter);
          layer.querySelectorAll('tspan').forEach((span, index) => {
            if (spanFilters[index] !== filter) span.setAttribute('visibility', 'hidden');
          });
          textParent.appendChild(layer);
        }
        t.querySelectorAll('tspan').forEach((span, index) => {
          if (spanFilters[index]) span.setAttribute('visibility', 'hidden');
        });
      }
      const addressableChars = t.getNumberOfChars();
      if (addressableChars !== off) {
        l.offs = addressableChars === l.e - l.s
          ? l.offs.map((_, k) => k)
          : codePointOffsets;
        l.endOff = addressableChars === l.e - l.s
          ? l.e - l.s - 1
          : codePointOff - 1;
      } else {
        l.endOff = off - 1;
      }
    }
    if (this.curveLayout) this._curvePositions();
    else this._setOverflow(false);
    const bb = this._bbox();
    this.hit.setAttribute('x', W ? o.x : bb.x - 4);
    this.hit.setAttribute('y', o.y);
    this.hit.setAttribute('width', Math.max(W || bb.width + 8, 8));
    this.hit.setAttribute('height', Math.max(this.height, 1));
  }
  _bbox() { try { return this.gText.getBBox(); } catch (e) { return { x: this.o.x, y: this.o.y, width: 0, height: this.height }; } }

  _setOverflow(value) {
    if (this.overflow !== value) {
      this.overflow = value;
      this.o.onOverflow(value);
    }
  }
  _curvePositions() {
    const layout = this.curveLayout, count = this.chars.length;
    const total = this._range(0, count);
    const ratio = this.o.align === 'center' ? 0.5 : this.o.align === 'right' ? 1 : 0;
    const offset = (layout.length - total) * ratio;
    layout.positions = [];
    for (let i = 0; i <= count; i++) {
      const distance = offset + this._range(0, i);
      const p = layout.point(Math.max(0, Math.min(layout.length, distance)));
      const size = (this.st[i] || this.st[i - 1] || this.base).size;
      layout.positions.push({ ...p, size, distance });
    }
    let overflow = offset < -0.01 || offset + total > layout.length + 0.01;
    if (count && this.o.width != null && this.o.curveHeight != null) {
      const { x, y } = this.o;
      for (const p of layout.positions) {
        for (const factor of [-0.8, 0.2]) {
          const px = p.x - p.dy * p.size * factor;
          const py = p.y + p.dx * p.size * factor;
          if (px < x - 0.01 || px > x + layout.width + 0.01
            || py < y - 0.01 || py > y + layout.height + 0.01) overflow = true;
        }
      }
    }
    this._setOverflow(overflow);
  }

  /** Horizontal character boundaries of a line, directly from the rendering engine. */
  _xs(l) {
    if (l.xs) return l.xs;
    const n = l.e - l.s, xs = [];
    if (!n) xs.push(l.ax);
    else {
      for (let k = 0; k < n; k++) xs.push(l.node.getExtentOfChar(l.offs[k]).x);
      const last = l.node.getExtentOfChar(l.endOff);
      xs.push(last.x + last.width);
    }
    return (l.xs = xs);
  }
  _lineAt(idx) {
    const L = this.lines;
    for (let k = 0; k < L.length; k++) {
      const l = L[k];
      if (idx < l.e || (idx === l.e && (l.hard || this.affEnd || k === L.length - 1))) return k;
    }
    return L.length - 1;
  }
  _caret(idx) {
    const l = this.lines[this._lineAt(idx)];
    return { x: this._xs(l)[idx - l.s], y: l.y, h: l.h, l };
  }
  _idxAt(l, x) {
    const xs = this._xs(l);
    let best = 0, d = Infinity;
    for (let k = 0; k < xs.length; k++) { const dd = Math.abs(xs[k] - x); if (dd < d) { d = dd; best = k; } }
    return l.s + best;
  }
  _hit(e) {
    const m = this.g.getScreenCTM();
    if (!m) return { i: this.head, aff: false };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    if (this.curveLayout) {
      let index = 0, distance = Infinity;
      for (const [i, position] of this.curveLayout.positions.entries()) {
        const d = Math.hypot(position.x - p.x, position.y - p.y);
        if (d < distance) { distance = d; index = i; }
      }
      return { i: index, aff: false };
    }
    const L = this.lines;
    let li = L.findIndex((l) => p.y < l.y + l.h);
    if (li < 0) li = L.length - 1;
    const i = this._idxAt(L[li], p.x);
    return { i, aff: i === L[li].e && !L[li].hard };
  }

  /* ───────────── Cursor, selection, display ───────────── */

  _update() {
    if (!this.editing) return;
    const [a, b] = this._rng();
    this.gSel.textContent = '';
    if (this.curveLayout) {
      const positions = this.curveLayout.positions;
      const edge = (p, factor) => ({
        x: p.x - p.dy * p.size * factor,
        y: p.y + p.dx * p.size * factor,
      });
      for (let i = a; i < b; i++) {
        const points = [edge(positions[i], -0.8), edge(positions[i + 1], -0.8),
          edge(positions[i + 1], 0.2), edge(positions[i], 0.2)];
        mk('polygon', { points: points.map((p) => `${p.x},${p.y}`).join(' '), fill: this.o.selectionColor }, this.gSel);
      }
      const p = positions[this.head], top = edge(p, -0.8), bottom = edge(p, 0.2);
      this.caret.setAttribute('x1', top.x); this.caret.setAttribute('y1', top.y);
      this.caret.setAttribute('x2', bottom.x); this.caret.setAttribute('y2', bottom.y);
      this.caret.setAttribute('visibility', a === b ? 'visible' : 'hidden');
      if (this._blink) this._blink.currentTime = 0;
      const m = this.g.getScreenCTM();
      if (m && this.ta) {
        const screen = new DOMPoint(bottom.x, bottom.y).matrixTransform(m);
        this.ta.style.left = screen.x + 'px'; this.ta.style.top = screen.y + 'px';
      }
      this.o.onSelection({ start: a, end: b, format: this.getFormat() });
      return;
    }
    if (a !== b) {
      for (const l of this.lines) {
        const s = Math.max(a, l.s), e = Math.min(b, l.e);
        const nl = l.hard && a <= l.e && b > l.e && l.e < this.chars.length; // The newline is selected too.
        if (s > e || (s === e && !nl)) continue;
        const xs = this._xs(l), x1 = xs[s - l.s], x2 = xs[e - l.s] + (nl ? l.size * 0.3 : 0);
        mk('rect', { x: Math.min(x1, x2), y: l.y, width: Math.abs(x2 - x1), height: l.h, fill: this.o.selectionColor }, this.gSel);
      }
    }
    const c = this._caret(this.head);
    this.caret.setAttribute('x1', c.x); this.caret.setAttribute('x2', c.x);
    this.caret.setAttribute('y1', c.y); this.caret.setAttribute('y2', c.y + c.h);
    this.caret.setAttribute('visibility', a === b ? 'visible' : 'hidden');
    if (this._blink) this._blink.currentTime = 0;
    const m = this.g.getScreenCTM();
    if (m && this.ta) { // Position the textarea at the cursor for the IME window.
      const p = new DOMPoint(c.x, c.y + c.h).matrixTransform(m);
      this.ta.style.left = p.x + 'px'; this.ta.style.top = p.y + 'px';
    }
    this.o.onSelection({ start: a, end: b, format: this.getFormat() });
  }
  _moveTo(idx, o = {}) {
    this.affEnd = !!o.affEnd;
    this.head = idx;
    if (!o.extend) this.anchor = idx;
    if (!o.keepGoal) this.goalX = null;
    this.pend = null;
    this._update();
  }
  _vert(dir, extend) {
    const L = this.lines, li = this._lineAt(this.head);
    if (this.goalX == null) this.goalX = this._caret(this.head).x;
    const t = li + dir;
    if (t < 0) return this._moveTo(0, { extend, keepGoal: true });
    if (t >= L.length) return this._moveTo(this.chars.length, { extend, keepGoal: true });
    const idx = this._idxAt(L[t], this.goalX);
    this._moveTo(idx, { extend, keepGoal: true, affEnd: idx === L[t].e && !L[t].hard });
  }
  _wordL(i) {
    const c = this.chars;
    if (i > 0 && c[i - 1] === '\n') return i - 1;
    while (i > 0 && isSp(c[i - 1])) i--;
    while (i > 0 && isWord(c[i - 1])) i--;
    return i;
  }
  _wordR(i) {
    const c = this.chars, n = c.length;
    if (i < n && c[i] === '\n') return i + 1;
    while (i < n && isWord(c[i])) i++;
    while (i < n && isSp(c[i])) i++;
    return i;
  }

  /* ───────────── Editing ───────────── */

  _splice(a, b, cs, ss) {
    this.chars.splice(a, b - a, ...cs); this.st.splice(a, b - a, ...ss);
    this.anchor = this.head = a + cs.length;
    this.affEnd = false; this.pend = null; this.goalX = null;
    this._render(); this._update(); this.o.onChange(this.getRuns());
  }
  _replace(a, b, cs, ss, merge) { this._snap(merge); this._splice(a, b, cs, ss); }
  _insertText(str, merge = true, format) {
    str = str.replace(/\r\n?/g, '\n');
    if (!str) return;
    const [a, b] = this._rng(), currentStyle = this._ctxStyle();
    const s = format ? this._style({ ...currentStyle, ...format }) : currentStyle;
    const cs = splitGraphemes(str);
    this._replace(a, b, cs, cs.map(() => s), merge);
    if (format && format.family && format.family !== currentStyle.family) {
      this.pend = currentStyle;
      this._update();
    }
  }
  _insertRuns(runs) {
    const cs = [], ss = [];
    for (const r of runs) {
      const { text = '', ...p } = r, s = this._style(p);
      for (const c of splitGraphemes(text)) { cs.push(c); ss.push(s); }
    }
    const [a, b] = this._rng();
    this._replace(a, b, cs, ss, false);
  }
  _del(dir, word) {
    let [a, b] = this._rng();
    const n = this.chars.length;
    if (a === b) {
      if (dir < 0) { if (!a) return; a = word ? this._wordL(a) : a - 1; }
      else { if (b >= n) return; b = word ? this._wordR(b) : b + 1; }
    }
    this._replace(a, b, [], [], b - a === 1);
  }
  _shot() { return { chars: this.chars.slice(), st: this.st.slice(), a: this.anchor, f: this.head }; }
  _snap(merge) {
    const now = Date.now();
    if (merge && this._lastMerge && now - this._lastMerge < 700) { this._lastMerge = now; return; }
    this.undo.push(this._shot());
    if (this.undo.length > 200) this.undo.shift();
    this.redo = []; this._lastMerge = merge ? now : 0;
  }
  _restore(s) {
    this.chars = s.chars.slice(); this.st = s.st.slice(); this.anchor = s.a; this.head = s.f;
    this.pend = null; this._lastMerge = 0;
    this._render(); this._update(); this.o.onChange(this.getRuns());
  }
  _selectWord(i) {
    const c = this.chars, ref = i < c.length ? i : i - 1;
    if (ref < 0) return;
    const cls = (k) => (c[k] === '\n' ? 2 : isSp(c[k]) ? 1 : 0), t = cls(ref);
    let a = ref, b = ref + 1;
    if (t !== 2) { while (a > 0 && cls(a - 1) === t) a--; while (b < c.length && cls(b) === t) b++; }
    this.anchor = a; this.head = b; this.pend = null; this._update();
  }
  _selectPara(i) {
    const c = this.chars;
    let a = i, b = i;
    while (a > 0 && c[a - 1] !== '\n') a--;
    while (b < c.length && c[b] !== '\n') b++;
    this.anchor = a; this.head = b; this.pend = null; this._update();
  }

  /* ───────────── Input events (hidden <textarea>) ───────────── */

  _key(e) {
    if (e.isComposing || e.keyCode === 229) return;
    const k = e.key, sh = e.shiftKey, word = e.ctrlKey || e.altKey, doc = e.ctrlKey || e.metaKey;
    const f = this.head, n = this.chars.length, [a, b] = this._rng(), col = a === b;
    const L = this.lines[this._lineAt(f)];
    let used = true;
    if (k === 'ArrowLeft') this._moveTo(!sh && !col ? a : word ? this._wordL(f) : Math.max(0, f - 1), { extend: sh });
    else if (k === 'ArrowRight') this._moveTo(!sh && !col ? b : word ? this._wordR(f) : Math.min(n, f + 1), { extend: sh });
    else if (k === 'ArrowUp') this._vert(-1, sh);
    else if (k === 'ArrowDown') this._vert(1, sh);
    else if (k === 'Home') this._moveTo(doc ? 0 : L.s, { extend: sh });
    else if (k === 'End') this._moveTo(doc ? n : L.e, { extend: sh, affEnd: !doc && !L.hard });
    else if (k === 'Backspace') this._del(-1, word);
    else if (k === 'Delete') this._del(1, word);
    else if (k === 'Enter') this._insertText('\n', false);
    else if (k === 'Escape') this.o.onEscape && this.o.onEscape(this);
    else if (doc && !e.altKey) {
      const kk = k.toLowerCase();
      if (kk === 'a') this.selectAll();
      else if (kk === 'b') this.toggle('bold');
      else if (kk === 'i') this.toggle('italic');
      else if (kk === 'u') this.toggle('underline');
      else if (kk === 'z') (sh ? this.redoOp() : this.undoOp());
      else if (kk === 'y') this.redoOp();
      else {
        used = false;
        if ((kk === 'c' || kk === 'x') && !col) { // Select textarea content so the copy event fires.
          this.ta.value = this.chars.slice(a, b).join(''); this.ta.select();
          setTimeout(() => { if (this.ta) this.ta.value = ''; }, 0);
        }
      }
    } else used = false;
    if (used) e.preventDefault();
  }
  _beforeInput(e) { // Mobile keyboards may send Backspace/Enter only through beforeinput.
    if (this.comp) return;
    const t = e.inputType;
    if (t === 'deleteContentBackward') { e.preventDefault(); this._del(-1, false); }
    else if (t === 'deleteContentForward') { e.preventDefault(); this._del(1, false); }
    else if (t === 'insertLineBreak' || t === 'insertParagraph') { e.preventDefault(); this._insertText('\n', false); }
  }
  _input() {
    if (this.comp) { this._compUpdate(this.ta.value); return; }
    const v = this.ta.value; this.ta.value = '';
    if (v) this._insertText(v);
  }
  _compStart() {
    const [a, b] = this._rng(), style = this._ctxStyle();
    this._snap(false);
    if (a !== b) this._splice(a, b, [], []);
    this.comp = { start: a, len: 0, style };
  }
  _compUpdate(v) {
    const c = this.comp, cs = splitGraphemes(v);
    this._splice(c.start, c.start + c.len, cs, cs.map(() => c.style));
    c.len = cs.length;
  }
  _compEnd(e) {
    if (this.comp) { this._compUpdate(this.ta.value || e.data || ''); this.comp = null; }
    this.ta.value = '';
  }
  _copy(e, cut) {
    const [a, b] = this._rng();
    if (a === b) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', this.chars.slice(a, b).join(''));
    e.clipboardData.setData(MIME, JSON.stringify(this.getRuns(a, b)));
    this.ta.value = '';
    if (cut) this._replace(a, b, [], [], false);
  }
  _paste(e) {
    e.preventDefault();
    const rich = e.clipboardData.getData(MIME);
    if (rich) { try { this._insertRuns(JSON.parse(rich)); return; } catch (err) { /* Fallback: Plaintext */ } }
    this._insertText(e.clipboardData.getData('text/plain'), false);
  }
  _down(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    this.ta.focus({ preventScroll: true });
    const now = performance.now();
    this.clicks = now - (this._ct || 0) < 400 ? (this.clicks || 1) + 1 : 1;
    this._ct = now;
    const h = this._hit(e);
    if (this.clicks === 2) return this._selectWord(h.i);
    if (this.clicks >= 3) return this._selectPara(h.i);
    this._moveTo(h.i, { extend: e.shiftKey, affEnd: h.aff });
    this._dragOff && this._dragOff();
    const mv = (ev) => {
      if (ev.buttons === 0) return up(); // The mouse button was released outside the editor.
      const p = this._hit(ev); this._moveTo(p.i, { extend: true, affEnd: p.aff });
    };
    const up = () => this._dragOff && this._dragOff();
    this._dragOff = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up); window.removeEventListener('blur', up);
      this._dragOff = null;
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up); window.addEventListener('blur', up);
  }
}

export default SvgTextEditor;