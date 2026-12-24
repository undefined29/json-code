import { styleText } from 'node:util';

export class Logger {
  constructor(title) {
    this.started = performance.now();
    console.log(`\n${styleText(['bold', 'cyan'], `{ } ${title}`)}\n`);
  }

  step(name, details = '') {
    console.log(`  ${styleText('green', '✔')} ${name.padEnd(22)} ${styleText('gray', details)}`);
  }

  fail(error) {
    console.log(`  ${styleText('red', '✖')} ${error.message}\n`);
  }

  done(text) {
    const seconds = ((performance.now() - this.started) / 1000).toFixed(1);
    console.log(`\n  ${styleText(['bold', 'green'], text)} ${styleText('gray', `за ${seconds} с`)}\n`);
  }

  static size(bytes) {
    return bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} МБ` : `${Math.round(bytes / 1e3)} КБ`;
  }
}
