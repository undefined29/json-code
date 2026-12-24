const apply = (element, name, value) => {
  if (value === undefined || value === null || value === false) return;
  if (name === 'class') element.className = Array.isArray(value) ? value.filter(Boolean).join(' ') : value;
  else if (name === 'style') Object.assign(element.style, value);
  else if (name === 'dataset') Object.assign(element.dataset, value);
  else if (name.startsWith('on')) element.addEventListener(name.slice(2).toLowerCase(), value);
  else if (name in element && name !== 'list' && name !== 'role') element[name] = value;
  else element.setAttribute(name, value === true ? '' : value);
};

export const h = (tag, properties = {}, ...children) => {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(properties)) apply(element, name, value);
  element.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return element;
};

export const icon = (name, ...classes) => h('span', { class: ['codicon', `codicon-${name}`, ...classes], 'aria-hidden': 'true' });

export const keepFocus = (event) => event.preventDefault();

export const iconButton = (name, title, onClick, ...classes) =>
  h('button', { class: ['jc-icon-button', ...classes], type: 'button', title, 'aria-label': title, onmousedown: keepFocus, onclick: onClick }, icon(name));

export const highlight = (text, ranges, className = 'jc-match') => {
  const parts = [];
  let position = 0;
  for (const [start, end] of ranges) {
    if (start > position) parts.push(text.slice(position, start));
    parts.push(h('span', { class: className }, text.slice(start, end)));
    position = end;
  }
  if (position < text.length) parts.push(text.slice(position));
  return parts;
};

export const debounce = (callback, delay) => {
  let timer = 0;
  const run = (...values) => {
    clearTimeout(timer);
    timer = setTimeout(() => callback(...values), delay);
  };
  run.cancel = () => clearTimeout(timer);
  return run;
};
