import { Emitter, Event } from 'monaco-editor/base/common/event.js';

export class LayoutService {
  constructor(container) {
    this.mainContainer = container;
    this.activeContainer = container;
    this.containers = [container];
    this.offset = () => ({ top: 0, quickPickTop: 0 });
    this.layouted = new Emitter();
    this.onDidLayoutMainContainer = this.layouted.event;
    this.onDidLayoutActiveContainer = this.layouted.event;
    this.onDidLayoutContainer = Event.map(this.layouted.event, (dimension) => ({ container, dimension }));
    this.onDidAddContainer = Event.None;
    this.onDidChangeActiveContainer = Event.None;
    this.focusTarget = null;
    new ResizeObserver(() => this.layouted.fire(this.mainContainerDimension)).observe(container);
  }

  get mainContainerDimension() {
    return { width: this.mainContainer.clientWidth, height: this.mainContainer.clientHeight };
  }

  get activeContainerDimension() {
    return this.mainContainerDimension;
  }

  get mainContainerOffset() {
    return this.offset();
  }

  get activeContainerOffset() {
    return this.offset();
  }

  getContainer() {
    return this.mainContainer;
  }

  whenContainerStylesLoaded() {
    return undefined;
  }

  focus() {
    this.focusTarget?.();
  }
}
