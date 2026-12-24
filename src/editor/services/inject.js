export const inject = (target, identifiers) => {
  identifiers.forEach((identifier, index) => identifier(target, undefined, index));
};
