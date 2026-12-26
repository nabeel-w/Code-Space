import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";

const GREEN = "#00ff66";

type Pose = {
  code: [x: number, y: number, z: number, scale: number, turn: number];
  output: [x: number, y: number, z: number, scale: number, turn: number];
  scan: number;
  computer: number;
  dome: number;
  dissolve: number;
  screen: "off" | "boot" | "run" | "smile";
  cubes: number;
};

const AWAY: Pose["code"] = [0, 0.75, 0.6, 0, 0];

/** What the scene looks like in each step of a run. The order matches STEPS in lifecycle.tsx. */
const POSES: Pose[] = [
  {
    ...{ code: [0, 0.95, 0.6, 1.25, 0], output: AWAY, scan: 0 },
    ...{ computer: 0, dome: 0, dissolve: 0, screen: "off", cubes: 0 },
  },
  {
    ...{ code: [0, 0.95, 0.6, 1.25, 0], output: AWAY, scan: 1 },
    ...{ computer: 0, dome: 0, dissolve: 0, screen: "off", cubes: 0 },
  },
  {
    ...{ code: [-2.05, 1.05, 0.5, 0.8, 0.45], output: AWAY, scan: 0 },
    ...{ computer: 1, dome: 1, dissolve: 0, screen: "boot", cubes: 0 },
  },
  {
    ...{ code: AWAY, output: AWAY, scan: 0 },
    ...{ computer: 1, dome: 1, dissolve: 0, screen: "run", cubes: 1 },
  },
  {
    ...{ code: AWAY, output: [2.05, 1.05, 0.5, 0.8, -0.45], scan: 0 },
    ...{ computer: 1, dome: 1, dissolve: 0, screen: "smile", cubes: 0 },
  },
  {
    ...{ code: AWAY, output: [2.05, 1.05, 0.5, 0.8, -0.45], scan: 0 },
    ...{ computer: 1, dome: 0.55, dissolve: 1, screen: "off", cubes: 0 },
  },
];

function drawing(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return { context: canvas.getContext("2d")!, texture };
}

/** A floating sheet with a title and a few lines of text. */
function sheet(font: string, title: string, lines: [text: string, color: string][]) {
  const { context, texture } = drawing(640, 440);
  context.fillStyle = "#0a100b";
  context.fillRect(0, 0, 640, 440);
  context.strokeStyle = "#1f7a42";
  context.lineWidth = 6;
  context.strokeRect(3, 3, 634, 434);
  context.fillStyle = "#12301d";
  context.fillRect(6, 6, 628, 68);
  context.font = `30px ${font}`;
  context.fillStyle = "#9fd8b0";
  context.fillText(title, 30, 52);
  context.font = `36px ${font}`;
  lines.forEach(([text, color], index) => {
    context.fillStyle = color;
    context.fillText(text, 30, 140 + index * 58);
  });
  const material = new MeshBasicMaterial({ map: texture, side: DoubleSide, transparent: true });
  return new Mesh(new PlaneGeometry(1.6, 1.1), material);
}

const SMILE = [
  "#..........",
  ".##........",
  "...##..####",
  ".##........",
  "#..........",
  "...........",
  "..#.....#..",
  "...#####...",
];

function drawScreen(context: CanvasRenderingContext2D, mode: Pose["screen"], time: number) {
  context.fillStyle = mode === "off" ? "#020402" : "#03150a";
  context.fillRect(0, 0, 256, 192);
  context.fillStyle = GREEN;
  if (mode === "smile") {
    SMILE.forEach((row, y) => {
      [...row].forEach((pixel, x) => {
        if (pixel === "#") context.fillRect(52 + x * 14, 40 + y * 14, 13, 13);
      });
    });
  } else if (mode !== "off") {
    // Lines of "text" that grow, and scroll while the program runs.
    const count = mode === "boot" ? 4 : 9;
    const offset = mode === "run" ? Math.floor(time * 7) : 0;
    for (let line = 0; line < count; line++) {
      const width = 40 + ((((line + offset) * 73) % 11) / 11) * 150;
      const grown = mode === "boot" ? Math.min(1, Math.max(0, (time % 4) * 2 - line * 0.6)) : 1;
      context.fillRect(20, 20 + line * 18, width * grown, 8);
    }
  }
}

