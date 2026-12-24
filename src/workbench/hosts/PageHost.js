import { h } from '../../shared/dom.js';
import { Messenger } from '../../shared/Messenger.js';
import { SiteRules } from '../../shared/SiteRules.js';
import { JsonDocument } from '../documents/JsonDocument.js';
import { DocumentPane } from '../panes/DocumentPane.js';
import { ResponseInfo } from './ResponseInfo.js';
import { WorkbenchHost } from './WorkbenchHost.js';

const SOURCE_ID = 'json-code-source';

export class PageHost extends WorkbenchHost {
  constructor(source) {
    super();
    this.source = source;
    this.response = ResponseInfo.current();
  }

  get isPage() {
    return true;
  }

  get url() {
    return this.source.url;
  }

  prepare(root) {
    const { head, body, documentElement } = document;
    for (const attribute of [...body.attributes]) body.removeAttribute(attribute.name);
    body.replaceChildren(h('script', { type: 'application/json', id: SOURCE_ID }, this.source.text), root);
    documentElement.classList.add('jc-page');
    documentElement.setAttribute('translate', 'no');
    head?.append(h('meta', { name: 'darkreader-lock' }), h('meta', { name: 'google', content: 'notranslate' }));
    if (!document.title) document.title = this.source.name;
  }

  reveal() {
    this.source.reveal();
  }

  async open(workbench) {
    const { text, name, url, isLines, allowsComments } = this.source;
    const document = new JsonDocument(workbench, { name, text, url, origin: SiteRules.nameOf(url), isLines, allowsComments });
    workbench.editorArea.open(new DocumentPane(workbench, document, { isClosable: false, stateKey: url }));
    if (workbench.settings.get('jsonCode.exposeJson') && self.origin !== 'null') Messenger.send('page.expose').catch(() => {});
  }
}
