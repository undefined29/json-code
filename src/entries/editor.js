import { I18n } from '../shared/I18n.js';
import { Settings } from '../shared/Settings.js';
import { Store } from '../shared/Store.js';

const loadScript = (source) =>
  new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = source;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });

const launch = async () => {
  const settings = await new Settings(new Store()).load();
  if (I18n.resolve(settings.get('jsonCode.language')) === 'ru') await loadScript('nls/ru.js');
  await loadScript('workbench.js');
  const { Workbench, EditorHost } = globalThis.JsonCode;
  await Workbench.launch(new EditorHost());
};

launch();
