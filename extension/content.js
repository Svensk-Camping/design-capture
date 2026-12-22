// Adds "Layout" below "HTML" in Claude Design's "Copy as" menu.
//
// The row runs the editor's own "HTML" command and changes only what reaches the clipboard:
// the editor calls navigator.clipboard.write with the HTML, and this script replaces it with
// the Design Capture outline of that HTML. Runs in the page's own world (manifest "world":
// "MAIN") because the clipboard call is the page's. Nothing is sent or stored.
(() => {
  const convert = globalThis.__designCapture;
  delete globalThis.__designCapture;
  if (!navigator.clipboard?.write || !globalThis.ClipboardItem) return;

  const ROW = "data-copy-as-layout";
  const isOff = (row) => row.hasAttribute("data-disabled") || row.getAttribute("aria-disabled") === "true";

  // ---- Clipboard ---------------------------------------------------------------------------
  const nativeWrite = navigator.clipboard.write.bind(navigator.clipboard);
  let pending = null; // { name, unmark } from the click on Layout until the editor's clipboard call
  let refuseRetry = false;

  navigator.clipboard.write = (items) => {
    // The editor tries a failed write once more. That retry carries the HTML, so refuse it: the
    // editor then shows its own "couldn't copy" message.
    if (refuseRetry) { refuseRetry = false; return Promise.reject(new DOMException("Copy as layout failed", "NotAllowedError")); }
    restoreMessages();
    if (!pending || !items[0]?.types.includes("text/html")) return nativeWrite(items);
    const { name, unmark } = pending;
    pending = null;
    return writeLayout(items[0], name, unmark);
  };

  async function writeLayout(item, name, unmark) {
    const restore = allowLargeImages();
    let captured = false;
    const layout = (async () => {
      const blob = await item.getType("text/html"); // settles when the editor's capture is done
      captured = true;
      return new Blob([convert(await blob.text(), name)], { type: "text/plain" });
    })();
    layout.catch(() => {}).finally(() => { restore(); unmark(); });
    try {
      // The promise is handed over at once, so the write still counts as part of the click.
      await nativeWrite([new ClipboardItem({ "text/plain": layout })]);
    } catch (error) {
      if (captured) { refuseRetry = true; console.error("[copy as layout]", error); }
      throw error;
    } finally {
      relabelMessages();
    }
  }

  // The editor refuses HTML over 8,000,000 characters, nearly always because of embedded images.
  // The outline has no images, so during a layout copy their data is left out of oversized markup.
  function allowLargeImages() {
    const undo = ["innerHTML", "outerHTML"].map((key) => {
      const original = Object.getOwnPropertyDescriptor(Element.prototype, key);
      Object.defineProperty(Element.prototype, key, {
        ...original,
        get() {
          const html = original.get.call(this);
          return html.length > 8e6 ? html.replace(/data:[a-z0-9.+\/-]*(?:;[a-z0-9.=+-]+)*,[^"')\s]{1024,}/gi, "data:,") : html;
        },
      });
      return () => Object.defineProperty(Element.prototype, key, original);
    });
    return () => undo.forEach((f) => f());
  }

  // ---- Components --------------------------------------------------------------------------
  // The export has no component names. The open artboards do, so while the editor captures, each
  // design-system component gets a container-name that says what it is; the converter reads it.
  // A container-name has no visible effect, and it is set from a temporary style sheet, so the
  // artboard's own elements are never changed.
  const HOST = "sc-host-x"; // the wrapper around a component …
  const MOUNT = "data-dc-mount"; // … or the component's own element, when the editor uses no wrapper

  function markComponents() {
    const undo = [];
    for (const frame of document.querySelectorAll("iframe")) {
      try {
        const doc = frame.contentDocument;
        const rules = doc ? markRules(doc) : [];
        if (!rules.length) continue;
        const sheet = new frame.contentWindow.CSSStyleSheet();
        sheet.replaceSync(rules.join("\n"));
        doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
        undo.push(() => { doc.adoptedStyleSheets = [...doc.adoptedStyleSheets].filter((s) => s !== sheet); });
      } catch (error) {
        console.warn("[copy as layout] component names are not available", error);
      }
    }
    return () => { for (const f of undo.splice(0)) f(); };
  }

  function markRules(doc) {
    const component = `.${HOST},[${MOUNT}]`;
    const rules = [];
    for (const el of doc.querySelectorAll(`${component},[data-dc-tpl]`)) {
      let mark;
      if (el.matches(component)) {
        const label = componentLabel(el);
        if (label) mark = `dc-${el.classList.contains(HOST) ? "host" : "root"}-${hex(label)}`;
      } else if (el.parentElement?.closest(component)) mark = "dc-slot"; // the artboard's own content
      if (mark) rules.push(`${pathTo(el)}{container-name:${mark}!important}`);
    }
    return rules;
  }

  const hex = (text) => [...new TextEncoder().encode(text)].map((b) => b.toString(16).padStart(2, "0")).join("");

  function pathTo(el) {
    const steps = [];
    for (; el.parentElement; el = el.parentElement) steps.unshift(`:nth-child(${[...el.parentElement.children].indexOf(el) + 1})`);
    return [":root", ...steps].join(">");
  }

  // "BenefitCard tone=highlight icon=tag". The runtime puts most components in a React element
  // named "<Library>.<Component> in <artboard>", with the component's settings on its child. A
  // component in another component's content can lack that element; its own function has the name.
  function componentLabel(el) {
    const wrapped = el.classList.contains(HOST);
    const own = el[Object.keys(el).find((key) => key.startsWith("__reactFiber$"))];
    let outermost;
    for (let fiber = wrapped ? own?.child : own?.return; fiber && typeof fiber.type !== "string"; fiber = wrapped ? fiber.child : fiber.return) {
      const props = fiber.memoizedProps ?? {};
      const guard = "hintSize" in props && /^(\S+)(?: or its content)?(?: in .*)?$/.exec(props.name ?? "")?.[1];
      if (guard) return describe(guard.split(".").slice(1).join(".") || guard, fiber.child?.memoizedProps, el);
      const name = typeof fiber.type === "function" ? fiber.type.displayName || fiber.type.name : "";
      if (/^[A-Z]\w{2,}$/.test(name) && !(wrapped && outermost)) outermost = [name, props];
    }
    return outermost ? describe(...outermost, el) : "";
  }

  const describe = (name, props, el) => [name, ...settings(props ?? {}, el)].join(" ");

  // Settings that are neither shown as text in the component nor an address.
  function settings(props, el) {
    const text = el.textContent;
    return Object.entries(props).flatMap(([key, value]) => {
      if (!["string", "number", "boolean"].includes(typeof value) || value === "" || key === "children" || key.startsWith("__")) return [];
      const shown = String(value);
      if (/^(src|image|class|className|id)$|href$/i.test(key) || shown.length > 40 || /^(#|\/|https?:|data:|blob:)/.test(shown)) return [];
      if (typeof value === "string" && text.includes(shown)) return [];
      return [`${key}=${/^[\w.-]+$/.test(shown) ? shown : JSON.stringify(shown)}`];
    });
  }

  // ---- Messages ----------------------------------------------------------------------------
  // The editor says "Copied as HTML" (or that it could not). After a layout copy, say layout.
  const relabelled = new Map(); // text node -> the editor's own text

  function relabelMessages() {
    const relabel = () => {
      for (const message of document.querySelectorAll("[data-mc-toast],[role=status],[role=alert]")) {
        const texts = document.createTreeWalker(message, NodeFilter.SHOW_TEXT);
        for (let text; (text = texts.nextNode()); ) {
          if (!/\bHTML\b/.test(text.data)) continue;
          relabelled.set(text, text.data);
          text.data = text.data.replace(/\bHTML\b/, "layout");
        }
      }
    };
    relabel();
    const observer = new MutationObserver(relabel);
    observer.observe(document, { childList: true, subtree: true, characterData: true });
    stopRelabelling = () => observer.disconnect();
    setTimeout(stopRelabelling, 2000); // the message appears as soon as the copy ends
  }
  let stopRelabelling = () => {};

  // The editor reuses a message that is still showing, so give it back its own text.
  function restoreMessages() {
    stopRelabelling();
    for (const [text, original] of relabelled) if (text.data === original.replace(/\bHTML\b/, "layout")) text.data = original;
    relabelled.clear();
  }

  // ---- Menu --------------------------------------------------------------------------------
  const rowsOf = (menu) => [...menu.querySelectorAll("[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio]")];
  const labelOf = (row) => row.querySelector("span")?.textContent.trim() ?? "";

  // The HTML row follows the SVG row, as "HTML" in the submenu or "Copy as HTML" in the short menu.
  // The format names are the same in every language.
  const findHtmlRow = (rows) => rows.find((row, i) => /\bHTML\b/.test(labelOf(row)) && i > 0 && /\bSVG\b/.test(labelOf(rows[i - 1])));

  const selectedArtboardName = () => {
    const titles = document.querySelectorAll('[data-testid^="mega-artboard-title-"][data-sel] [data-mega-title-text]');
    return titles.length === 1 ? titles[0].textContent.trim() : "";
  };

  function highlight(row, on, byKey) {
    row.toggleAttribute("data-highlighted", on);
    if (on && byKey) row.setAttribute("data-cds-focus-by", "key"); else row.removeAttribute("data-cds-focus-by");
  }

  function addRow(menu) {
    const htmlRow = findHtmlRow(rowsOf(menu));
    if (!htmlRow || menu.querySelector(`[${ROW}]`)) return;
    // Copy the editor's row, so the new one has its look in every theme.
    const holder = htmlRow.parentElement.getAttribute("role") === "none" ? htmlRow.parentElement : htmlRow;
    const copy = holder.cloneNode(true);
    for (const el of [copy, ...copy.querySelectorAll("[id]")]) el.removeAttribute("id");
    const row = copy.matches("[role=menuitem]") ? copy : copy.querySelector("[role=menuitem]");
    const label = labelOf(htmlRow);
    row.querySelector("span").textContent = label.replace("HTML", label === "HTML" ? "Layout" : "layout");
    row.setAttribute(ROW, "");
    highlight(row, false);

    row.addEventListener("pointerenter", () => { if (!isOff(row)) highlight(row, true); });
    row.addEventListener("pointerleave", () => highlight(row, false));
    row.addEventListener("blur", () => highlight(row, false));
    row.addEventListener("click", (event) => {
      event.stopPropagation();
      if (isOff(row)) return;
      const request = pending = { name: selectedArtboardName(), unmark: markComponents() };
      htmlRow.click();
      setTimeout(() => { if (pending === request) { pending = null; request.unmark(); } }, 1000); // the editor did not copy after all
    });
    holder.after(copy);
  }

  new MutationObserver(() => {
    for (const menu of document.querySelectorAll("[role=menu]")) addRow(menu);
  }).observe(document, { childList: true, subtree: true });

  // The editor's arrow keys know only its own rows, so step on and off the new row here.
  document.addEventListener("keydown", (event) => {
    const current = document.activeElement;
    const menu = current?.closest?.("[role=menu]");
    const row = menu?.querySelector(`[${ROW}]`);
    if (!row) return;
    if (current === row && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault(); event.stopImmediatePropagation();
      row.click();
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const rows = rowsOf(menu).filter((r) => !isOff(r) || r === current);
    const at = rows.indexOf(current);
    if (!step || at < 0) return;
    const next = rows[(at + step + rows.length) % rows.length];
    if (next !== row && current !== row) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (next === row) rows.forEach((r) => r.removeAttribute("data-highlighted"));
    next.focus();
    if (next === row) highlight(row, true, true);
  }, true);
})();
