// The skyline, drawn the way a blue-print block prints: solid resist white with the detail
// knocked out so the dyed cloth shows through, plus a few spots of a second colour.
// Everything is in "units" with y pointing up from the riverbank.
import type { CityId } from '@/lib/types';

export type Scene = 'halifax' | CityId;

export const SCENE_WIDTH: Record<Scene, number> = { halifax: 820, budapest: 980, vienna: 1150, prague: 980 };
export const ART_TOP = 430;
export const ART_BOTTOM = 26;
export const ART_HEIGHT = ART_TOP + ART_BOTTOM;

const WHITE = '#ffffff';
const HALF = 'rgba(214,226,255,0.5)';
const FAINT = 'rgba(196,212,250,0.26)';
const RED = '#e2492c';
const GOLD = '#f5b52e';
const GREEN = '#3fa58c';

type Ctx = CanvasRenderingContext2D;
type P = [number, number];

function press(ctx: Ctx) {
  const shape = (color: string, draw: () => void) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    draw();
    ctx.fill();
  };
  const cut = (draw: () => void) => {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    shape('#000', draw);
    ctx.restore();
  };
  const line = (color: string, width: number, draw: () => void, knock = false) => {
    ctx.save();
    if (knock) ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    draw();
    ctx.stroke();
    ctx.restore();
  };
  const poly = (...pts: P[]) => {
    ctx.moveTo(...pts[0]);
    for (const p of pts.slice(1)) ctx.lineTo(...p);
    ctx.closePath();
  };
  const rect = (x: number, y: number, w: number, h: number) => ctx.rect(x, y, w, h);
  const dot = (x: number, y: number, r: number) => {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
  };
  /** Round-headed opening standing on y. */
  const arch = (x: number, y: number, w: number, h: number) => {
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x - w / 2, y + h - w / 2);
    ctx.arc(x, y + h - w / 2, w / 2, Math.PI, 0, true);
    ctx.lineTo(x + w / 2, y);
    ctx.closePath();
  };
  /** Pointed Gothic opening. */
  const lancet = (x: number, y: number, w: number, h: number) => {
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x - w / 2, y + h * 0.55);
    ctx.quadraticCurveTo(x - w / 2, y + h * 0.85, x, y + h);
    ctx.quadraticCurveTo(x + w / 2, y + h * 0.85, x + w / 2, y + h * 0.55);
    ctx.lineTo(x + w / 2, y);
    ctx.closePath();
  };
  const row = (n: number, from: number, to: number, each: (x: number, i: number) => void) => {
    for (let i = 0; i < n; i++) each(n === 1 ? (from + to) / 2 : from + ((to - from) * i) / (n - 1), i);
  };
  /** Thin tower with a needle roof and a bead on top. */
  const spire = (x: number, y: number, w: number, h: number, roof: number, color = WHITE) => {
    shape(WHITE, () => rect(x - w / 2, y, w, h));
    shape(color, () => poly([x - w * 0.72, y + h], [x + w * 0.72, y + h], [x, y + h + roof]));
    shape(WHITE, () => dot(x, y + h + roof + 2, Math.max(2, w * 0.17)));
  };
  /** Swelling dome with ribs knocked out. */
  const dome = (x: number, y: number, r: number, h: number, color: string, ribs = 5) => {
    shape(color, () => {
      ctx.moveTo(x - r, y);
      ctx.bezierCurveTo(x - r * 1.04, y + h * 0.62, x - r * 0.5, y + h * 0.94, x, y + h);
      ctx.bezierCurveTo(x + r * 0.5, y + h * 0.94, x + r * 1.04, y + h * 0.62, x + r, y);
      ctx.closePath();
    });
    line('#000', 2, () => {
      row(ribs, -0.72, 0.72, (k) => {
        ctx.moveTo(x + r * k, y + 3);
        ctx.quadraticCurveTo(x + r * k * 1.02, y + h * 0.62, x + r * k * 0.18, y + h * 0.93);
      });
    }, true);
  };
  return { ctx, shape, cut, line, poly, rect, dot, arch, lancet, row, spire, dome };
}
type Press = ReturnType<typeof press>;

