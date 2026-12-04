export interface ChipFilterOptions {
  chipsSelector: string;
  itemsSelector: string;
  countSelector?: string;
  emptySelector?: string;
  allValue?: string;
  itemDataKey?: string;
  itemNoun?: string;
}

/** 绑定一组 chip 与卡片列表；返回 false 表示页面结构不完整。 */
export function setupChipFilter(options: ChipFilterOptions, signal: AbortSignal): boolean {
  const chips = [...document.querySelectorAll<HTMLButtonElement>(options.chipsSelector)];
  const items = [...document.querySelectorAll<HTMLElement>(options.itemsSelector)];
  const count = options.countSelector
    ? document.querySelector<HTMLElement>(options.countSelector)
    : undefined;
  const empty = options.emptySelector
    ? document.querySelector<HTMLElement>(options.emptySelector)
    : undefined;
  if (!chips.length || !items.length) return false;

  const allValue = options.allValue ?? '全部';
  const itemDataKey = options.itemDataKey ?? 'kind';
  const itemNoun = options.itemNoun ?? '条';

  const apply = (chip: HTMLButtonElement) => {
    const value = chip.dataset[itemDataKey] ?? allValue;
    chips.forEach((item) => item.classList.toggle('is-active', item === chip));
    let visible = 0;
    for (const item of items) {
      const matches = value === allValue || item.dataset[itemDataKey] === value;
      item.hidden = !matches;
      item.classList.toggle('is-filtered', !matches);
      if (matches) visible += 1;
    }
    if (count) count.textContent = `${visible} ${itemNoun}`;
    if (empty) empty.hidden = visible !== 0;
  };

  chips.forEach((chip) => {
    chip.addEventListener('click', () => apply(chip), { signal });
  });
  return true;
}
