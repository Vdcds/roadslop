// Use the same controls and handlers as mouse and keyboard navigation.
export function controllerMenu(
  direction: number,
  select: boolean,
  back: boolean,
  start: boolean,
) {
  const dialog = document.querySelector<HTMLElement>(
    ".pause-panel, .soundtrack-library, .help",
  );
  const root = dialog ?? document.querySelector<HTMLElement>("[data-ui]");
  if (!root) return;
  if (back) {
    dialog
      ?.querySelector<HTMLButtonElement>(
        ".pause-title button[aria-label='Close settings'], .soundtrack-heading button, .help button",
      )
      ?.click();
    return;
  }
  const items = Array.from(
    root.querySelectorAll<HTMLElement>(
      "button,select,input[type=range],input[type=checkbox]",
    ),
  ).filter(
    (el) =>
      !el.closest("[inert], [hidden]") &&
      !el.matches(":disabled") &&
      el.getClientRects().length,
  );
  if (!items.length) return;
  const primary = root.querySelector<HTMLElement>(
    ".start-actions .primary, .pause-footer .primary",
  );
  const focused = document.activeElement;
  let item = items.find((el) => el === focused) ?? primary ?? items[0];
  if (start && primary) item = primary;
  if (direction) {
    const step = direction === 12 || direction === 14 ? -1 : 1;
    if (direction >= 14 && item instanceof HTMLSelectElement) {
      item.selectedIndex =
        (item.selectedIndex + step + item.length) % item.length;
      item.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (
      direction >= 14 &&
      item instanceof HTMLInputElement &&
      item.type === "range"
    ) {
      item.valueAsNumber = Math.max(
        0,
        Math.min(1, item.valueAsNumber + step * 0.05),
      );
      item.dispatchEvent(new Event("input", { bubbles: true }));
    } else if (dialog?.matches(".help")) {
      dialog.scrollBy({ top: step * 100 });
    } else {
      item = items[(items.indexOf(item) + step + items.length) % items.length];
    }
  }
  item.focus({ preventScroll: true });
  if (!dialog?.matches(".help"))
    item.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (select || start) {
    if (item instanceof HTMLSelectElement) {
      item.selectedIndex = (item.selectedIndex + 1) % item.length;
      item.dispatchEvent(new Event("change", { bubbles: true }));
    } else item.click();
  }
}
