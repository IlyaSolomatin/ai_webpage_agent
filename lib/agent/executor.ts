type Obs = { ok: boolean; observation: string; value?: any };

function getEl(agentId: string): HTMLElement | null {
  const el = document.querySelector(`[data-agent-id="${agentId}"]`) as HTMLElement | null;
  return el;
}

function isInteractive(el: Element | null): el is HTMLElement {
  if (!el) return false as any;
  const tag = (el as HTMLElement).tagName?.toLowerCase();
  if (!tag) return false as any;
  if (['button', 'input', 'select', 'textarea', 'a'].includes(tag)) return true as any;
  const role = (el as HTMLElement).getAttribute('role');
  if (role === 'button') return true as any;
  if ((el as HTMLElement).hasAttribute('contenteditable')) return true as any;
  if ((el as HTMLElement).hasAttribute('tabindex')) return true as any;
  return false as any;
}

function findInteractive(el: HTMLElement): HTMLElement {
  if (isInteractive(el)) return el;
  const found = el.querySelector('input, textarea, select, button, a, [role="button"], [contenteditable="true"], [tabindex]') as HTMLElement | null;
  return (found || el) as HTMLElement;
}

function highlight(el: HTMLElement) {
  el.classList.add('agent-highlight');
  setTimeout(() => el.classList.remove('agent-highlight'), 600);
}

function rafFlush(times = 2): Promise<void> {
  return new Promise((resolve) => {
    const step = (n: number) => (n <= 0 ? resolve() : requestAnimationFrame(() => step(n - 1)));
    step(times);
  });
}

function simulateClick(el: HTMLElement) {
  if ((el as any).disabled) return false;
  (el as HTMLElement).click();
  return true;
}

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = Object.getPrototypeOf(el);
  const desc = Object.getOwnPropertyDescriptor(proto, 'value');
  if (desc?.set) desc.set.call(el, value);
  else (el as any).value = value;
}

function setNativeChecked(el: HTMLInputElement, checked: boolean) {
  const proto = Object.getPrototypeOf(el);
  const desc = Object.getOwnPropertyDescriptor(proto, 'checked');
  if (desc?.set) desc.set.call(el, checked);
  else (el as any).checked = checked;
}

export async function click(agentId: string): Promise<Obs> {
  const el = getEl(agentId);
  if (!el) return { ok: false, observation: `not found: ${agentId}` };
  const target = findInteractive(el);
  highlight(target);
  simulateClick(target);
  // Ensure form submission if applicable
  const form = target.closest('form') as HTMLFormElement | null;
  const tag = target.tagName.toLowerCase();
  const isSubmit = (tag === 'button' && ((target as HTMLButtonElement).type || 'submit') === 'submit') || (tag === 'input' && (target as HTMLInputElement).type === 'submit');
  if (form && isSubmit) {
    if ((form as any).requestSubmit) (form as any).requestSubmit();
    else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }
  return { ok: true, observation: 'clicked' };
}

export async function focus(agentId: string): Promise<Obs> {
  const el = getEl(agentId);
  if (!el) return { ok: false, observation: `not found: ${agentId}` };
  const target = findInteractive(el);
  highlight(target);
  (target as HTMLElement).focus();
  return { ok: true, observation: 'focused' };
}

export async function blur(agentId: string): Promise<Obs> {
  const el = getEl(agentId);
  if (!el) return { ok: false, observation: `not found: ${agentId}` };
  const target = findInteractive(el);
  (target as HTMLElement).blur();
  return { ok: true, observation: 'blurred' };
}

export async function scrollIntoView(agentId: string): Promise<Obs> {
  const el = getEl(agentId);
  if (!el) return { ok: false, observation: `not found: ${agentId}` };
  const target = findInteractive(el);
  target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  highlight(target);
  return { ok: true, observation: 'scrolled' };
}

export async function typeText(agentId: string, text: string, submit?: boolean): Promise<Obs> {
  const root = getEl(agentId);
  if (!root) return { ok: false, observation: `not found: ${agentId}` };
  const el = (isInteractive(root) ? root : root.querySelector('input, textarea')) as HTMLInputElement | HTMLTextAreaElement | null;
  if (!el) return { ok: false, observation: 'no input/textarea found' };
  highlight(el);
  el.focus();
  const nextVal = (text || '').slice(0, 2000);
  setNativeValue(el, nextVal);
  el.dispatchEvent(new InputEvent('input', { bubbles: true } as any));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  if (submit) {
    const form = (el as HTMLInputElement).form;
    if (form && (form as any).requestSubmit) (form as any).requestSubmit();
    else if (form) form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    else {
      // No form: try clicking the nearest Add button in the same row/section
      const container = (root.closest('.row') || root.closest('.card') || root.parentElement || document.body) as HTMLElement;
      const candidates = Array.from(container.querySelectorAll('button, [data-agent-id]')) as HTMLElement[];
      const addBtn = candidates.find((c) => {
        const metaRaw = c.getAttribute('data-agent-meta');
        try {
          const meta = metaRaw ? JSON.parse(metaRaw) : {};
          const label: string = (meta?.label || '').toString().toLowerCase();
          const role: string = (meta?.role || '').toString().toLowerCase();
          if (role === 'button' && (label.includes('add') || label.includes('submit'))) return true;
        } catch {}
        const t = (c.innerText || '').toLowerCase();
        return t.trim() === 'add' || t.includes('add');
      });
      if (addBtn) simulateClick(addBtn);
    }
  }
  await rafFlush(2);
  return { ok: true, observation: 'typed', value: el.value };
}