const at = (p: Press, x: number, y: number, scale: number, draw: () => void) => {
  p.ctx.save();
  p.ctx.translate(x, y);
  p.ctx.scale(scale, scale);
  draw();
  p.ctx.restore();
};

/* ---------- folk filler: tulips, wheat, birds ---------- */

function tulip(p: Press, x: number, h: number, color: string) {
  const { ctx } = p;
  p.line(WHITE, 3, () => { ctx.moveTo(x, 0); ctx.lineTo(x, h * 0.62); });
  for (const s of [-1, 1]) {
    p.shape(WHITE, () => {
      ctx.moveTo(x, h * 0.08);
      ctx.quadraticCurveTo(x + s * h * 0.3, h * 0.14, x + s * h * 0.27, h * 0.46);
      ctx.quadraticCurveTo(x + s * h * 0.07, h * 0.38, x, h * 0.08);
    });
  }
  p.shape(color, () => {
    ctx.moveTo(x, h * 0.55);
    ctx.bezierCurveTo(x - h * 0.25, h * 0.6, x - h * 0.2, h * 0.85, x - h * 0.19, h);
    ctx.lineTo(x - h * 0.085, h * 0.87);
    ctx.lineTo(x, h * 1.04);
    ctx.lineTo(x + h * 0.085, h * 0.87);
    ctx.lineTo(x + h * 0.19, h);
    ctx.bezierCurveTo(x + h * 0.2, h * 0.85, x + h * 0.25, h * 0.6, x, h * 0.55);
  });
  p.cut(() => p.dot(x, h * 0.72, h * 0.045));
}

function wheat(p: Press, x: number, h: number, lean = 0) {
  const { ctx } = p;
  p.line(WHITE, 2.4, () => { ctx.moveTo(x, 0); ctx.quadraticCurveTo(x, h * 0.5, x + lean, h); });
  for (let i = 0; i < 6; i++) {
    const t = 0.42 + i * 0.1;
    const cx = x + lean * t * t;
    for (const s of [-1, 1]) {
      p.shape(WHITE, () => ctx.ellipse(cx + s * h * 0.055, h * t + 4, h * 0.03, h * 0.075, s * -0.5, 0, Math.PI * 2));
    }
  }
  p.shape(WHITE, () => ctx.ellipse(x + lean, h * 1.02, h * 0.03, h * 0.08, 0, 0, Math.PI * 2));
}

function bird(p: Press, x: number, y: number, s: number, flip = 1) {
  const { ctx } = p;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * flip, s);
  p.shape(WHITE, () => {
    ctx.moveTo(-26, 4);
    ctx.quadraticCurveTo(-8, -12, 12, -4);
    ctx.quadraticCurveTo(22, 0, 22, 9);
    ctx.lineTo(31, 10);
    ctx.lineTo(22, 13);
    ctx.quadraticCurveTo(16, 19, 9, 12);
    ctx.quadraticCurveTo(-6, 8, -26, 4);
  });
  p.shape(WHITE, () => {
    ctx.moveTo(6, 7);
    ctx.quadraticCurveTo(-8, 34, -24, 34);
    ctx.quadraticCurveTo(-16, 16, -8, 3);
  });
  p.cut(() => { p.dot(17, 11, 1.9); p.dot(-5, 13, 2); p.dot(-11, 21, 1.8); });
  ctx.restore();
}

/** Beaded garland that carries the eye from one city to the next. */
function garland(p: Press, from: number, to: number, y: number, sag: number) {
  const n = Math.round((to - from) / 13);
  p.shape(WHITE, () => {
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      p.dot(from + (to - from) * t, y - Math.sin(Math.PI * t) * sag, i % 5 === 0 ? 4 : 2.3);
    }
  });
}

/* ---------- Halifax ---------- */

