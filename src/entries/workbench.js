import '../workbench/styles/index.css';
import { Workbench } from '../workbench/Workbench.js';
import { EditorHost } from '../workbench/hosts/EditorHost.js';
import { PageHost } from '../workbench/hosts/PageHost.js';

globalThis.JsonCode = { Workbench, EditorHost, PageHost };
