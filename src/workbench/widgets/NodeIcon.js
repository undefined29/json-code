import { NodeType } from '../../json/NodeType.js';
import { icon } from '../../shared/dom.js';

const NAMES = new Map([
  [NodeType.Object, 'object'],
  [NodeType.Array, 'array'],
  [NodeType.String, 'string'],
  [NodeType.Number, 'number'],
  [NodeType.Boolean, 'boolean'],
  [NodeType.Null, 'null'],
  [NodeType.Invalid, 'misc'],
]);

export const nodeIcon = (type) => icon(`symbol-${NAMES.get(type)}`, 'jc-symbol', `jc-symbol-${NAMES.get(type)}`);

export const typeName = (type) => NAMES.get(type);
