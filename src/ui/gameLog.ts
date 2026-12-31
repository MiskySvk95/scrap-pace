export type LogFilter = "all" | "combat" | "rad" | "loot" | "system";

export interface GameLogHandle {
  render: (lines: readonly string[]) => void;
}

interface LogEntry {
  text: string;
  kind: Exclude<LogFilter, "all">;
}

function classifyLog(line: string): Exclude<LogFilter, "all"> {
  const text = line.toLowerCase();
  if (/(radiation|filter|\brad\b)/.test(text)) {
    return "rad";
  }
  if (/(loot|pickup|picked|deposit|withdrew|gravestone|reclaim|kept)/.test(text)) {
    return "loot";
  }
  if (
    /(hit|miss|damage|down|special|focus|attack|ammo|arrow|bolt|dummy|scav|stalker|thrower|combat|respawn|out of)/.test(
      text,
    )
  ) {
    return "combat";
  }
  return "system";
}

export function createGameLog(root: HTMLElement): GameLogHandle {
  root.innerHTML = `
    <div class="log-head">
      <h2>Log</h2>
      <button type="button" id="game-log-toggle">Collapse</button>
    </div>
    <div class="log-filters" id="log-filters">
      <button type="button" data-log-filter="all" class="active">All</button>
      <button type="button" data-log-filter="combat">Combat</button>
      <button type="button" data-log-filter="rad">Rad</button>
      <button type="button" data-log-filter="loot">Loot</button>
      <button type="button" data-log-filter="system">System</button>
    </div>
    <ol id="game-log-list"></ol>
  `;

  const toggle = root.querySelector<HTMLButtonElement>("#game-log-toggle");
  const filters = root.querySelector<HTMLElement>("#log-filters");
  const list = root.querySelector<HTMLOListElement>("#game-log-list");
  if (!toggle || !filters || !list) {
    throw new Error("Game log markup failed to mount");
  }

  const toggleButton = toggle;
  const filterRow = filters;
  const listNode = list;
  const buffer: LogEntry[] = [];
  let filter: LogFilter = "all";
  let expanded = false;
  let collapsed = false;
  let lastSeen = "";

  function ingest(lines: readonly string[]): void {
    for (const line of lines) {
      if (!line || line === lastSeen) {
        continue;
      }
      if (buffer.some((entry, index) => index >= buffer.length - 8 && entry.text === line)) {
        continue;
      }
      buffer.push({ text: line, kind: classifyLog(line) });
      lastSeen = line;
    }
    if (buffer.length > 48) {
      buffer.splice(0, buffer.length - 48);
    }
  }

  function render(lines: readonly string[]): void {
    ingest(lines);
    const visible = buffer.filter((entry) => filter === "all" || entry.kind === filter);
    const shown = expanded ? visible : visible.slice(-4);
    listNode.innerHTML = "";
    for (const entry of shown) {
      const item = document.createElement("li");
      item.textContent = entry.text;
      item.dataset.kind = entry.kind;
      listNode.append(item);
    }
    listNode.classList.toggle("expanded", expanded);
    root.classList.toggle("collapsed", collapsed);
    toggleButton.textContent = collapsed ? "Expand" : expanded ? "Fewer" : "More";
    for (const button of filterRow.querySelectorAll<HTMLButtonElement>("[data-log-filter]")) {
      button.classList.toggle("active", button.dataset.logFilter === filter);
    }
  }

  toggleButton.addEventListener("click", () => {
    if (collapsed) {
      collapsed = false;
    } else if (!expanded) {
      expanded = true;
    } else {
      expanded = false;
      collapsed = true;
    }
    render([]);
  });

  filterRow.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>(
      "[data-log-filter]",
    );
    const next = button?.dataset.logFilter as LogFilter | undefined;
    if (!next) {
      return;
    }
    filter = next;
    render([]);
  });

  render([]);
  return { render };
}
