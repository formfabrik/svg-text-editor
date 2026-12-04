<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';

const emojiCategories = [
  {
    id: 'faces', label: 'Gesichter', icon: '😀', emojis: [
      ['😀', 'grinsen lachen'], ['😃', 'lachen'], ['😄', 'lachen'], ['😁', 'grinsen'], ['😆', 'lachen'],
      ['😅', 'lachen schweiß'], ['😂', 'tränen lachen'], ['🙂', 'lächeln'], ['🙃', 'umgedreht'],
      ['😉', 'zwinkern'], ['😊', 'lächeln'], ['😍', 'herz augen liebe'], ['🥰', 'liebe herz'],
      ['😘', 'kuss'], ['😎', 'sonnenbrille cool'], ['🤔', 'denken'], ['🤗', 'umarmung'],
      ['😭', 'weinen traurig'], ['😡', 'wütend ärger'], ['🥳', 'feiern party'], ['😴', 'schlafen'],
      ['🤩', 'stern begeistert'], ['😇', 'engel'], ['🙄', 'augenrollen'], ['🤯', 'überrascht kopf'],
    ],
  },
  {
    id: 'hands', label: 'Gesten', icon: '👋', emojis: [
      ['👋', 'winken hallo'], ['👍', 'daumen hoch gut'], ['👎', 'daumen runter schlecht'], ['👏', 'klatschen'],
      ['🙌', 'hände hoch jubeln'], ['🙏', 'danke bitte beten'], ['💪', 'kraft stark'], ['🤝', 'händedruck'],
      ['🫶', 'herz hände'], ['👌', 'okay'], ['✌️', 'frieden sieg'], ['🤞', 'glück'],
      ['👆', 'finger oben'], ['👇', 'finger unten'], ['👉', 'finger rechts'], ['👈', 'finger links'],
    ],
  },
  {
    id: 'hearts', label: 'Herzen', icon: '❤️', emojis: [
      ['❤️', 'rotes herz liebe'], ['🧡', 'oranges herz'], ['💛', 'gelbes herz'], ['💚', 'grünes herz'],
      ['💙', 'blaues herz'], ['💜', 'lila herz'], ['🖤', 'schwarzes herz'], ['🤍', 'weißes herz'],
      ['💔', 'gebrochenes herz liebeskummer'], ['💕', 'zwei herzen'], ['💖', 'glitzer herz'],
      ['💘', 'herz pfeil liebe'], ['💝', 'geschenk herz'],
    ],
  },
  {
    id: 'animals', label: 'Tiere', icon: '🐻', emojis: [
      ['🐶', 'hund'], ['🐱', 'katze'], ['🐭', 'maus'], ['🐹', 'hamster'], ['🐰', 'hase'],
      ['🦊', 'fuchs'], ['🐻', 'bär'], ['🐼', 'panda'], ['🐨', 'koala'], ['🦁', 'löwe'],
      ['🐸', 'frosch'], ['🐵', 'affe'], ['🐧', 'pinguin'], ['🐥', 'küken'], ['🦄', 'einhorn'],
      ['🐝', 'biene'], ['🦋', 'schmetterling'], ['🐢', 'schildkröte'],
    ],
  },
  {
    id: 'food', label: 'Essen', icon: '🍕', emojis: [
      ['🍎', 'apfel'], ['🍓', 'erdbeere'], ['🍒', 'kirsche'], ['🍉', 'wassermelone'],
      ['🍇', 'trauben'], ['🍕', 'pizza'], ['🍔', 'burger hamburger'], ['🍟', 'pommes'],
      ['🌭', 'hotdog'], ['🍿', 'popcorn'], ['🍩', 'donut'], ['🍰', 'kuchen'],
      ['🎂', 'geburtstag kuchen'], ['☕', 'kaffee'], ['🍺', 'bier'], ['🍷', 'wein'],
    ],
  },
  {
    id: 'travel', label: 'Reisen & Wetter', icon: '🚀', emojis: [
      ['🚗', 'auto fahren'], ['🚌', 'bus'], ['🚲', 'fahrrad'], ['✈️', 'flugzeug reisen'],
      ['🚀', 'rakete weltraum'], ['🏠', 'haus zuhause'], ['🏖️', 'strand urlaub'],
      ['🌈', 'regenbogen'], ['☀️', 'sonne sonnig'], ['🌙', 'mond nacht'], ['⭐', 'stern'],
      ['⚽', 'fußball sport'], ['🎾', 'tennis sport'],
    ],
  },
  {
    id: 'symbols', label: 'Symbole', icon: '✨', emojis: [
      ['✅', 'haken richtig ja'], ['❌', 'kreuz falsch nein'], ['❗', 'ausrufezeichen wichtig'],
      ['❓', 'fragezeichen'], ['💯', 'hundert perfekt'], ['🔥', 'feuer heiß'], ['🎉', 'party feiern'],
      ['🎁', 'geschenk'], ['💡', 'idee lampe'], ['📌', 'nadel wichtig'], ['✨', 'glitzer magie'],
      ['💤', 'schlafen müde'], ['💬', 'nachricht chat'],
    ],
  },
];

