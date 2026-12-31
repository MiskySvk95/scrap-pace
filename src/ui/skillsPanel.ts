import {
  MAX_LEVEL,
  MIN_LEVEL,
  levelForXp,
  progressToNextLevel,
  xpRemainingToNext,
} from "../core/xp.ts";

export interface SkillsPanelHandle {
  render: () => void;
}

export function createSkillsPanel(
  root: HTMLElement,
  getXp: () => number,
): SkillsPanelHandle {
  root.innerHTML = `
    <section>
      <h2>Skills</h2>
      <p id="skills-level"></p>
      <p id="skills-xp"></p>
      <div class="skill-grid" id="skill-grid"></div>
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
    const xp = getXp();
    const level = levelForXp(xp);
    levelNode.textContent = `Combat ${level} / ${MAX_LEVEL}`;
    xpNode.textContent =
      level >= MAX_LEVEL
        ? `${xp} XP · maxed`
        : `${xp} XP · ${xpRemainingToNext(xp)} to next · ${Math.round(progressToNextLevel(xp) * 100)}%`;
    gridNode.innerHTML = "";
    for (let value = MIN_LEVEL; value <= MAX_LEVEL; value += 1) {
      const cell = document.createElement("div");
      cell.className = "skill-cell";
      if (value < level) {
        cell.classList.add("reached");
      }
      if (value === level) {
        cell.classList.add("reached", "current");
      }
      cell.textContent = String(value);
      cell.title = `Combat level ${value}`;
      gridNode.append(cell);
    }
  }

  render();
  return { render };
}