function halifax(p: Press) {
  const { ctx, shape, cut, line, poly, rect, dot, arch, row } = p;

  // Peggy's Cove light on its granite
  shape(HALF, () => {
    ctx.moveTo(20, 0);
    ctx.bezierCurveTo(30, 34, 66, 40, 92, 44);
    ctx.bezierCurveTo(130, 60, 214, 58, 240, 36);
    ctx.bezierCurveTo(276, 34, 300, 18, 306, 0);
  });
  line('#000', 2.4, () => {
    ctx.moveTo(62, 8); ctx.quadraticCurveTo(84, 26, 122, 28);
    ctx.moveTo(196, 38); ctx.quadraticCurveTo(222, 26, 236, 8);
    ctx.moveTo(140, 10); ctx.quadraticCurveTo(160, 20, 184, 14);
  }, true);
  shape(WHITE, () => poly([128, 44], [204, 44], [190, 210], [142, 210]));
  cut(() => { arch(166, 44, 16, 32); rect(161, 104, 10, 16); rect(162, 158, 8, 14); });
  line('#000', 2, () => { ctx.moveTo(151, 46); ctx.lineTo(156, 208); ctx.moveTo(181, 46); ctx.lineTo(176, 208); }, true);
  shape(WHITE, () => rect(132, 210, 68, 9));
  shape(RED, () => rect(147, 222, 38, 34));
  cut(() => row(3, 154, 178, (x) => rect(x - 3.5, 227, 7, 22)));
  shape(RED, () => poly([140, 256], [192, 256], [174, 282], [158, 282]));
  shape(WHITE, () => dot(166, 288, 5));
  line(WHITE, 3, () => {
    for (const a of [-0.32, 0, 0.32]) {
      ctx.moveTo(204, 240); ctx.lineTo(204 + 92 * Math.cos(a), 240 + 92 * Math.sin(a));
      ctx.moveTo(128, 240); ctx.lineTo(128 - 92 * Math.cos(a), 240 + 92 * Math.sin(a));
    }
  });

  // A schooner under full sail
  at(p, 420, 0, 1, () => {
    shape(WHITE, () => {
      ctx.moveTo(-88, 30); ctx.lineTo(104, 36);
      ctx.quadraticCurveTo(76, 2, 34, 0); ctx.lineTo(-58, 0);
      ctx.quadraticCurveTo(-80, 6, -88, 30);
    });
    line('#000', 2, () => { ctx.moveTo(-78, 20); ctx.lineTo(82, 24); }, true);
    line(WHITE, 4, () => {
      ctx.moveTo(-34, 30); ctx.lineTo(-34, 206);
      ctx.moveTo(30, 32); ctx.lineTo(30, 188);
      ctx.moveTo(104, 36); ctx.lineTo(142, 50);
    });
    shape(WHITE, () => {
      poly([-39, 42], [-104, 46], [-88, 148], [-39, 170]);
      poly([25, 44], [-27, 44], [-25, 138], [25, 158]);
      poly([35, 176], [35, 60], [92, 50]);
      poly([46, 188], [98, 56], [138, 54]);
      poly([-38, 176], [-80, 154], [-38, 202]);
    });
    line('#000', 1.8, () => {
      for (const t of [0.33, 0.66]) {
        ctx.moveTo(-39, 42 + 128 * t); ctx.lineTo(-104 + 16 * t, 46 + 102 * t);
        ctx.moveTo(25, 44 + 114 * t); ctx.lineTo(-27 + 2 * t, 44 + 94 * t);
      }
    }, true);
  });

  // The Old Town Clock on Citadel Hill
  shape(FAINT, () => {
    ctx.moveTo(506, 0);
    ctx.bezierCurveTo(560, 60, 620, 74, 676, 74);
    ctx.bezierCurveTo(736, 74, 780, 44, 812, 0);
  });
  at(p, 674, 58, 1, () => {
    shape(WHITE, () => { rect(-62, 0, 124, 52); poly([-70, 52], [70, 52], [0, 78]); });
    cut(() => row(7, -50, 50, (x) => arch(x, 6, 9, 36)));
    shape(WHITE, () => { rect(-34, 70, 68, 34); rect(-40, 104, 80, 6); });
    cut(() => row(3, -20, 20, (x) => arch(x, 76, 10, 22)));
    shape(WHITE, () => rect(-27, 110, 54, 50));
    cut(() => dot(0, 135, 19));
    shape(WHITE, () => dot(0, 135, 15));
    line('#000', 2.6, () => { ctx.moveTo(0, 135); ctx.lineTo(0, 146); ctx.moveTo(0, 135); ctx.lineTo(8, 131); }, true);
    shape(WHITE, () => { rect(-32, 160, 64, 6); rect(-18, 166, 36, 26); });
    cut(() => row(3, -10, 10, (x) => arch(x, 168, 6, 20)));
    p.dome(0, 192, 23, 30, GREEN, 3);
    shape(WHITE, () => dot(0, 226, 4.5));
  });
  bird(p, 296, 338, 0.9);
  bird(p, 560, 292, 0.7, -1);
  tulip(p, 772, 62, RED);
  wheat(p, 800, 74, 6);
}