function buildComputer(screen: CanvasTexture) {
  const group = new Group();
  const plastic = new MeshStandardMaterial({ color: "#33472f", roughness: 0.55, metalness: 0.1 });
  const dark = new MeshStandardMaterial({ color: "#0b140d", roughness: 0.7 });
  const add = (mesh: Mesh, x: number, y: number, z: number) => {
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  const bodies = [
    add(new Mesh(new RoundedBoxGeometry(1.12, 0.92, 0.62, 4, 0.08), plastic), 0, 0.78, 0),
    add(new Mesh(new RoundedBoxGeometry(0.86, 0.7, 0.36, 4, 0.08), plastic), 0, 0.78, -0.36),
    add(new Mesh(new RoundedBoxGeometry(1.24, 0.24, 0.8, 4, 0.05), plastic), 0, 0.2, -0.02),
  ];
  const keyboard = new Mesh(new RoundedBoxGeometry(1.24, 0.09, 0.4, 3, 0.03), plastic);
  keyboard.rotation.x = 0.14;
  bodies.push(add(keyboard, 0, 0.12, 0.56));
  add(new Mesh(new RoundedBoxGeometry(0.92, 0.7, 0.06, 3, 0.05), dark), 0, 0.8, 0.3);
  add(new Mesh(new PlaneGeometry(0.8, 0.6), new MeshBasicMaterial({ map: screen })), 0, 0.8, 0.336);
  add(
    new Mesh(new SphereGeometry(0.022), new MeshBasicMaterial({ color: GREEN })),
    0.46,
    0.39,
    0.32,
  );

  const keys = new InstancedMesh(new RoundedBoxGeometry(0.08, 0.04, 0.07, 2, 0.012), dark, 48);
  const key = new Object3D();
  for (let index = 0; index < 48; index++) {
    key.position.set(((index % 12) - 5.5) * 0.095, 0.055, (Math.floor(index / 12) - 1.5) * 0.085);
    key.updateMatrix();
    keys.setMatrixAt(index, key.matrix);
  }
  keyboard.add(keys);
  return { group, bodies };
}

/** The computer as loose pixels, which drift away as `uAmount` goes to 1. */
function buildDust(bodies: Mesh[]) {
  const count = 2600;
  const positions = new Float32Array(count * 3);
  const directions = new Float32Array(count * 3);
  const samplers = bodies.map((mesh) => new MeshSurfaceSampler(mesh).build());
  const point = new Vector3();
  for (let index = 0; index < count; index++) {
    const which = index % 5 < 2 ? 0 : index % bodies.length;
    samplers[which].sample(point);
    bodies[which].updateMatrix();
    point.applyMatrix4(bodies[which].matrix).toArray(positions, index * 3);
    directions.set(
      [Math.random() - 0.5, 0.35 + Math.random() * 1.1, Math.random() - 0.5],
      index * 3,
    );
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("direction", new BufferAttribute(directions, 3));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uAmount: { value: 0 }, uSize: { value: 1 }, uColor: { value: new Color(GREEN) } },
    vertexShader: `
      attribute vec3 direction;
      uniform float uAmount, uSize;
      varying float vLife;
      void main() {
        float late = fract(direction.x * 91.7 + direction.z * 37.1) * 0.45;
        float moved = smoothstep(late, 1.0, uAmount);
        vLife = 1.0 - moved;
        vec4 view = modelViewMatrix * vec4(position + direction * moved * 0.55, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = uSize * (0.55 + 0.45 * vLife) / -view.z;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vLife;
      void main() { gl_FragColor = vec4(uColor, vLife * 0.85); }`,
  });
  return { points: new Points(geometry, material), uniforms: material.uniforms };
}

/** Glass that is clear in the middle and bright at the edges. */
function buildDome() {
  const outline = [new Vector2(1.12, 0), new Vector2(1.12, 0.95)];
  for (let step = 1; step <= 16; step++) {
    const angle = (step / 16) * (Math.PI / 2);
    outline.push(
      new Vector2(Math.max(0.001, Math.cos(angle) * 1.12), 0.95 + Math.sin(angle) * 0.95),
    );
  }
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { uOpacity: { value: 0 }, uColor: { value: new Color(GREEN) } },
    vertexShader: `
      varying vec3 vNormal, vView;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-view.xyz);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec3 vNormal, vView;
      void main() {
        float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 3.0);
        gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.25), (0.02 + edge * 0.6) * uOpacity);
      }`,
  });
  const group = new Group();
  const knob = new Mesh(new SphereGeometry(0.13, 24, 16), material);
  knob.position.y = 2.0;
  group.add(new Mesh(new LatheGeometry(outline, 64), material), knob);
  return { group, uniforms: material.uniforms };
}