const props = defineProps({
  format: { type: Object, default: () => ({ mixed: {} }) },
  lineHeight: { type: Number, default: 1.25 },
  curve: { type: Object, default: () => ({ mode: 'none', angle: 90, startAngle: 0 }) },
  align: {
    type: String,
    default: 'left',
    validator: (value) => ['left', 'center', 'right'].includes(value),
  },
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
  emojiFontFamily: { type: String, default: '' },
});

const emit = defineEmits([
  'toggle', 'color', 'outline-color', 'outline-width', 'letter-spacing', 'line-height', 'font', 'size', 'align', 'effect', 'curve', 'insert-text',
]);

const root = ref(null);
const panel = ref(null);
const openMenu = ref(null);
const panelStyle = ref({});
const fontSearch = ref('');
const fontSearchInput = ref(null);
const emojiSearch = ref('');
const emojiSearchInput = ref(null);
const activeEmojiCategory = ref(emojiCategories[0].id);
const failedPreviews = ref(new Set());
let menuTrigger = null;
const effects = [
  { value: 'none', label: 'Ohne' },
  { value: 'outline', label: 'Outline' },
  { value: 'shadow', label: 'Schatten' },
  { value: 'glow', label: 'Glow' },
  { value: 'echo', label: 'Echo' },
];
const selectedEffect = computed(() => {
  if (isMixed('effect') || isMixed('outline')) return null;
  return props.format.outline ? 'outline' : props.format.effect || 'none';
});
const effectControls = computed(() => [
  ...(selectedEffect.value !== 'glow' ? [
    { key: 'effectOffset', label: 'Abstand', min: 0, max: 100, step: 0.5, unit: 'px' },
    { key: 'effectAngle', label: 'Richtung', min: -180, max: 180, step: 1, unit: '°' },
  ] : []),
  ...(selectedEffect.value !== 'echo' ? [
    { key: 'effectBlur', label: 'Unschärfe', min: 0, max: 50, step: 0.5, unit: 'px' },
  ] : []),
  { key: 'effectOpacity', label: 'Deckkraft', min: 0, max: 100, step: 1, unit: '%' },
]);

function closeMenu(event) {
  if (event.type === 'pointerdown' && root.value?.contains(event.target)) return;
  if (event.type === 'scroll' && panel.value?.contains(event.target)) return;
  if (event.type === 'keydown') {
    if (event.key !== 'Escape' || !openMenu.value) return;
    event.preventDefault();
    event.stopPropagation();
    menuTrigger?.focus();
  }
  openMenu.value = null;
}

function toggleMenu(name, event) {
  if (openMenu.value === name) {
    openMenu.value = null;
    return;
  }
  menuTrigger = event.currentTarget;
  const rect = menuTrigger.getBoundingClientRect();
  const width = Math.min(name === 'emoji' ? 336 : 288, window.innerWidth - 24);
  const availableBelow = window.innerHeight - rect.bottom - 16;
  const above = availableBelow < 320 && rect.top > availableBelow;
  panelStyle.value = {
    width: `${width}px`,
    left: `${Math.max(12, Math.min(rect.left, window.innerWidth - width - 12))}px`,
    ...(above ? { bottom: `${window.innerHeight - rect.top + 8}px` } : { top: `${rect.bottom + 8}px` }),
    maxHeight: `${Math.max(0, above ? rect.top - 20 : availableBelow)}px`,
  };
  openMenu.value = name;
  if (name === 'fonts') {
    fontSearch.value = '';
    nextTick(() => fontSearchInput.value?.focus());
  } else if (name === 'emoji') {
    emojiSearch.value = '';
    nextTick(() => emojiSearchInput.value?.focus());
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', closeMenu);
  document.addEventListener('keydown', closeMenu, true);
  window.addEventListener('resize', closeMenu);
  document.addEventListener('scroll', closeMenu, true);
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', closeMenu);
  document.removeEventListener('keydown', closeMenu, true);
  window.removeEventListener('resize', closeMenu);
  document.removeEventListener('scroll', closeMenu, true);
});