/* ---------- Budapest ---------- */

function parliament(p: Press) {
  const { ctx, shape, cut, line, poly, rect, lancet, row, spire, dome, dot } = p;
  shape(WHITE, () => { rect(-232, 0, 464, 84); rect(-224, 88, 448, 20); });
  row(12, -214, -66, (x, i) => i % 2 === 0 && spire(x, 108, 5, 12, 26));
  row(12, 66, 214, (x, i) => i % 2 === 1 && spire(x, 108, 5, 12, 26));
  shape(HALF, () => { poly([-214, 108], [-62, 108], [-70, 140], [-204, 140]); poly([214, 108], [62, 108], [70, 140], [204, 140]); });
  for (const s of [-1, 1]) {
    shape(WHITE, () => rect(s * 206 - 24, 0, 48, 124));
    shape(WHITE, () => poly([s * 206 - 26, 124], [s * 206 + 26, 124], [s * 206, 170]));
    spire(s * 206 - 22, 110, 6, 22, 30);
    spire(s * 206 + 22, 110, 6, 22, 30);
    spire(s * 62, 84, 15, 92, 70);
    spire(s * 118, 84, 8, 44, 42);
    cut(() => { lancet(s * 62, 112, 6, 32); lancet(s * 206, 88, 13, 28); });
  }
  shape(WHITE, () => { rect(-50, 0, 100, 166); rect(-58, 160, 116, 9); });
  cut(() => row(5, -36, 36, (x) => lancet(x, 116, 9, 38)));
  dome(0, 169, 50, 100, RED, 7);
  row(6, -50, 50, (x) => spire(x, 164, 5, 12, 22));
  shape(WHITE, () => rect(-9, 262, 18, 26));
  cut(() => lancet(0, 266, 6, 18));
  shape(WHITE, () => poly([-13, 288], [13, 288], [0, 348]));
  shape(WHITE, () => dot(0, 352, 5));
  cut(() => {
    row(27, -222, 222, (x) => lancet(x, 10, 9, 34));
    row(27, -222, 222, (x) => rect(x - 2.5, 56, 5, 16));
  });
  line('#000', 2, () => { ctx.moveTo(-232, 50); ctx.lineTo(232, 50); }, true);
}

function chainBridge(p: Press) {
  const { ctx, shape, cut, line, rect, arch } = p;
  line(WHITE, 4.5, () => {
    ctx.moveTo(-196, 30); ctx.quadraticCurveTo(-126, 54, -84, 116);
    ctx.quadraticCurveTo(0, 8, 84, 116);
    ctx.quadraticCurveTo(126, 54, 196, 30);
  });
  line(WHITE, 1.8, () => {
    for (let x = -66; x <= 66; x += 11) { ctx.moveTo(x, 26); ctx.lineTo(x, 62 + (x * x) / 118); }
    for (const s of [-1, 1]) for (let i = 1; i < 8; i++) { const x = 84 + i * 13; ctx.moveTo(s * x, 26); ctx.lineTo(s * x, 32 + ((196 - x) ** 2) / 158); }
  });
  shape(WHITE, () => rect(-206, 16, 412, 11));
  for (const s of [-1, 1]) {
    shape(WHITE, () => { rect(s * 84 - 20, -26, 40, 144); rect(s * 84 - 26, 118, 52, 10); rect(s * 84 - 22, 128, 44, 6); });
    cut(() => { arch(s * 84, 28, 18, 58); rect(s * 84 - 14, 98, 28, 4); });
  }
}

