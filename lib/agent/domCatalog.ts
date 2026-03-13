export type CatalogEntry = {
  agentId: string;
  meta: Record<string, any>;
};

function isVisible(el: Element) {
  const rect = (el as HTMLElement).getBoundingClientRect();
  const style = window.getComputedStyle(el);
  return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
}

export function buildDomCatalog(): CatalogEntry[] {
  const nodes = Array.from(document.querySelectorAll('[data-agent-id]')) as HTMLElement[];
  return nodes.map((el) => {
    const agentId = el.getAttribute('data-agent-id') || '';
    const rawMeta = el.getAttribute('data-agent-meta');
    let meta: Record<string, any> = {};
    try { meta = rawMeta ? JSON.parse(rawMeta) : {}; } catch { meta = {}; }

    const tag = el.tagName.toLowerCase();
    const ariaLabel = el.getAttribute('aria-label') || undefined;
    const name = (el as HTMLInputElement).name || undefined;
    const placeholder = (el as HTMLInputElement).placeholder || undefined;
    const value = (el as HTMLInputElement).value || undefined;
    const href = (el as HTMLAnchorElement).href || undefined;
    const disabled = (el as HTMLInputElement | HTMLButtonElement).disabled ?? false;
    const text = (el.innerText || '').trim().slice(0, 200);

    const merged = {
      role: meta.role,
      tag,
      text,
      placeholder,
      ariaLabel,
      name,
      value,
      href,
      disabled,
      visible: isVisible(el),
      ...meta
    };

    return { agentId, meta: merged };
  });
}


