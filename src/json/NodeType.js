export const NodeType = Object.freeze({
  Object: 1,
  Array: 2,
  String: 3,
  Number: 4,
  Boolean: 5,
  Null: 6,
  Invalid: 7,
});

export const isContainerType = (type) => type === NodeType.Object || type === NodeType.Array;
