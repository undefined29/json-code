const registry = globalThis.customElements ?? { get: () => undefined, define: () => undefined };

export { registry as customElements };
