import { StandaloneServices } from './monaco.js';

export const service = (identifier) => StandaloneServices.get(identifier);
