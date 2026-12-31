import type { TileCoord } from "../core/movement.ts";

export interface RadarBlip {
  id: string;
  tile: TileCoord;
  kind: "npc" | "target" | "gate" | "stash" | "other";
  visible?: boolean;
}

export interface RadarHudHandle {
  render: () => void;
  dispose: () => void;
}

export function createRadarHud(
  canvas: HTMLCanvasElement,
  getState: () => {
    player: TileCoord;
    yaw: number;
    width: number;
    height: number;
    blips: readonly RadarBlip[];
  },
): RadarHudHandle {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create radar canvas");
  }
  const context = ctx;
  let frame = 0;
  let disposed = false;

  function draw(): void {
    const { player, yaw, width, height, blips } = getState();
    const size = canvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 6;
    context.clearRect(0, 0, size, size);
    context.save();
    context.beginPath();
    context.arc(cx, cy, radius, 0, Math.PI * 2);
    context.clip();

    context.fillStyle = "#141814";
    context.fillRect(0, 0, size, size);
    context.strokeStyle = "rgba(168, 145, 104, 0.4)";
    context.lineWidth = 1;
    for (let i = 1; i <= 3; i += 1) {
      context.beginPath();
      context.arc(cx, cy, (radius * i) / 3, 0, Math.PI * 2);
      context.stroke();
    }

    const scale = (radius - 8) / Math.max(width, height, 1);
    const cos = Math.cos(-yaw);
    const sin = Math.sin(-yaw);

    for (const blip of blips) {
      if (blip.visible === false) {
        continue;
      }
      const dx = (blip.tile.x - player.x) * scale * 2.1;
      const dz = (blip.tile.z - player.z) * scale * 2.1;
      const rx = dx * cos - dz * sin;
      const rz = dx * sin + dz * cos;
      const x = cx + rx;
      const y = cy + rz;
      if ((x - cx) ** 2 + (y - cy) ** 2 > (radius - 4) ** 2) {
        continue;
      }
      if (blip.kind === "gate") {
        context.fillStyle = "#ff9900";
        context.fillRect(x - 4, y - 4, 8, 8);
      } else if (blip.kind === "target") {
        context.fillStyle = "#e06050";
        context.beginPath();
        context.arc(x, y, 4, 0, Math.PI * 2);
        context.fill();
      } else if (blip.kind === "npc") {
        context.fillStyle = "#39ff14";
        context.beginPath();
        context.arc(x, y, 3.6, 0, Math.PI * 2);
        context.fill();
      } else if (blip.kind === "stash") {
        context.fillStyle = "#e0c070";
        context.fillRect(x - 3.5, y - 3.5, 7, 7);
      } else {
        context.fillStyle = "#9b927c";
        context.fillRect(x - 2, y - 2, 4, 4);
      }
    }

    context.fillStyle = "#f0e6cc";
    context.beginPath();
    context.arc(cx, cy, 3.2, 0, Math.PI * 2);
    context.fill();

    context.strokeStyle = "#ff9900";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(cx, cy);
    context.lineTo(cx + Math.sin(-yaw) * (radius - 12), cy - Math.cos(-yaw) * (radius - 12));
    context.stroke();
    context.restore();

    context.strokeStyle = "#6a5340";
    context.lineWidth = 2;
    context.beginPath();
    context.arc(cx, cy, radius, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = "#ff9900";
    context.font = "700 10px Consolas, monospace";
    context.textAlign = "center";
    const nx = cx + Math.sin(-yaw) * (radius - 8);
    const ny = cy - Math.cos(-yaw) * (radius - 8);
    context.fillText("N", nx, ny + 3);
  }

  function loop(): void {
    if (disposed) {
      return;
    }
    draw();
    frame = window.requestAnimationFrame(loop);
  }

  loop();
  return {
    render: draw,
    dispose: () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
    },
  };
}
