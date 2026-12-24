import { PageDetector } from '../content/PageDetector.js';

if (window === window.top && !globalThis.jsonCodeDetector) {
  globalThis.jsonCodeDetector = new PageDetector(document);
  globalThis.jsonCodeDetector.start();
}