function budapest(p: Press) {
  const { ctx, shape, cut, line, poly, rect, dot, arch, lancet, row, spire } = p;

  // Castle Hill with Matthias Church and the Fisherman's Bastion
  shape(FAINT, () => {
    ctx.moveTo(8, 0); ctx.bezierCurveTo(40, 92, 120, 112, 214, 112);
    ctx.bezierCurveTo(300, 112, 370, 60, 404, 0);
  });
  at(p, 188, 100, 1, () => {
    shape(WHITE, () => rect(-10, 0, 96, 52));
    shape(GOLD, () => poly([-6, 52], [82, 52], [74, 88], [2, 88]));
    line('#000', 2.4, () => {
      for (const y of [58, 68, 78]) { ctx.moveTo(-2, y); for (let i = 0; i < 9; i++) ctx.lineTo(3 + i * 10, y + (i % 2 ? 0 : 7)); }
    }, true);
    cut(() => row(4, 6, 70, (x) => lancet(x, 10, 9, 30)));
    shape(WHITE, () => rect(-40, 0, 32, 118));
    cut(() => { lancet(-24, 66, 11, 34); lancet(-24, 14, 13, 34); });
    row(3, -38, -10, (x) => spire(x, 114, 5, 12, 22));
    shape(WHITE, () => poly([-37, 118], [-11, 118], [-24, 206]));
    cut(() => { rect(-30, 140, 12, 3); rect(-28, 158, 8, 3); });
    shape(WHITE, () => dot(-24, 210, 4));
    for (const [x, w, h] of [[-122, 34, 46], [-84, 24, 34], [112, 34, 46], [148, 24, 32]] as const) {
      shape(WHITE, () => { rect(x - w / 2, -14, w, h + 14); poly([x - w * 0.66, h], [x + w * 0.66, h], [x, h + w * 1.5]); });
      shape(WHITE, () => dot(x, h + w * 1.5 + 3, 2.8));
      cut(() => row(3, x - w * 0.3, x + w * 0.3, (k) => arch(k, h - 18, w * 0.17, 13)));
    }
    shape(WHITE, () => { rect(-106, -14, 66, 22); rect(86, -14, 66, 22); });
    cut(() => { row(5, -98, -50, (x) => arch(x, -10, 8, 13)); row(5, 92, 146, (x) => arch(x, -10, 8, 13)); });
  });

  at(p, 206, 0, 0.98, () => chainBridge(p));
  at(p, 692, 0, 1.02, () => parliament(p));
  bird(p, 440, 316, 0.85);
  bird(p, 948, 268, 0.7, -1);
  tulip(p, 430, 78, RED);
  wheat(p, 410, 62, -8);
  wheat(p, 452, 60, 8);
}

/* ---------- Vienna ---------- */

function stephansdom(p: Press) {
  const { ctx, shape, cut, line, poly, rect, lancet, row, spire, dot } = p;
  shape(WHITE, () => rect(26, 0, 168, 78));
  cut(() => row(6, 46, 178, (x) => lancet(x, 10, 13, 50)));
  row(7, 32, 190, (x) => spire(x, 76, 5, 10, 18));
  // The glazed zigzag roof
  shape(GOLD, () => poly([26, 82], [194, 82], [180, 186], [40, 186]));
  line('#000', 5.5, () => {
    for (let r = 0; r < 4; r++) {
      const y = 96 + r * 24;
      const inset = 2 + r * 3.4;
      ctx.moveTo(26 + inset, y);
      for (let i = 1; i <= 12; i++) ctx.lineTo(26 + inset + ((168 - inset * 2) * i) / 12, y + (i % 2 ? 15 : 0));
    }
  }, true);
  shape(WHITE, () => rect(-30, 0, 60, 136));
  cut(() => { lancet(0, 8, 22, 54); lancet(-11, 78, 11, 44); lancet(11, 78, 11, 44); });
  for (const s of [-1, 1]) spire(s * 30, 100, 9, 34, 44);
  shape(WHITE, () => rect(-22, 136, 44, 82));
  cut(() => { lancet(-8, 150, 8, 48); lancet(8, 150, 8, 48); });
  for (const s of [-1, 1]) spire(s * 21, 196, 7, 20, 40);
  shape(WHITE, () => poly([-17, 218], [17, 218], [0, 398]));
  cut(() => { for (let y = 238; y < 350; y += 20) { const w = 13 * (1 - (y - 218) / 180); poly([-w, y], [w, y], [0, y + 9]); } });
  shape(WHITE, () => dot(0, 402, 5.5));
}

