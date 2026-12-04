import JSON5 from 'json5';
import de from './de-de.json5?raw';
import en from './en-us.json5?raw';

const messages = { 'de-de': JSON5.parse(de), 'en-us': JSON5.parse(en) };

export function getMessages(locale = 'en-us') {
  const key = locale.toLowerCase();
  if (!Object.hasOwn(messages, key)) throw new RangeError(`Unsupported locale: ${locale}`);
  return messages[key];
}

export function interpolate(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));
}
