import { ART_BOTTOM, ART_HEIGHT, ART_TOP, drawFrieze, layoutFor, type Layout, type Scene } from './art';
import { FRAGMENT, VERTEX } from './shader';

export type Season = 'march' | 'july';

export interface View {
  order: Scene[];
  /** A scene to hold on, or null to travel slowly along the whole cloth. */
  focus: Scene | null;
  season: Season;
  /** Skyline height as a share of the band. */
  artShare: number;
  /** River height in px. */
  river: number;
  /** Keep buildings below this line, px from the top. */
  clearTop: number;
  /** Right and bottom edge of any text over the cloth. The dye starts below it and dots stay clear of it. */
  words: { right: number; bottom: number };
}

const UNIFORMS = ['uSize', 'uDpr', 'uTime', 'uFront', 'uSeason', 'uGround', 'uScale', 'uCentre', 'uArt', 'uArtBelow', 'uSun', 'uTouch', 'uWords', 'uFrieze'] as const;

/** Draws the cloth. Falls back to a plain 2D picture where WebGL2 is missing. */
export class ClothRenderer {
  private gl: WebGL2RenderingContext | null;
  private flat: CanvasRenderingContext2D | null = null;
  private at = {} as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  private frieze = document.createElement('canvas');
  private texture: WebGLTexture | null = null;
  private layout: Layout;
  private printed = '';

  private width = 1;
  private height = 1;
  private dpr = 1;

  private centre: number | null = null;
  private travel = 0;
  private season: number;
  private front = 0;
  private revealing: boolean;
  private touch = { x: 0, y: 0, strength: 0 };

  private frame = 0;
  private clock = 0;
  private last = 0;
  private skipped = false;
  private onScreen = true;

  constructor(
    private canvas: HTMLCanvasElement,
    private view: View,
    private still: boolean,
    reveal: boolean,
  ) {
    this.layout = layoutFor(view.order);
    this.season = view.season === 'july' ? 1 : 0;
    this.revealing = reveal && !still;
    this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (this.gl) this.setup(this.gl);
    else this.flat = canvas.getContext('2d');
    canvas.addEventListener('webglcontextlost', this.lost);
    canvas.addEventListener('webglcontextrestored', this.restored);
  }