function karlskirche(p: Press) {
  const { ctx, shape, cut, line, poly, rect, arch, row, dome, dot } = p;
  for (const s of [-1, 1]) {
    shape(WHITE, () => rect(s * 136 - 27, 0, 54, 78));
    shape(HALF, () => { ctx.moveTo(s * 136 - 31, 78); ctx.quadraticCurveTo(s * 136, 128, s * 136 + 31, 78); });
    cut(() => { arch(s * 136, 6, 22, 46); rect(s * 136 - 9, 58, 18, 8); });
  }
  shape(WHITE, () => { rect(-112, 0, 224, 58); rect(-54, 58, 108, 22); poly([-60, 78], [60, 78], [0, 108]); });
  cut(() => row(6, -42, 42, (x) => rect(x - 4.5, 8, 9, 52)));
  shape(WHITE, () => rect(-58, 100, 116, 62));
  cut(() => row(4, -39, 39, (x) => ctx.ellipse(x, 130, 7, 16, 0, 0, Math.PI * 2)));
  shape(WHITE, () => rect(-66, 160, 132, 8));
  dome(0, 168, 62, 84, GREEN, 6);
  shape(WHITE, () => { rect(-12, 248, 24, 24); });
  cut(() => arch(0, 252, 8, 16));
  dome(0, 272, 14, 18, GREEN, 1);
  shape(WHITE, () => dot(0, 295, 4.5));
  // The two carved columns
  for (const s of [-1, 1]) {
    shape(WHITE, () => { rect(s * 88 - 14, 0, 28, 192); rect(s * 88 - 19, 192, 38, 8); rect(s * 88 - 11, 200, 22, 16); });
    dome(s * 88, 216, 14, 17, GREEN, 1);
    line('#000', 3, () => {
      for (let y = 18; y < 176; y += 17) { ctx.moveTo(s * 88 - 15, y); ctx.quadraticCurveTo(s * 88, y + 3, s * 88 + 15, y + 12); }
    }, true);
  }
}

function riesenrad(p: Press) {
  const { ctx, shape, cut, line, rect, dot } = p;
  const cy = 132;
  const r = 104;
  line(WHITE, 5, () => { ctx.moveTo(-54, 0); ctx.lineTo(0, cy); ctx.lineTo(54, 0); });
  line(WHITE, 4, () => { ctx.moveTo(r, cy); ctx.arc(0, cy, r, 0, Math.PI * 2); ctx.moveTo(r - 13, cy); ctx.arc(0, cy, r - 13, 0, Math.PI * 2); });
  line(WHITE, 1.5, () => { for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; ctx.moveTo(0, cy); ctx.lineTo(Math.cos(a) * r, cy + Math.sin(a) * r); } });
  shape(WHITE, () => dot(0, cy, 11));
  cut(() => dot(0, cy, 4.5));
  for (let i = 0; i < 15; i++) {
    const a = ((i + 0.5) / 15) * Math.PI * 2;
    const x = Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    cut(() => rect(x - 13, y - 11, 26, 22));
    shape(RED, () => rect(x - 10.5, y - 8.5, 21, 17));
    cut(() => { rect(x - 7, y - 1, 5, 6); rect(x + 2, y - 1, 5, 6); });
  }
}

function secession(p: Press) {
  const { ctx, shape, cut, rect, row } = p;
  shape(WHITE, () => { rect(-78, 0, 156, 62); rect(-44, 0, 88, 84); });
  cut(() => { rect(-11, 0, 22, 40); rect(-34, 60, 68, 4); row(3, -64, -54, (x) => rect(x - 1.4, 12, 2.8, 36)); row(3, 54, 64, (x) => rect(x - 1.4, 12, 2.8, 36)); });
  for (const s of [-1, 1]) shape(WHITE, () => { rect(s * 31 - 9, 84, 18, 14); });
  // The dome of golden laurel leaves
  for (let ring = 0; ring < 4; ring++) {
    const rr = 6 + ring * 9.5;
    const n = 5 + ring * 6;
    shape(GOLD, () => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + ring * 0.4;
        const x = Math.cos(a) * rr;
        const y = 116 + Math.sin(a) * rr;
        ctx.moveTo(x, y);
        ctx.ellipse(x, y, 6.6, 3, a + 0.7, 0, Math.PI * 2);
      }
    });
  }
}

