import {
  MAX_LEVEL,
  levelForXp,
  progressToNextLevel,
  xpRemainingToNext,
} from "../core/xp.ts";

export interface SkillsPanelHandle {
  render: () => void;
}

export interface SkillsPanelState {
  combatXp: number;
  contractingXp: number;
}

interface SkillRow {
  id: string;
  icon: string;
  label: string;
  xp: number;
}

function skillRows(state: SkillsPanelState): SkillRow[] {
  return [
    { id: "melee", icon: "MEL", label: "Melee", xp: state.combatXp },
    { id: "ranged", icon: "RNG", label: "Ranged", xp: state.combatXp },
    { id: "defense", icon: "DEF", label: "Defense", xp: state.combatXp },
    { id: "contracting", icon: "CTR", label: "Contracting", xp: state.contractingXp },
    { id: "scavenging", icon: "SCV", label: "Scavenging", xp: 0 },
    { id: "crafting", icon: "CRF", label: "Crafting", xp: 0 },
    { id: "filtering", icon: "FLT", label: "Filtering", xp: 0 },
  ];
}

function skillTooltip(row: SkillRow): string {
  const level = levelForXp(row.xp);
  const track =
    row.id === "contracting"
      ? "Contracting XP"
      : row.id === "melee" || row.id === "ranged" || row.id === "defense"
        ? "Combat XP"
        : "XP";
  if (level >= MAX_LEVEL) {
    return `${row.label} ${level}/${MAX_LEVEL} · ${row.xp} ${track} · maxed`;
  }
  return `${row.label} ${level}/${MAX_LEVEL} · ${row.xp} ${track} · ${xpRemainingToNext(row.xp)} to next · ${Math.round(progressToNextLevel(row.xp) * 100)}%`;
}

export function createSkillsPanel(
  root: HTMLElement,
  getState: () => SkillsPanelState,
): SkillsPanelHandle {
  root.innerHTML = `
    <section>
      <h2>Skills</h2>
      <div class="skill-grid" id="skill-grid"></div>
      <p id="skills-level"></p>
      <p id="skills-xp"></p>
    </section>
  `;

  const levelEl = root.querySelector<HTMLElement>("#skills-level");
  const xpEl = root.querySelector<HTMLElement>("#skills-xp");
  const grid = root.querySelector<HTMLElement>("#skill-grid");
  if (!levelEl || !xpEl || !grid) {
    throw new Error("Skills panel markup failed to mount");
  }

  const levelNode = levelEl;
  const xpNode = xpEl;
  const gridNode = grid;

  function render(): void {
    const state = getState();
    const combatLevel = levelForXp(state.combatXp);
    levelNode.textContent = `Combat ${combatLevel} / ${MAX_LEVEL}`;
    xpNode.textContent =
      combatLevel >= MAX_LEVEL
        ? `${state.combatXp} XP · maxed`
        : `${state.combatXp} XP · ${xpRemainingToNext(state.combatXp)} to next · ${Math.round(progressToNextLevel(state.combatXp) * 100)}%`;

    gridNode.innerHTML = "";
    for (const row of skillRows(state)) {
      const level = levelForXp(row.xp);
      const cell = document.createElement("div");
      cell.className = "skill-cell";
      cell.title = skillTooltip(row);
      cell.innerHTML = `
        <span class="skill-icon">${row.icon}</span>
        <span class="skill-name">${row.label}</span>
        <span class="skill-level">${level}/${MAX_LEVEL}</span>
        <span class="skill-bar"><span class="skill-bar-fill" style="width:${Math.round(progressToNextLevel(row.xp) * 100)}%"></span></span>
      `;
      gridNode.append(cell);
    }
  }

  render();
  return { render };
}