export async function setValue(agentId: string, value: string): Promise<Obs> {
  const root = getEl(agentId);
  if (!root) return { ok: false, observation: `not found: ${agentId}` };
  let el = root as any as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  if (!isInteractive(root)) {
    el = root.querySelector('input, textarea, select') as any;
  }
  if (!el) return { ok: false, observation: 'no input/select/textarea found' };
  highlight(el as any);

  const tag = (el as HTMLElement).tagName.toLowerCase();
  if (tag === 'input') {
    const inp = el as HTMLInputElement;
    if (inp.type === 'checkbox') {
      const v = String(value).toLowerCase();
      const bool = v === 'true' || v === 'on' || v === '1' || v === 'yes' || v === 'checked';
      setNativeChecked(inp, bool);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, observation: 'checkbox set', value: inp.checked };
    }
    if (inp.type === 'radio') {
      setNativeChecked(inp, true);
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, observation: 'radio selected' };
    }
    setNativeValue(inp, value);
    inp.dispatchEvent(new InputEvent('input', { bubbles: true } as any));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true, observation: 'input set', value: inp.value };
  }
  if (tag === 'select') {
    const sel = el as HTMLSelectElement;
    setNativeValue(sel, value);
    sel.dispatchEvent(new InputEvent('input', { bubbles: true } as any));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true, observation: 'select set', value: sel.value };
  }
  setNativeValue(el as any, value);
  (el as any).dispatchEvent(new InputEvent('input', { bubbles: true } as any));
  (el as any).dispatchEvent(new Event('change', { bubbles: true }));
  await rafFlush(2);
  return { ok: true, observation: 'value set', value };
}

export async function selectOption(agentId: string, value: string): Promise<Obs> {
  const root = getEl(agentId);
  if (!root) return { ok: false, observation: `not found: ${agentId}` };
  const el = (isInteractive(root) ? root : root.querySelector('select')) as HTMLSelectElement | null;
  if (!el) return { ok: false, observation: 'no select found' };
  highlight(el);
  let setVal = value;
  const options = Array.from(el.options);
  if (!options.some((o) => o.value === setVal)) {
    const byText = options.find((o) => o.textContent?.toLowerCase() === String(value).toLowerCase());
    if (byText) setVal = byText.value;
    else {
      const byCiValue = options.find((o) => o.value.toLowerCase() === String(value).toLowerCase());
      if (byCiValue) setVal = byCiValue.value;
    }
  }
  setNativeValue(el, setVal);
  el.dispatchEvent(new InputEvent('input', { bubbles: true } as any));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return { ok: true, observation: 'option selected', value: el.value };
}

export async function readText(agentId: string): Promise<Obs> {
  const el = getEl(agentId) as any;
  if (!el) return { ok: false, observation: `not found: ${agentId}` };
  const v = (el?.innerText ?? el?.value ?? '').toString();
  return { ok: true, observation: 'read', value: v };
}

export async function waitFor(agentId: string, state: 'visible' | 'hidden' | 'enabled' | 'disabled', timeoutMs = 4000): Promise<Obs> {
  const start = Date.now();
  function check(): Obs | undefined {
    const el = getEl(agentId) as HTMLElement | null;
    if (!el) return state === 'hidden' ? { ok: true, observation: 'hidden (not found)' } : undefined;
    const style = window.getComputedStyle(el);
    const visible = el.offsetWidth > 0 && el.offsetHeight > 0 && style.visibility !== 'hidden' && style.display !== 'none';
    const disabled = (el as any).disabled === true;
    if (state === 'visible' && visible) return { ok: true, observation: 'visible' };
    if (state === 'hidden' && !visible) return { ok: true, observation: 'hidden' };
    if (state === 'enabled' && !disabled) return { ok: true, observation: 'enabled' };
    if (state === 'disabled' && disabled) return { ok: true, observation: 'disabled' };
    return undefined;
  }
  return new Promise<Obs>((resolve) => {
    const iv = setInterval(() => {
      const res = check();
      if (res) { clearInterval(iv); resolve(res); }
      else if (Date.now() - start > timeoutMs) { clearInterval(iv); resolve({ ok: false, observation: 'timeout' }); }
    }, 120);
  });
}

export type Executor = {
  click: typeof click;
  focus: typeof focus;
  blur: typeof blur;
  scrollIntoView: typeof scrollIntoView;
  typeText: typeof typeText;
  setValue: typeof setValue;
  selectOption: typeof selectOption;
  readText: typeof readText;
  waitFor: typeof waitFor;
  submitForm: typeof submitForm;
};

export const executor: Executor = {
  click, focus, blur, scrollIntoView, typeText, setValue, selectOption, readText, waitFor, submitForm
};

export async function submitForm(agentId?: string): Promise<Obs> {
  let el: HTMLElement | null = null;
  if (agentId) el = getEl(agentId);
  let form: HTMLFormElement | null = null;
  if (el) form = el.closest('form') as HTMLFormElement | null;
  if (!form) form = document.querySelector('form[data-agent-id]');
  if (!form) {
    const forms = Array.from(document.querySelectorAll('form')) as HTMLFormElement[];
    form = forms.find((f) => f.querySelector('[data-agent-id][data-agent-meta]')) || null;
  }
  if (!form) return { ok: false, observation: 'no form found' };
  highlight(form as any);
  if ((form as any).requestSubmit) (form as any).requestSubmit();
  else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await rafFlush(2);
  return { ok: true, observation: 'form submitted' };
}