function vienna(p: Press) {
  at(p, 142, 0, 1, () => stephansdom(p));
  at(p, 434, 0, 0.98, () => secession(p));
  at(p, 696, 0, 1, () => karlskirche(p));
  at(p, 1014, 0, 1, () => riesenrad(p));
  bird(p, 470, 300, 0.8);
  bird(p, 868, 322, 0.75, -1);
  wheat(p, 30, 66, -7);
  tulip(p, 54, 80, GOLD);
  tulip(p, 884, 60, GOLD);
}

/* ---------- Prague ---------- */

function tyn(p: Press) {
  const { shape, cut, poly, rect, lancet, row, dot, spire } = p;
  shape(WHITE, () => { rect(-34, 0, 68, 108); poly([-38, 108], [38, 108], [0, 168]); });
  cut(() => { lancet(0, 34, 26, 62); dot(0, 126, 7); });
  for (const s of [-1, 1]) {
    const x = s * 58;
    shape(WHITE, () => { rect(x - 25, 0, 50, 176); rect(x - 29, 176, 58, 7); });
    cut(() => { lancet(x, 116, 15, 42); lancet(x, 58, 13, 36); rect(x - 12, 24, 24, 16); });
    shape(WHITE, () => poly([x - 21, 183], [x + 21, 183], [x, 316]));
    for (const k of [-1, 1]) {
      spire(x + k * 22, 178, 8, 14, 44);
      spire(x + k * 11, 226, 5, 8, 34);
    }
    cut(() => { rect(x - 9, 216, 18, 3); rect(x - 6, 250, 12, 3); });
    shape(GOLD, () => dot(x, 320, 5.5));
  }
  // Gabled houses in front
  shape(WHITE, () => {
    for (const [x, w, h] of [[-104, 46, 62], [98, 50, 70]] as const) { rect(x - w / 2, 0, w, h); poly([x - w / 2 - 3, h], [x + w / 2 + 3, h], [x, h + 32]); }
  });
  cut(() => { for (const x of [-104, 98]) { row(2, x - 10, x + 10, (k) => { rect(k - 4.5, 38, 9, 13); }); p.arch(x, 0, 15, 26); } });
}

function charlesBridge(p: Press) {
  const { ctx, shape, cut, line, poly, rect, dot, arch, row, spire } = p;
  shape(WHITE, () => rect(-262, -26, 524, 86));
  cut(() => row(5, -204, 204, (x) => { ctx.moveTo(x - 40, -30); ctx.lineTo(x - 40, 2); ctx.arc(x, 2, 40, Math.PI, 0, true); ctx.lineTo(x + 40, -30); }));
  line('#000', 2.2, () => { ctx.moveTo(-262, 50); ctx.lineTo(262, 50); }, true);
  // Statues, one with the five-star halo of John of Nepomuk
  row(6, -218, 128, (x, i) => {
    shape(WHITE, () => { rect(x - 6, 60, 12, 10); poly([x - 7, 70], [x + 7, 70], [x + 3.5, 98], [x - 3.5, 98]); dot(x, 102, 4.6); });
    if (i === 3) shape(GOLD, () => { for (let k = 0; k < 5; k++) { const a = Math.PI * (0.1 + k * 0.2); dot(x + Math.cos(a) * 13, 102 + Math.sin(a) * 13, 2.4); } });
  });
  // Old Town bridge tower
  shape(WHITE, () => { rect(172, 0, 78, 196); rect(166, 196, 90, 8); });
  cut(() => { arch(211, 26, 34, 74); row(3, 191, 231, (x) => arch(x, 126, 10, 30)); rect(186, 172, 50, 4); });
  shape(WHITE, () => poly([176, 204], [246, 204], [232, 276], [190, 276]));
  cut(() => { rect(196, 224, 30, 3); rect(198, 242, 26, 3); rect(200, 258, 22, 3); });
  for (const x of [172, 250]) spire(x, 186, 11, 26, 50);
  spire(196, 272, 4, 6, 20);
  spire(226, 272, 4, 6, 20);
}

