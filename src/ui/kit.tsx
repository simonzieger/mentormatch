/** Small building blocks used on every screen, so that the same thing always looks and works the same. */
import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { Icon, type IconName } from "./icons";
import { cls } from "./util";

/** Title of a screen and one sentence below it. */
export function PageHead({ title, children }: { title: ComponentChildren; children?: ComponentChildren }) {
  return (
    <div class="page-head">
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </div>
  );
}

/** A group of related rows on one surface, with an optional heading above and a note below. */
export function Group(p: { title?: ComponentChildren; step?: number; done?: boolean; end?: ComponentChildren; foot?: ComponentChildren; class?: string; children: ComponentChildren }) {
  return (
    <section class={cls("group-wrap", p.class)}>
      {(p.title || p.end) && (
        <div class="group-head">
          <h2>
            {p.step && <span class={cls("step-no", p.done && "done")}>{p.done ? <Icon name="check" size={13} title="Done" /> : p.step}</span>}
            {p.title}
          </h2>
          {p.end}
        </div>
      )}
      <div class="group">{p.children}</div>
      {p.foot && <p class="group-foot">{p.foot}</p>}
    </section>
  );
}

/** One row of a group: text on the left, a control on the right. */
export function Row(p: { icon?: IconName; tone?: "good" | "warn" | "off"; title: ComponentChildren; sub?: ComponentChildren; children?: ComponentChildren; label?: boolean; class?: string }) {
  const body = (
    <>
      {p.icon && <span class={cls("row-icon", p.tone)}><Icon name={p.icon} /></span>}
      <span class="row-text">
        <span class="row-title">{p.title}</span>
        {p.sub && <span class="row-sub">{p.sub}</span>}
      </span>
      {p.children && <span class="row-end">{p.children}</span>}
    </>
  );
  return p.label ? <label class={cls("row", p.class)}>{body}</label> : <div class={cls("row", p.class)}>{body}</div>;
}

/** On/off setting that works at once. */
export function Switch({ on, onChange, disabled, label }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label?: string }) {
  return (
    <input class="switch" type="checkbox" role="switch" aria-label={label} checked={on} disabled={disabled}
      onChange={(e) => onChange((e.target as HTMLInputElement).checked)} />
  );
}

/** A few choices, one is active. */
export function Segmented<T extends string>(p: { value: T; options: { value: T; label: ComponentChildren; count?: number; tone?: "warn" }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div
      class="segmented" role="tablist" aria-label={p.label}
      onKeyDown={(e) => {
        const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!d) return;
        const i = (p.options.findIndex((o) => o.value === p.value) + d + p.options.length) % p.options.length;
        p.onChange(p.options[i].value);
        (e.currentTarget.children[i] as HTMLElement).focus();
      }}
    >
      {p.options.map((o) => (
        <button role="tab" aria-selected={p.value === o.value} tabIndex={p.value === o.value ? 0 : -1} class={cls(p.value === o.value && "active", o.tone)} onClick={() => p.onChange(o.value)}>
          {o.label}
          {o.count !== undefined && <span class="count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** A hint that needs attention ("warn") or only informs ("info"). */
export function Note({ tone = "info", children }: { tone?: "info" | "warn" | "good"; children: ComponentChildren }) {
  return (
    <div class={cls("note", tone)} role={tone === "warn" ? "alert" : undefined}>
      <Icon name={tone === "warn" ? "warn" : tone === "good" ? "checkCircle" : "info"} />
      <div>{children}</div>
    </div>
  );
}

/** Pull-down menu behind an icon button. Arrow keys move, Return chooses. Closes on a choice, a click elsewhere, or Esc. */
export function Menu({ label, children }: { label: string; children: ComponentChildren }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("mousedown", away);
    return () => window.removeEventListener("mousedown", away);
  }, [open]);
  useLayoutEffect(() => {
    if (open) ref.current?.querySelector<HTMLElement>(".menu-list button:not(:disabled)")?.focus();
  }, [open]);
  const close = () => {
    ref.current?.querySelector<HTMLElement>(".icon-btn")?.focus();
    setOpen(false);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) return;
    // The list behind the menu must not react to the same key.
    if (["Escape", "ArrowDown", "ArrowUp", "Tab"].includes(e.key)) e.stopPropagation();
    if (e.key === "Escape") close();
    if (e.key === "Tab") setOpen(false);
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...ref.current!.querySelectorAll<HTMLElement>(".menu-list button:not(:disabled)")];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
  };
  return (
    <div class="menu" ref={ref} onKeyDown={onKeyDown}>
      <button class="icon-btn" aria-label={label} title={label} aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="more" /></button>
      {open && <div class="menu-list" onClick={close}>{children}</div>}
    </div>
  );
}

/**
 * A sheet for one closed task (rules, texts, guide). Changes work at once, so Esc, a click outside and "Done" all just
 * close it. `onDiscard` (only while something is changed) offers the way back.
 */
export function Sheet(p: { title: string; onClose: () => void; onDiscard?: () => void; wide?: boolean; done?: string; foot?: ComponentChildren; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      class={cls("sheet", p.wide && "wide")}
      aria-label={p.title}
      onCancel={(e) => {
        e.preventDefault();
        p.onClose();
      }}
      onMouseDown={(e) => e.target === ref.current && p.onClose()}
    >
      <div class="sheet-in">
        <div class="sheet-head">
          <h2>{p.title}</h2>
        </div>
        <div class="sheet-body">{p.children}</div>
        <div class="sheet-foot">
          <span>{p.foot}</span>
          <span class="btn-row">
            {p.onDiscard && <button onClick={() => { p.onDiscard!(); p.onClose(); }}>Discard changes</button>}
            <button class="primary" onClick={p.onClose}>{p.done ?? "Done"}</button>
          </span>
        </div>
      </div>
    </dialog>
  );
}

/** Asks before something that is hard to take back. No button has the focus, so that Return does nothing by accident. */
export function Confirm(p: { title: string; action: string; onYes: () => void; onNo: () => void; children?: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} class="alert-box" aria-label={p.title} onCancel={(e) => { e.preventDefault(); p.onNo(); }}>
      <h2 tabIndex={-1} autoFocus>{p.title}</h2>
      {p.children}
      <div class="alert-btns">
        <button onClick={p.onNo}>Cancel</button>
        <button class="danger" onClick={p.onYes}>{p.action}</button>
      </div>
    </dialog>
  );
}

/** Button that opens the file dialog. */
export function FileButton(p: { accept: string; onFile: (f: File) => void; children: ComponentChildren }) {
  return (
    <label class="btn">
      {p.children}
      <input
        type="file"
        accept={p.accept}
        onChange={(e) => {
          const el = e.target as HTMLInputElement;
          if (el.files?.[0]) p.onFile(el.files[0]);
          el.value = "";
        }}
      />
    </label>
  );
}

/** Three bars: how much two people have in common. The exact score is in the tooltip. */
export function Fit({ score }: { score: number }) {
  const level = score >= 20 ? 3 : score >= 8 ? 2 : score >= 0 ? 1 : 0;
  const word = ["poor", "basic", "good", "very good"][level];
  return (
    <span class={cls("fit", `fit-${level}`)} title={`Fit: ${word} (${score} points)`} role="img" aria-label={`Fit: ${word}, ${score} points`}>
      <i /><i /><i />
    </span>
  );
}
