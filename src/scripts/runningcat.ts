// Runs the cat engine (WebAssembly, crate cat-web of runningcat-cursor-pet) over the page.
import wasmUrl from '../assets/cat_web.wasm?url';

interface Engine {
  memory: WebAssembly.Memory;
  start(w: number, h: number, scale: number, seed: number): void;
  resize(w: number, h: number, scale: number, now: number): void;
  cat(id: number, coat: number, mode: number, size: number, yarn: number, now: number): void;
  remove(id: number, now: number): void;
  act(id: number, action: number, now: number): void;
  pointer(x: number, y: number, now: number): void;
  press(now: number): number;
  release(now: number): void;
  tick(now: number): number;
  sprites(): number;
  list(): number;
  paint(index: number): number;
}

const FIELDS = 7;
const MAX_CATS = 8;
const COATS = 12;
const stage = document.getElementById('cats')!;
const panel = document.getElementById('panel')!;
const stopButton = panel.querySelector<HTMLButtonElement>('[data-do=stop]')!;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const cats = [{ coat: 0, mode: 0 }];
let engine: Engine | undefined;
let running = false;
let frame = 0;
let timer = 0;
let ratio = 1;

const shown = new Map<number, { canvas: HTMLCanvasElement; look: string }>();
const t0 = performance.now();
const now = () => performance.now() - t0;
const size = () => (innerWidth < 700 ? 1.1 : 1.5);
const measure = () => { ratio = Math.min(devicePixelRatio || 1, 2); };

function dress() {
  cats.forEach((c, i) => engine?.cat(i + 1, c.coat, c.mode, size(), 1, now()));
}

function draw(e: Engine) {
  const n = e.sprites();
  const list = new Float64Array(e.memory.buffer, e.list(), n * FIELDS).slice();
  const seen = new Set<number>();
  for (let i = 0; i < n; i++) {
    const [key, x, y, w, h, low, high] = list.subarray(i * FIELDS, (i + 1) * FIELDS);
    seen.add(key);
    let s = shown.get(key);
    if (!s) {
      s = { canvas: stage.appendChild(document.createElement('canvas')), look: '' };
      shown.set(key, s);
    }
    const { canvas } = s;
    const look = `${low}.${high}.${w}.${h}`;
    if (look !== s.look) {
      s.look = look;
      const at = e.paint(i);
      if (at) {
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          canvas.style.width = `${w / ratio}px`;
          canvas.style.height = `${h / ratio}px`;
        }
        canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(e.memory.buffer, at, w * h * 4).slice(), w, h), 0, 0);
      }
    }
    canvas.style.zIndex = String(i);
    canvas.style.transform = `translate(${x / ratio}px, ${y / ratio}px)`;
  }
  for (const [key, s] of shown) {
    if (!seen.has(key)) {
      s.canvas.remove();
      shown.delete(key);
    }
  }
}

function step() {
  frame = 0;
  if (!engine || !running || document.hidden) return;
  const due = engine.tick(now());
  draw(engine);
  if (due < 0) return;
  const wait = due - now();
  if (wait > 20) timer = window.setTimeout(wake, wait);
  else wake();
}

function wake() {
  clearTimeout(timer);
  if (running && !frame) frame = requestAnimationFrame(step);
}

function run(on: boolean) {
  running = on;
  stopButton.textContent = on ? 'stop' : 'start';
  stage.hidden = !on;
  wake();
}

function press(button: Element, name: string) {
  panel.querySelectorAll(`[data-${name}]`).forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
}

panel.addEventListener('click', (event) => {
  const b = (event.target as Element).closest('button');
  if (!b || !engine) return;
  const { mode, coat, do: action } = b.dataset;
  if (action !== 'stop' && !running) run(true);
  if (mode) {
    cats.forEach((c) => (c.mode = Number(mode)));
    press(b, 'mode');
    dress();
  } else if (coat) {
    cats[0].coat = Number(coat);
    press(b, 'coat');
    dress();
  } else if (action === 'add' && cats.length < MAX_CATS) {
    cats.push({ coat: (cats[cats.length - 1].coat + 1) % COATS, mode: 1 });
    dress();
    (b as HTMLButtonElement).disabled = cats.length === MAX_CATS;
  } else if (action === 'meow') {
    cats.forEach((_, i) => engine!.act(i + 1, 0, now()));
  } else if (action === 'yarn') {
    engine.act(1, 2, now());
  } else if (action === 'stop') {
    run(!running);
  }
  wake();
});

function point(event: PointerEvent) {
  engine?.pointer(event.clientX * ratio, event.clientY * ratio, now());
  wake();
}

function listen(e: Engine) {
  addEventListener('pointermove', point, { passive: true });
  addEventListener('pointerdown', (event) => {
    if (!running || event.button !== 0) return;
    point(event);
    if (e.press(now()) && event.pointerType === 'mouse') document.body.style.userSelect = 'none';
  });
  const release = () => {
    e.release(now());
    document.body.style.userSelect = '';
    wake();
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  addEventListener('resize', () => {
    measure();
    shown.forEach((s) => (s.look = ''));
    e.resize(innerWidth * ratio, innerHeight * ratio, ratio, now());
    dress();
    wake();
  });
  document.addEventListener('visibilitychange', wake);
}

try {
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error(`cat_web.wasm: ${response.status}`);
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
  engine = instance.exports as unknown as Engine;
  measure();
  engine.start(innerWidth * ratio, innerHeight * ratio, ratio, Date.now() % 1e9);
  dress();
  listen(engine);
  run(!still);
} catch (error) {
  console.error(error);
  panel.hidden = true;
  document.getElementById('state')!.textContent = 'This browser could not start the cat engine. The desktop app does not depend on it.';
}
