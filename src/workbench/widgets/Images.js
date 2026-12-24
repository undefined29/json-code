const NAMESPACE = 'http://www.w3.org/2000/svg';
const LOGO = [
  ['#79b8ff', 'M43 30c-10 0-13 5-13 13v9c0 7-3 12-10 12 7 0 10 5 10 12v9c0 8 3 13 13 13'],
  ['#79b8ff', 'M85 30c10 0 13 5 13 13v9c0 7 3 12 10 12-7 0-10 5-10 12v9c0 8-3 13-13 13'],
  ['#ffab70', 'M50 47h28'],
  ['#9ecbff', 'M58 64h20'],
  ['#b392f0', 'M50 81h16'],
];
const BRACES = [
  ['currentColor', 'M6.2 2.8H5.4C4.3 2.8 3.6 3.5 3.6 4.6v1.8c0 .9-.6 1.6-1.6 1.6 1 0 1.6.7 1.6 1.6v1.8c0 1.1.7 1.8 1.8 1.8h.8'],
  ['currentColor', 'M9.8 2.8h.8c1.1 0 1.8.7 1.8 1.8v1.8c0 .9.6 1.6 1.6 1.6-1 0-1.6.7-1.6 1.6v1.8c0 1.1-.7 1.8-1.8 1.8h-.8'],
];

const draw = (className, viewBox, width, strokes) => {
  const create = (tag, attributes) => {
    const element = document.createElementNS(NAMESPACE, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    return element;
  };
  const image = create('svg', { viewBox, class: className, fill: 'none', 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
  image.append(...strokes.map(([stroke, d]) => create('path', { stroke, d })));
  return image;
};

export const logo = () => draw('jc-logo', '14 14 100 100', 11, LOGO);

export const fileIcon = () => draw('jc-file-icon', '0 0 16 16', 1.6, BRACES);