/** Draws the life of one run. Throws when WebGL is not available. */
export function createScene(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 50);
  const font = getComputedStyle(canvas).fontFamily;

  scene.add(new HemisphereLight("#bfffd6", "#04140a", 1.1));
  const sun = new DirectionalLight("#ffffff", 2.2);
  sun.position.set(-3, 4, 4);
  const rim = new DirectionalLight(GREEN, 3);
  rim.position.set(3, 2, -3);
  const glow = new PointLight(GREEN, 0, 4);
  glow.position.set(0, 0.8, 0.9);
  scene.add(sun, rim, glow);

  const screen = drawing(256, 192);
  const { group: computer, bodies } = buildComputer(screen.texture);
  const dust = buildDust(bodies);
  const dome = buildDome();
  const metal = new MeshStandardMaterial({ color: "#2c352f", roughness: 0.38, metalness: 0.75 });
  const base = new Mesh(new CylinderGeometry(1.24, 1.3, 0.09, 72), metal);
  base.position.y = -0.05;
  scene.add(computer, dust.points, dome.group, base);

  const code = sheet(font, "main.py", [
    ["for i in range(3):", "#00ff66"],
    ['  print("run", i)', "#ffcc4d"],
  ]);
  const output = sheet(font, "output", [
    ["run 0", "#c9f5d3"],
    ["run 1", "#c9f5d3"],
    ["run 2", "#c9f5d3"],
    ["exit code 0", "#00ff66"],
  ]);
  const beam = new Mesh(
    new PlaneGeometry(2.3, 0.03),
    new MeshBasicMaterial({ color: "#ffffff", transparent: true, blending: AdditiveBlending }),
  );
  scene.add(code, output, beam);

  // The program at work: it can move, but only inside the glass.
  const cubes = Array.from({ length: 14 }, (_, index) => {
    const cube = new Mesh(
      new RoundedBoxGeometry(0.07, 0.07, 0.07, 1, 0.01),
      new MeshBasicMaterial({ color: index % 4 ? GREEN : "#ffcc4d" }),
    );
    scene.add(cube);
    return cube;
  });

  let pose = POSES[0];
  const now = { ...pose, code: [...pose.code], output: [...pose.output] };
  let time = 0;
  let last = 0;
  let frame = 0;
  let drawnAt = -1;

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Far enough back for the sheets on both sides to fit on a narrow screen.
    const half = Math.tan((camera.fov * Math.PI) / 360);
    camera.position.set(0, 1.55, Math.max(5.6, 3 / (half * camera.aspect)));
    camera.lookAt(0, 0.82, 0);
    camera.updateProjectionMatrix();
    dust.uniforms.uSize.value = height * renderer.getPixelRatio() * 0.055;
  }

  function place(mesh: Mesh, [x, y, z, scale, turn]: number[], phase: number) {
    mesh.visible = scale > 0.02;
    mesh.position.set(x, y + Math.sin(time * 1.4 + phase) * 0.03, z);
    mesh.rotation.y = turn;
    mesh.scale.setScalar(scale);
  }

  function render(timestamp: number) {
    frame = requestAnimationFrame(render);
    const delta = Math.min(0.05, (timestamp - last) / 1000);
    last = timestamp;
    time += delta;

    const follow = (from: number, to: number, speed = 5) =>
      from + (to - from) * (1 - Math.exp(-speed * delta));
    for (const key of ["scan", "computer", "dome", "cubes"] as const) {
      now[key] = follow(now[key], pose[key]);
    }
    // Pixels drift away slowly, and are back at once when the next run starts.
    now.dissolve = pose.dissolve ? follow(now.dissolve, 1, 1.3) : 0;
    now.code = now.code.map((value, index) => follow(value, pose.code[index]));
    now.output = now.output.map((value, index) => follow(value, pose.output[index]));

    if (time - drawnAt > 0.12) {
      drawnAt = time;
      drawScreen(screen.context, pose.screen, time);
      screen.texture.needsUpdate = true;
    }

    place(code, now.code, 0);
    place(output, now.output, 2);
    beam.position.set(0, 0.95 + Math.sin(time * 3) * 0.62, 0.68);
    beam.material.opacity = now.scan;
    beam.visible = now.scan > 0.02;

    computer.visible = !pose.dissolve && now.computer > 0.01;
    computer.scale.setScalar(Math.max(0.001, now.computer));
    dust.points.visible = pose.dissolve > 0;
    dust.uniforms.uAmount.value = now.dissolve;
    dome.uniforms.uOpacity.value = now.dome;
    dome.group.position.y = (1 - Math.min(1, now.dome * 1.9)) * 1.4;
    glow.intensity = pose.screen === "off" ? 0 : 2.5 * now.computer;

    cubes.forEach((cube, index) => {
      const angle = time * (1.1 + (index % 5) * 0.23) + index * 1.7;
      const height = 1.35 + Math.sin(time * 1.9 + index * 2.1) * 0.35;
      cube.position.set(Math.cos(angle) * 0.72, height, Math.sin(angle) * 0.72);
      cube.rotation.set(angle, angle * 1.3, 0);
      cube.scale.setScalar(Math.max(0.001, now.cubes));
      cube.visible = now.cubes > 0.02;
    });

    scene.rotation.y = Math.sin(time * 0.35) * 0.14;
    renderer.render(scene, camera);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  return {
    setStep(step: number) {
      if (pose.dissolve && !POSES[step].dissolve) now.computer = 0;
      pose = POSES[step];
    },
    /** Stops drawing while the scene cannot be seen. */
    setRunning(running: boolean) {
      cancelAnimationFrame(frame);
      last = performance.now();
      if (running) frame = requestAnimationFrame(render);
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scene.traverse((object) => {
        if (!(object instanceof Mesh || object instanceof Points)) return;
        object.geometry.dispose();
        if ("map" in object.material) object.material.map?.dispose();
        object.material.dispose();
      });
      renderer.dispose();
    },
  };
}