function castle(p: Press) {
  const { ctx, shape, cut, poly, rect, lancet, row, spire, dome, dot } = p;
  shape(FAINT, () => {
    ctx.moveTo(-236, 0); ctx.bezierCurveTo(-190, 96, -100, 134, 0, 136);
    ctx.bezierCurveTo(110, 136, 190, 88, 228, 0);
  });
  at(p, 0, 128, 1, () => {
    shape(WHITE, () => { rect(-168, -10, 320, 46); poly([-172, 36], [156, 36], [148, 52], [-164, 52]); });
    cut(() => { row(18, -156, 140, (x) => rect(x - 3, 16, 6, 10)); row(18, -156, 140, (x) => rect(x - 3, -2, 6, 10)); });
    shape(WHITE, () => { rect(-50, 36, 120, 48); poly([-52, 84], [72, 84], [64, 108], [-44, 108]); });
    cut(() => row(6, -38, 58, (x) => lancet(x, 52, 8, 28)));
    row(7, -46, 66, (x) => spire(x, 82, 4, 6, 14));
    shape(WHITE, () => rect(0, 84, 34, 72));
    cut(() => { lancet(17, 104, 13, 34); });
    dome(17, 156, 18, 26, GREEN, 1);
    shape(WHITE, () => rect(11, 180, 12, 12));
    dome(17, 192, 8, 20, GREEN, 0);
    shape(WHITE, () => dot(17, 216, 3.4));
    for (const x of [-44, -22]) { shape(WHITE, () => rect(x - 9, 36, 18, 98)); shape(WHITE, () => poly([x - 11, 134], [x + 11, 134], [x, 194])); shape(WHITE, () => dot(x, 197, 2.8)); cut(() => lancet(x, 100, 6, 24)); }
  });
}

function prague(p: Press) {
  at(p, 262, 0, 1, () => castle(p));
  at(p, 298, 0, 1, () => charlesBridge(p));
  at(p, 760, 0, 1.02, () => tyn(p));
  bird(p, 566, 322, 0.85);
  bird(p, 936, 288, 0.7, -1);
  tulip(p, 604, 76, GREEN);
  wheat(p, 584, 60, -7);
  wheat(p, 936, 70, 8);
  tulip(p, 914, 58, GREEN);
}

const SCENES: Record<Scene, (p: Press) => void> = { halifax, budapest, vienna, prague };

export interface Layout {
  width: number;
  /** Centre of each scene, in units from the left. */
  centre: Record<Scene, number>;
}

export function layoutFor(order: Scene[]): Layout {
  let x = 0;
  const centre = {} as Record<Scene, number>;
  for (const s of order) {
    centre[s] = x + SCENE_WIDTH[s] / 2;
    x += SCENE_WIDTH[s];
  }
  return { width: x, centre };
}

/** Draw the whole frieze into a transparent canvas `width` pixels wide. */
export function drawFrieze(canvas: HTMLCanvasElement, order: Scene[], widthPx: number) {
  const layout = layoutFor(order);
  const s = widthPx / layout.width;
  canvas.width = Math.round(widthPx);
  canvas.height = Math.round(ART_HEIGHT * s);
  const ctx = canvas.getContext('2d');
  if (!ctx) return layout;
  ctx.setTransform(s, 0, 0, -s, 0, ART_TOP * s);
  const p = press(ctx);
  let x = 0;
  order.forEach((scene, i) => {
    ctx.save();
    ctx.translate(x, 0);
    SCENES[scene](p);
    ctx.restore();
    x += SCENE_WIDTH[scene];
    if (i < order.length - 1) garland(p, x - 96, x + 60, 214, 34);
  });
  // Riverbank: a plain band with a beaded edge, like the selvedge of the cloth
  p.shape(WHITE, () => p.rect(0, -7, layout.width, 7));
  p.shape(WHITE, () => { for (let d = 8; d < layout.width; d += 16) p.dot(d, -15, d % 80 === 8 ? 4 : 2.4); });
  return layout;
}