  private lost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  };
  private restored = () => {
    if (!this.gl) return;
    this.setup(this.gl);
    this.printed = '';
    this.resize();
  };

  private setup(gl: WebGL2RenderingContext) {
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.error('Cloth shader failed', gl.getProgramInfoLog(program));
      return;
    }
    gl.useProgram(program);
    gl.bindVertexArray(gl.createVertexArray());
    for (const name of UNIFORMS) this.at[name] = gl.getUniformLocation(program, name);
    this.texture = gl.createTexture();
  }

  private get artHeight() {
    const { artShare, river, clearTop } = this.view;
    return Math.max(90, Math.min(this.height * artShare, this.height - river - clearTop));
  }
  private get scale() {
    return this.artHeight / ART_TOP;
  }

  private print() {
    const max = this.gl ? Math.min(this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) as number, 6144) : 4096;
    const px = Math.min(max, Math.ceil(this.layout.width * this.scale * this.dpr));
    const key = `${this.view.order.join()}@${px}`;
    if (key === this.printed || px < 8) return;
    this.printed = key;
    this.layout = drawFrieze(this.frieze, this.view.order, px);
    const gl = this.gl;
    if (!gl) return;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.frieze);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  resize = () => {
    const box = this.canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    this.width = box.width;
    this.height = box.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, box.width < 700 ? 2 : 1.5);
    this.canvas.width = Math.round(box.width * this.dpr);
    this.canvas.height = Math.round(box.height * this.dpr);
    this.print();
    if (this.revealing && !this.front) this.front = this.view.words.bottom + this.height * 0.2;
    if (!this.revealing) this.front = this.height * 3;
    this.draw();
    this.wake();
  };

  update(view: View) {
    const reordered = view.order.join() !== this.view.order.join();
    this.view = view;
    if (reordered) {
      this.layout = layoutFor(view.order);
      this.centre = null;
    }
    this.print();
    if (this.still) this.draw();
    else this.wake();
  }

  /** Pointer position in canvas px. */
  nudge(x: number, y: number) {
    if (this.still) return;
    this.touch = { x, y, strength: Math.min(1, this.touch.strength + 0.22) };
    this.wake();
  }

  setOnScreen(on: boolean) {
    this.onScreen = on;
    if (on) this.wake();
  }

  private wake() {
    if (this.still || this.frame || !this.onScreen || !this.gl) return;
    this.last = 0;
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.frame = 0;
    if (!this.onScreen || document.hidden) return;
    this.frame = requestAnimationFrame(this.tick);
    const target = this.target();
    const moving = this.revealing || this.touch.strength > 0.02 || Math.abs((this.centre ?? target) - target) > 1;
    // Idle folds and drifting dots do not need 60 frames a second.
    this.skipped = !moving && !this.skipped;
    if (this.skipped) return;

    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016;
    this.last = now;
    this.clock += dt;
    if (this.view.focus === null) this.travel += dt;
    this.season += ((this.view.season === 'july' ? 1 : 0) - this.season) * (1 - Math.exp(-dt * 2.4));
    this.touch.strength *= Math.exp(-dt * 1.7);
    this.centre = this.centre === null ? target : this.centre + (target - this.centre) * (1 - Math.exp(-dt * 3.2));
    if (this.revealing) {
      this.front += this.height * 0.46 * dt;
      if (this.front > this.height * 1.75) {
        this.revealing = false;
        this.front = this.height * 3;
      }
    }
    this.draw();
  };

  private target() {
    const { focus, order } = this.view;
    const half = this.width / this.scale / 2;
    const clamp = (x: number) => (half * 2 >= this.layout.width ? this.layout.width / 2 : Math.min(this.layout.width - half, Math.max(half, x)));
    if (focus && this.layout.centre[focus] !== undefined) return clamp(this.layout.centre[focus]);
    // Out from the first scene to the last and back, about 22 seconds a city
    const from = clamp(0);
    const to = clamp(this.layout.width);
    const t = (this.travel / (order.length * 22)) * Math.PI;
    return from + ((to - from) * (1 - Math.cos(t))) / 2;
  }

  private draw() {
    if (this.centre === null || this.still) this.centre = this.target();
    if (this.still) this.season = this.view.season === 'july' ? 1 : 0;
    const ground = this.height - this.view.river;
    const { gl, scale } = this;
    if (!gl) return this.drawFlat(ground);
    const narrow = this.width < 700;
    const radius = (narrow ? 30 : 46) + this.season * (narrow ? 12 : 22);
    // The noon sun stands at about 36 degrees in early March and 65 in early July.
    // Beside the words it has the sky to itself, so it can rise clear of the towers.
    const sunX = this.width * (narrow ? 0.86 : 0.88);
    const beside = sunX - radius * 1.4 > this.view.words.right;
    const skyTop = Math.max(beside ? Math.min(this.view.clearTop, 84) : this.view.clearTop, 0) + radius * 1.15 + 6;
    const altitude = 0.42 + 0.58 * this.season;
    const low = ground - this.artHeight * 0.62;
    const sunY = low + (Math.min(skyTop, low) - low) * altitude;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.at.uSize, this.width, this.height);
    gl.uniform1f(this.at.uDpr, this.dpr);
    gl.uniform1f(this.at.uTime, this.clock);
    gl.uniform1f(this.at.uFront, this.front);
    gl.uniform1f(this.at.uSeason, this.season);
    gl.uniform1f(this.at.uGround, ground);
    gl.uniform1f(this.at.uScale, scale);
    gl.uniform1f(this.at.uCentre, this.centre);
    gl.uniform2f(this.at.uArt, this.layout.width, ART_TOP);
    gl.uniform1f(this.at.uArtBelow, ART_BOTTOM);
    gl.uniform3f(this.at.uSun, sunX, sunY, radius);
    gl.uniform3f(this.at.uTouch, this.touch.x, this.touch.y, this.touch.strength);
    gl.uniform2f(this.at.uWords, this.view.words.right, this.view.words.bottom);
    gl.uniform1i(this.at.uFrieze, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private drawFlat(ground: number) {
    const ctx = this.flat;
    if (!ctx) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#17205c';
    ctx.fillRect(0, 0, this.width, this.height);
    const w = this.layout.width * this.scale;
    ctx.drawImage(this.frieze, this.width / 2 - (this.centre ?? 0) * this.scale, ground - ART_TOP * this.scale, w, ART_HEIGHT * this.scale);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.canvas.removeEventListener('webglcontextlost', this.lost);
    this.canvas.removeEventListener('webglcontextrestored', this.restored);
    const gl = this.gl;
    if (gl && this.texture) gl.deleteTexture(this.texture);
  }
}