function selectEffect(value) {
  emit('effect', { outline: value === 'outline', effect: value === 'outline' ? 'none' : value });
}

function effectValue(key) {
  if (isMixed(key)) return '';
  return key === 'effectOpacity' ? Math.round((props.format[key] ?? 0.5) * 100) : props.format[key];
}

function setEffectValue(control, event) {
  if (event.target.value === '') return;
  const value = Number(event.target.value);
  if (Number.isFinite(value) && value >= control.min && value <= control.max) {
    emit('effect', { [control.key]: control.key === 'effectOpacity' ? value / 100 : value });
  }
}

const isMixed = (property) => !!props.format.mixed?.[property];
const isActive = (property) => !isMixed(property) && !!props.format[property];
const optionLabel = (option) => typeof option === 'string' ? option : option.label;
const optionValue = (option) => typeof option === 'string' ? option : option.value;
const color = (property) => {
  if (/^#[0-9a-f]{6}$/i.test(props.format[property])) return props.format[property];
  const short = /^#([0-9a-f]{3})$/i.exec(props.format[property]);
  if (short) return `#${[...short[1]].map((digit) => digit + digit).join('')}`;
  return property === 'outlineColor' ? '#808080' : '#000000';
};
const displayedFontOptions = computed(() => {
  const options = [...props.fontOptions];
  const family = props.format.family;
  if (family && !options.some((option) => optionValue(option) === family)) {
    options.unshift({ label: family, value: family });
  }
  return options;
});
const filteredFontOptions = computed(() => {
  const search = fontSearch.value.trim().toLocaleLowerCase();
  return displayedFontOptions.value.filter((option) => optionLabel(option).toLocaleLowerCase().includes(search));
});
const currentFontLabel = computed(() => {
  if (isMixed('family')) return '–';
  const option = displayedFontOptions.value.find((item) => optionValue(item) === props.format.family);
  return option ? optionLabel(option) : 'Schriftart';
});
function selectFont(option) {
  openMenu.value = null;
  emit('font', optionValue(option));
}
function previewFailed(option) {
  failedPreviews.value = new Set([...failedPreviews.value, option.previewUrl]);
}
function navigateFonts(event) {
  const buttons = [...event.currentTarget.querySelectorAll('button')];
  const index = buttons.indexOf(document.activeElement);
  let next;
  if (event.key === 'ArrowDown') next = Math.min(index + 1, buttons.length - 1);
  else if (event.key === 'ArrowUp') next = Math.max(index - 1, 0);
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = buttons.length - 1;
  else return;
  event.preventDefault();
  buttons[next]?.focus();
}
const displayedFontSizeOptions = computed(() => {
  const sizes = props.fontSizeOptions.map(Number).filter((size) => Number.isFinite(size) && size > 0);
  const currentSize = Number(props.format.size);
  if (Number.isFinite(currentSize) && currentSize > 0 && !sizes.includes(currentSize)) {
    sizes.push(currentSize);
  }
  return [...new Set(sizes)].sort((a, b) => a - b);
});
const displayedEmojis = computed(() => {
  const search = emojiSearch.value.trim().toLocaleLowerCase();
  const categories = search
    ? emojiCategories
    : emojiCategories.filter((category) => category.id === activeEmojiCategory.value);
  return categories.flatMap((category) => category.emojis
    .filter(([, label]) => !search || label.toLocaleLowerCase().includes(search))
    .map(([emoji, label]) => ({ emoji, label })));
});
function selectEmoji(emoji) {
  openMenu.value = null;
  emit('insert-text', emoji, props.emojiFontFamily || undefined);
}

function setSize(event) {
  if (event.target.value) emit('size', Number(event.target.value));
}

function setOutlineWidth(event) {
  if (event.target.value === '') return;
  const width = Number(event.target.value);
  if (Number.isFinite(width) && width >= 0) emit('outline-width', width);
}

function setLetterSpacing(event) {
  if (event.target.value === '') return;
  const letterSpacing = Number(event.target.value);
  if (Number.isFinite(letterSpacing)) emit('letter-spacing', letterSpacing);
}

function setLineHeight(event) {
  if (event.target.value === '') return;
  const lineHeight = Number(event.target.value);
  if (Number.isFinite(lineHeight) && lineHeight > 0) emit('line-height', lineHeight);
}

function setCurveMode(mode) {
  const angle = mode === 'circle' && !props.curve.angle ? 90 : props.curve.angle;
  emit('curve', { ...props.curve, mode, angle });
}

function setCurveAngle(event) {
  if (event.target.value === '') return;
  const angle = Number(event.target.value);
  if (Number.isFinite(angle) && angle >= -359 && angle <= 359) {
    emit('curve', { ...props.curve, angle });
  }
}

function setStartAngle(event) {
  if (event.target.value === '') return;
  const startAngle = Number(event.target.value);
  if (Number.isFinite(startAngle)) emit('curve', { ...props.curve, startAngle });
}

function setCurveDirection(event) {
  const magnitude = Math.abs(props.curve.angle) || 90;
  emit('curve', { ...props.curve, angle: event.target.value === 'negative' ? -magnitude : magnitude });
}
</script>

<template>
  <div ref="root" class="svg-rte-toolbar">
    <div class="svg-rte-toolbar-row" role="toolbar" aria-label="Textformatierung">
    <button
      type="button"
      title="Fett"
      :class="{ active: isActive('bold'), mixed: isMixed('bold') }"
      :aria-pressed="isMixed('bold') ? 'mixed' : isActive('bold')"
      @mousedown.prevent
      @click="$emit('toggle', 'bold')"
    >
      <strong>B</strong>
    </button>
    <button
      type="button"
      title="Kursiv"
      :class="{ active: isActive('italic'), mixed: isMixed('italic') }"
      :aria-pressed="isMixed('italic') ? 'mixed' : isActive('italic')"
      @mousedown.prevent
      @click="$emit('toggle', 'italic')"
    >
      <em>I</em>
    </button>
    <button
      type="button"
      title="Unterstrichen"
      :class="{ active: isActive('underline'), mixed: isMixed('underline') }"
      :aria-pressed="isMixed('underline') ? 'mixed' : isActive('underline')"
      @mousedown.prevent
      @click="$emit('toggle', 'underline')"
    >
      <u>U</u>
    </button>
    <button
      type="button"
      title="Durchgestrichen"
      aria-label="Durchgestrichen"
      :class="{ active: isActive('strike'), mixed: isMixed('strike') }"
      :aria-pressed="isMixed('strike') ? 'mixed' : isActive('strike')"
      @mousedown.prevent
      @click="$emit('toggle', 'strike')"
    >
      <s>S</s>
    </button>
    <span class="svg-rte-align-group">
      <button
        v-for="value in ['left', 'center', 'right']"
        :key="value"
        type="button"
        :title="{ left: 'Linksbündig', center: 'Zentriert', right: 'Rechtsbündig' }[value]"
        :class="{ active: align === value }"
        :aria-label="{ left: 'Linksbündig', center: 'Zentriert', right: 'Rechtsbündig' }[value]"
        :aria-pressed="align === value"
        @mousedown.prevent
        @click="$emit('align', value)"
      >
        <span class="svg-rte-align-icon" :class="`align-${value}`" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </button>
    </span>
    <label class="svg-rte-color-button" title="Textfarbe" :class="{ mixed: isMixed('fill') }">
      <span class="sr-only">Textfarbe</span>
      <span class="svg-rte-color-letter" aria-hidden="true">A</span>
      <span class="svg-rte-color-bar" :style="{ background: color('fill') }" aria-hidden="true" />
      <input
        type="color"
        :value="color('fill')"
        aria-label="Textfarbe"
        @input="$emit('color', $event.target.value)"
      >
    </label>
    <button
      v-if="fontOptions.length"
      type="button"
      class="svg-rte-font-trigger"
      aria-label="Schriftart"
      :aria-description="currentFontLabel"
      aria-haspopup="dialog"
      :aria-expanded="openMenu === 'fonts'"
      :class="{ mixed: isMixed('family') }"
      @mousedown.prevent
      @click="toggleMenu('fonts', $event)"
    >{{ currentFontLabel }} <span aria-hidden="true">▾</span></button>
    <button
      type="button"
      title="Emoji einfügen"
      aria-label="Emoji einfügen"
      aria-haspopup="dialog"
      :aria-expanded="openMenu === 'emoji'"
      :class="{ active: openMenu === 'emoji' }"
      @mousedown.prevent
      @click="toggleMenu('emoji', $event)"
    >😀</button>
    <label v-if="fontSizeOptions.length" :class="{ mixed: isMixed('size') }">
      <span class="sr-only">Schriftgröße</span>
      <select
        :value="isMixed('size') ? '' : format.size"
        aria-label="Schriftgröße"
        @change="setSize"
      >
        <option v-if="isMixed('size')" value="">–</option>
        <option v-for="size in displayedFontSizeOptions" :key="size" :value="size">
          {{ size }} px
        </option>
      </select>
    </label>
    <button
      type="button"
      title="Erweiterte Texteinstellungen"
      aria-label="Erweiterte Texteinstellungen"
      aria-haspopup="dialog"
      :aria-expanded="openMenu === 'spacing'"
      :class="{ active: openMenu === 'spacing' }"
      @mousedown.prevent
      @click="toggleMenu('spacing', $event)"
    >
      <span class="svg-rte-spacing-icon" aria-hidden="true">↔<br>AV</span>
    </button>
    <button
      type="button"
      aria-label="Krümmung"
      title="Krümmung"
      aria-haspopup="dialog"
      :aria-expanded="openMenu === 'curve'"
      :class="{ active: openMenu === 'curve' || curve.mode !== 'none' }"
      @mousedown.prevent
      @click="toggleMenu('curve', $event)"
    >
      <svg class="svg-rte-curve-icon" viewBox="0 0 28 24" aria-hidden="true">
        <text x="3" y="15" transform="rotate(-12 7 15)">A</text>
        <text x="15" y="15" transform="rotate(12 19 15)">a</text>
        <path d="M2 21 Q7 16 12 19 T26 16" />
      </svg>
    </button>
    <button
      type="button"
      aria-haspopup="dialog"
      :aria-expanded="openMenu === 'effects'"
      :class="{ active: openMenu === 'effects', 'has-effect': selectedEffect && selectedEffect !== 'none' }"
      @mousedown.prevent
      @click="toggleMenu('effects', $event)"
    >Effekte</button>
    <slot />
    </div>

    <section
      v-if="openMenu"
      ref="panel"
      class="svg-rte-popover"
      :style="panelStyle"
      role="dialog"
      :aria-label="{ spacing: 'Erweiterte Texteinstellungen', curve: 'Krümmung', effects: 'Effekte', fonts: 'Schriftart', emoji: 'Emoji auswählen' }[openMenu]"
    >
      <header>
        <strong>{{ { spacing: 'Erweiterte Texteinstellungen', curve: 'Krümmung', effects: 'Effekte', fonts: 'Schriftart', emoji: 'Emoji auswählen' }[openMenu] }}</strong>
        <button type="button" aria-label="Menü schließen" @click="openMenu = null">×</button>
      </header>
      <template v-if="openMenu === 'emoji'">
        <input
          ref="emojiSearchInput"
          v-model="emojiSearch"
          type="search"
          class="svg-rte-font-search"
          aria-label="Emojis suchen"
          placeholder="Emoji suchen"
        >
        <nav class="svg-rte-emoji-categories" aria-label="Emoji-Kategorien">
          <button
            v-for="category in emojiCategories"
            :key="category.id"
            type="button"
            :aria-label="category.label"
            :title="category.label"
            :aria-pressed="activeEmojiCategory === category.id"
            :class="{ selected: activeEmojiCategory === category.id }"
            @mousedown.prevent
            @click="activeEmojiCategory = category.id; emojiSearch = ''"
          >{{ category.icon }}</button>
        </nav>
        <div class="svg-rte-emoji-grid" role="group" aria-label="Emoji-Ergebnisse">
          <button
            v-for="item in displayedEmojis"
            :key="item.emoji"
            type="button"
            :title="item.label"
            :aria-label="`${item.emoji} ${item.label}`"
            @mousedown.prevent
            @click="selectEmoji(item.emoji)"
          >{{ item.emoji }}</button>
          <p v-if="!displayedEmojis.length">Keine passenden Emojis gefunden.</p>
        </div>
      </template>
      <template v-else-if="openMenu === 'fonts'">
        <input ref="fontSearchInput" v-model="fontSearch" type="search" class="svg-rte-font-search" aria-label="Schriftarten suchen">
        <div class="svg-rte-font-list" @keydown="navigateFonts">
          <button
            v-for="option in filteredFontOptions"
            :key="optionValue(option)"
            type="button"
            :aria-label="optionLabel(option)"
            :aria-pressed="!isMixed('family') && format.family === optionValue(option)"
            @mousedown.prevent
            @click="selectFont(option)"
          >
            <img
              v-if="option.previewUrl && !failedPreviews.has(option.previewUrl)"
              :src="option.previewUrl"
              alt=""
              loading="lazy"
              @error="previewFailed(option)"
            >
            <span v-else :style="{ fontFamily: optionValue(option) }">{{ optionLabel(option) }}</span>
          </button>
          <p v-if="!filteredFontOptions.length">Keine Schriftarten gefunden.</p>
        </div>
      </template>
      <template v-else-if="openMenu === 'spacing'">
        <label class="svg-rte-control" :class="{ mixed: isMixed('letterSpacing') }">
          <span>Buchstabenabstand</span>
          <span class="svg-rte-control-inputs">
            <input
              type="range" min="-5" max="30" step="0.25"
              :value="format.letterSpacing ?? 0"
              aria-label="Buchstabenabstand"
              @input="setLetterSpacing"
            >
            <input
              type="number" step="0.25"
              :value="isMixed('letterSpacing') ? '' : format.letterSpacing"
              aria-label="Buchstabenabstand in px"
              @change="setLetterSpacing"
            >
            <span>px</span>
          </span>
        </label>
        <label class="svg-rte-control">
          <span>Zeilenabstand (Faktor)</span>
          <span class="svg-rte-control-inputs">
            <input
              type="range" min="0.5" max="3" step="0.05"
              :value="lineHeight"
              aria-label="Zeilenabstand"
              @input="setLineHeight"
            >
            <input
              type="number" min="0.1" step="0.05"
              :value="lineHeight"
              aria-label="Zeilenabstand als Faktor"
              @change="setLineHeight"
            >
          </span>
        </label>
      </template>
      <template v-else-if="openMenu === 'curve'">
        <div class="svg-rte-curve-modes" role="group" aria-label="Krümmungsmodus">
          <button
            v-for="mode in [{ value: 'none', label: 'Gerade' }, { value: 'arc', label: 'Bogen' }, { value: 'circle', label: 'Kreis' }]"
            :key="mode.value"
            type="button"
            :class="{ active: curve.mode === mode.value }"
            :aria-pressed="curve.mode === mode.value"
            @mousedown.prevent
            @click="setCurveMode(mode.value)"
          >{{ mode.label }}</button>
        </div>
        <label v-if="curve.mode === 'arc'" class="svg-rte-control">
          <span>Bogenwinkel</span>
          <span class="svg-rte-control-inputs">
            <input type="range" min="-359" max="359" step="1" :value="curve.angle" aria-label="Bogenwinkel" @input="setCurveAngle">
            <input type="number" min="-359" max="359" step="1" :value="curve.angle" aria-label="Bogenwinkel in Grad" @change="setCurveAngle">
            <span>°</span>
          </span>
        </label>
        <template v-if="curve.mode === 'circle'">
          <label class="svg-rte-control">
            <span>Startwinkel</span>
            <input type="number" step="1" :value="curve.startAngle" aria-label="Startwinkel in Grad" @change="setStartAngle">
          </label>
          <label class="svg-rte-control">
            <span>Richtung</span>
            <select :value="curve.angle < 0 ? 'negative' : 'positive'" aria-label="Kreisrichtung" @change="setCurveDirection">
              <option value="positive">Positiv</option>
              <option value="negative">Negativ</option>
            </select>
          </label>
        </template>
      </template>
      <template v-else>
        <div class="svg-rte-effect-grid" role="group" aria-label="Texteffekt auswählen">
          <button
            v-for="effect in effects"
            :key="effect.value"
            type="button"
            class="svg-rte-effect-tile"
            :aria-pressed="selectedEffect === effect.value"
            :class="{ selected: selectedEffect === effect.value }"
            @mousedown.prevent
            @click="selectEffect(effect.value)"
          >
            <span class="svg-rte-effect-preview" :class="`preview-${effect.value}`" aria-hidden="true">Ag</span>
            <span>{{ effect.label }}</span>
          </button>
        </div>
        <template v-if="selectedEffect === 'outline'">
          <label class="svg-rte-control" :class="{ mixed: isMixed('outlineColor') }">
            <span>Outline-Farbe</span>
            <input type="color" :value="color('outlineColor')" aria-label="Outline-Farbe" @input="$emit('outline-color', $event.target.value)">
          </label>
          <label class="svg-rte-control" :class="{ mixed: isMixed('outlineWidth') }">
            <span>Outline-Stärke</span>
            <span class="svg-rte-control-inputs">
              <input type="range" min="0" max="20" step="0.25" :value="format.outlineWidth" aria-label="Outline-Stärke" @input="setOutlineWidth">
              <input type="number" min="0" step="0.25" :value="isMixed('outlineWidth') ? '' : format.outlineWidth" aria-label="Outline-Stärke in px" @change="setOutlineWidth">
              <span>px</span>
            </span>
          </label>
        </template>
        <template v-else-if="selectedEffect && selectedEffect !== 'none'">
          <label class="svg-rte-control" :class="{ mixed: isMixed('effectColor') }">
            <span>Effektfarbe</span>
            <input type="color" :value="color('effectColor')" aria-label="Effektfarbe" @input="$emit('effect', { effectColor: $event.target.value })">
          </label>
          <label v-for="control in effectControls" :key="control.key" class="svg-rte-control" :class="{ mixed: isMixed(control.key) }">
            <span>{{ control.label }}</span>
            <span class="svg-rte-control-inputs">
              <input
                type="range" :min="control.min" :max="control.max" :step="control.step"
                :value="effectValue(control.key)" :aria-label="control.label"
                @input="setEffectValue(control, $event)"
              >
              <input
                type="number" :min="control.min" :max="control.max" :step="control.step"
                :value="effectValue(control.key)" :aria-label="`${control.label} in ${control.unit}`"
                @change="setEffectValue(control, $event)"
              >
              <span>{{ control.unit }}</span>
            </span>
          </label>
        </template>
      </template>
    </section>
  </div>
</template>

<style scoped>
.svg-rte-toolbar {
  position: relative;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  color: #172033;
}

.svg-rte-toolbar-row {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  align-items: center;
  padding: 6px;
  overflow-x: auto;
  overflow-y: hidden;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  color: #172033;
  background: #fff;
  box-shadow: 0 8px 24px rgb(15 23 42 / 16%);
}

button,
label {
  flex: 0 0 auto;
  min-height: 32px;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
  background: #fff;
}

.svg-rte-align-group {
  display: flex;
  flex: 0 0 auto;
  gap: 3px;
}

.svg-rte-align-icon {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 16px;
}

.svg-rte-align-icon i {
  display: block;
  width: 16px;
  height: 2px;
  border-radius: 1px;
  background: currentColor;
}

.svg-rte-align-icon i:nth-child(2) {
  width: 11px;
}

.svg-rte-align-icon.align-left {
  align-items: flex-start;
}

.svg-rte-align-icon.align-center {
  align-items: center;
}

.svg-rte-align-icon.align-right {
  align-items: flex-end;
}

button {
  min-width: 32px;
  padding: 4px 8px;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

button:hover,
button:focus-visible,
label:focus-within {
  border-color: #2563eb;
}

button.active {
  border-color: #1d4ed8;
  color: #fff;
  background: #2563eb;
}

button.mixed,
label.mixed {
  border-color: #2563eb;
  background: linear-gradient(135deg, #bfdbfe 50%, #fff 50%);
}

label {
  display: flex;
  align-items: center;
  padding: 3px 5px;
}

input {
  width: 28px;
  height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
}

.svg-rte-color-button {
  position: relative;
  box-sizing: border-box;
  width: 34px;
  height: 34px;
  flex-direction: column;
  justify-content: center;
  gap: 1px;
  cursor: pointer;
}

.svg-rte-color-letter {
  font: 600 21px/21px sans-serif;
}

.svg-rte-color-bar {
  width: 22px;
  height: 4px;
  border-radius: 2px;
}

.svg-rte-color-button input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}

.svg-rte-spacing-icon {
  display: block;
  font: 600 12px/10px sans-serif;
  letter-spacing: 1px;
}

.svg-rte-curve-icon {
  display: block;
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 0;
  background: transparent;
  fill: currentColor;
  font: 700 13px sans-serif;
}

.svg-rte-curve-icon path {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
}

button.has-effect {
  border-color: #1d4ed8;
}

.svg-rte-font-trigger {
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.svg-rte-font-search {
  box-sizing: border-box;
  width: 100%;
  height: 32px;
  padding: 4px 8px;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
  color: inherit;
  font: inherit;
}

.svg-rte-emoji-categories {
  display: flex;
  justify-content: space-between;
  gap: 4px;
  margin: 8px 0;
}

.svg-rte-emoji-categories button {
  min-width: 34px;
  padding: 3px;
  border-color: transparent;
  font-size: 19px;
}

.svg-rte-emoji-categories button.selected {
  border-color: #1d4ed8;
  background: #eff6ff;
}

.svg-rte-emoji-grid {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 3px;
  max-height: 240px;
  margin-top: 4px;
  overflow: auto;
}

.svg-rte-emoji-grid button {
  min-width: 0;
  min-height: 36px;
  padding: 2px;
  border-color: transparent;
  font-size: 22px;
}

.svg-rte-emoji-grid button:hover,
.svg-rte-emoji-grid button:focus-visible {
  border-color: #bfdbfe;
  background: #eff6ff;
}

.svg-rte-emoji-grid p {
  grid-column: 1 / -1;
  margin: 8px 0;
  color: #64748b;
}

.svg-rte-font-list {
  display: grid;
  margin-top: 8px;
}

.svg-rte-font-list button {
  width: 100%;
  min-height: 36px;
  border: 0;
  border-radius: 0;
  text-align: left;
}

.svg-rte-font-list button:hover,
.svg-rte-font-list button:focus-visible {
  background: #e2e8f0;
}

.svg-rte-font-list button:focus-visible {
  outline: 2px solid #1d4ed8;
  outline-offset: -2px;
}

.svg-rte-font-list button[aria-pressed='true'] {
  background: #eff6ff;
}

.svg-rte-font-list img {
  display: block;
  max-width: 100%;
  height: 24px;
  object-fit: contain;
  object-position: left center;
}

.svg-rte-popover {
  position: fixed;
  z-index: 1000;
  box-sizing: border-box;
  padding: 14px;
  overflow: auto;
  border: 1px solid #dce1e8;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 12px 32px rgb(15 23 42 / 18%);
  font: 13px/1.4 sans-serif;
  white-space: normal;
}

.svg-rte-popover header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}

.svg-rte-popover header button {
  border: 0;
  font-size: 20px;
}

.svg-rte-effect-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.svg-rte-curve-modes {
  display: flex;
  gap: 6px;
}

.svg-rte-effect-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 8px 4px;
  border-color: #bfdbfe;
  color: #1d4ed8;
  font-size: 12px;
}

.svg-rte-effect-tile.selected {
  border-color: #1d4ed8;
  background: #eff6ff;
  box-shadow: inset 0 0 0 1px #1d4ed8;
}

.svg-rte-effect-preview {
  padding: 4px;
  color: #1d4ed8;
  font: 700 27px/1.3 sans-serif;
}

.preview-outline {
  -webkit-text-stroke: 2px #1d4ed8;
  color: #fff;
  paint-order: stroke fill;
}

.preview-shadow { text-shadow: 3px 3px 2px #93c5fd; }
.preview-glow { text-shadow: 0 0 6px #1d4ed8, 0 0 10px #93c5fd; }
.preview-echo { text-shadow: 3px 3px #93c5fd, 6px 6px #dbeafe; }

.svg-rte-control {
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  margin-top: 14px;
  padding: 0;
  border: 0;
}

.svg-rte-control-inputs {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 64px 20px;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.svg-rte-control input[type='range'] {
  width: 100%;
  min-width: 0;
  accent-color: #1d4ed8;
}

.svg-rte-control input[type='number'] {
  box-sizing: border-box;
  width: 64px;
  height: 30px;
  padding: 3px;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
  color: inherit;
  font: inherit;
}

select {
  max-width: 140px;
  border: 0;
  outline: 0;
  color: inherit;
  background: transparent;
  font: inherit;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
