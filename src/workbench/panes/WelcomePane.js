import { h, icon } from '../../shared/dom.js';
import { t } from '../../shared/I18n.js';
import { logo } from '../widgets/Images.js';
import { Pane } from './Pane.js';

const ACTIONS = [
  ['new-file', 'jsonCode.newFile'],
  ['folder-opened', 'jsonCode.openFile'],
  ['clippy', 'jsonCode.openClipboard'],
  ['link', 'jsonCode.openUrl'],
];

const HELP = [
  ['terminal', 'workbench.action.showCommands'],
  ['symbol-color', 'workbench.action.selectTheme'],
  ['settings-gear', 'workbench.action.openSettings'],
  ['keyboard', 'workbench.action.openGlobalKeybindings'],
];

export class WelcomePane extends Pane {
  constructor(workbench) {
    super(workbench, { id: 'welcome', title: t('welcome.title') });
  }

  renderIcon() {
    return logo();
  }

  create() {
    const { commands } = this.workbench;
    const row = (name, id) =>
      h('button', { class: 'jc-welcome-action', type: 'button', onclick: () => commands.run(id) }, icon(name), h('span', {}, commands.titleOf(id)), h('kbd', {}, commands.keyLabel(id)));
    this.element.tabIndex = -1;
    this.element.append(
      h(
        'div',
        { class: 'jc-welcome' },
        h('h1', {}, 'JSON Code'),
        h('p', {}, t('welcome.hint')),
        h('h3', {}, t('welcome.start')),
        ACTIONS.map(([name, id]) => row(name, id)),
        h('h3', {}, t('welcome.customize')),
        HELP.map(([name, id]) => row(name, id)),
      ),
    );
  }
}
