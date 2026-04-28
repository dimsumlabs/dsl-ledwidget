function controllerInitState() {
  return {
    currentState: { r: 512, g: 512, b: 512, w: 512 },
    last_update_time: 0, // ms
    locked: false,
    lock_button: null, // canvas coords
  };
}

const controllers = [
  {
    id: "ctrl-led-1",
    name: "LED 1",
    //endpoint: "http://helios2.in.dimsumlabs.com/rgb",
    endpoint: "/helios2/rgb",
    coords: {y: 0.1, x: 0.1, h: 0.02, w: 0.7},
    ...controllerInitState(),
  },
  {
    id: "ctrl-led-2",
    name: "LED 2",
    //endpoint: "http://helios3.in.dimsumlabs.com/rgb",
    endpoint: "/helios3/rgb",
    coords: {y: 0.3, x: 0.1, h: 0.02, w: 0.7},
    ...controllerInitState(),
  },
  {
    id: "ctrl-led-3",
    name: "LED 3",
    //endpoint: "http://helios.in.dimsumlabs.com/rgb",
    endpoint: "/helios0/rgb",
    coords: {y: 0.5, x: 0.1, h: 0.02, w: 0.7},
    ...controllerInitState(),
  },
  {
    id: "ctrl-led-4",
    name: "LED 4",
    //endpoint: "http://helios4.in.dimsumlabs.com/rgb",
    endpoint: "/helios4/rgb",
    coords: {y: 0.7, x: 0.1, h: 0.02, w: 0.7},
    ...controllerInitState(),
  },
  {
    id: "ctrl-led-5",
    name: "LED 5",
    //endpoint: "http://helios5.in.dimsumlabs.com/rgb",
    endpoint: "/helios5/rgb",
    coords: {y: 0.9, x: 0.1, h: 0.02, w: 0.7},
    ...controllerInitState(),
  },
];

const FLOORPLAN_LOCK_SIZE = 0.07;

const POLL_INTERVAL_MS = 7000;
const RATE_LIMIT_MS = 250;
const POLL_RTT = 3000; // controller boards are slow
let selectorState = { r: 512, g: 512, b: 512, w: 512 };
let ignorePollBefore = 0; // timestamp ms, detect races

const wCanvas = document.getElementById("wSliderCanvas");
const wCtx = wCanvas.getContext("2d");
const rgbCanvas = document.getElementById("rgbGradientCanvas");
const rgbCtx = rgbCanvas.getContext("2d");
const floorplanCanvas = document.getElementById("floorplanCanvas");
const floorplanCtx = floorplanCanvas.getContext("2d");

let isDraggingW = false;
let isDraggingRgb = false;
let hasClickedW = false;

function init() {
  drawWSlider();
  drawRgbGradient();
  drawFloorplan();
  setupEventListeners();
  refreshAllStates();
  setInterval(refreshAllStates, POLL_INTERVAL_MS);
}

function hex2(c) {
  const s = '00' + Math.floor(255 * Math.max(0, Math.min(1, c))).toString(16);
  return s.substring(s.length-2);
}

function drawWSlider() {
  const width = wCanvas.width;
  const height = wCanvas.height;
  const padding = 20;

  wCtx.clearRect(0, 0, width, height);

  // Draw grayscale gradient
  const gradient = wCtx.createLinearGradient(padding, 0, width - padding, 0);
  gradient.addColorStop(0, "#000000");
  gradient.addColorStop(1, "#ffffff");

  wCtx.fillStyle = gradient;
  wCtx.fillRect(padding, padding, width - 2 * padding, height - 2 * padding);

  // Draw border
  wCtx.strokeStyle = "#444";
  wCtx.lineWidth = 2;
  wCtx.strokeRect(padding, padding, width - 2 * padding, height - 2 * padding);

  // Draw indicator for current W value
  // Note: 0 = max brightness, 1023 = min brightness (inverted)
  const normalizedW = 1 - selectorState.w / 1023;
  const indicatorX = padding + normalizedW * (width - 2 * padding);
  wCtx.strokeStyle = "#ff6b6b";
  wCtx.lineWidth = 3;
  wCtx.beginPath();
  wCtx.moveTo(indicatorX, 0);
  wCtx.lineTo(indicatorX, height);
  wCtx.stroke();

  // Draw value label
  wCtx.fillStyle = "#e0e0e0";
  wCtx.font = "14px 'Segoe UI', sans-serif";
  wCtx.textAlign = "center";
  wCtx.fillText(`W: ${selectorState.w}`, width / 2, height - 5);

  const rule1 = document.getElementById("rule1");
  const cc = hex2(1 - selectorState.w / 1023);
  if (rule1 && hasClickedW) { const rgb = `#${cc}${cc}${cc}`; rule1.style.color = rgb; }
}

// Convert RGB <-> HSL
// All components in range 0-1
function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = Math.abs(d) < 1e-6 ? 0 : d / (1 - Math.abs(2 * l - 1));
  const h = Math.abs(d) < 1e-6 ? 0 : max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h / 6, s, l };
}

function hslToRgb(h, s, l) {
  const d = s * (1 - Math.abs(2 * l - 1));
  const max = l + d/2;
  const min = l - d/2;
  if (h < 1 / 6) {
    return { r: max, g: min + d * ((h * 6) % 1), b: min };
  }
  if (h < 1 / 3) {
    return { r: min + d * (1 - (h * 6) % 1), g: max, b: min };
  }
  if (h < 1 / 2) {
    return { r: min, g: max, b: min + d * ((h * 6) % 1) };
  }
  if (h < 2 / 3) {
    return { r: min, g: min + d * (1 - (h * 6) % 1), b: max };
  }
  if (h < 5 / 6) {
    return { r: min + d * ((h * 6) % 1), g: min, b: max };
  }
  if (h < 1) {
    return { r: max, g: min, b: min + d * (1 - (h * 6) % 1) };
  }
}

function drawRgbGradient() {
  const width = rgbCanvas.width;
  const height = rgbCanvas.height;
  const padding = 20;

  rgbCtx.clearRect(0, 0, width, height);

  // Draw HSL gradient rectangle
  // Horizontal axis: Hue (left=0, right=1)
  // Vertical axis: Lightness (top=1, bottom=0)
  // Saturation is fixed at current value for now (could add a third dimension later)
  const imageData = rgbCtx.createImageData(width - 2 * padding, height - 2 * padding);
  const data = imageData.data;
  const currentHsl = rgbToHsl(1 - selectorState.r/1023, 1 - selectorState.g/1023, 1 - selectorState.b/1023);

  for (let y = 0; y < imageData.height; y++) {
    for (let x = 0; x < imageData.width; x++) {
      const h = x / imageData.width;
      const s = 1;
      const l = 1 - y / imageData.height;
      const idx = (y * imageData.width + x) * 4;
      const { r, g, b } = hslToRgb(h, s, l);
      data[idx] = Math.floor(r * 255);
      data[idx + 1] = Math.floor(g * 255);
      data[idx + 2] = Math.floor(b * 255);
      data[idx + 3] = 255;
    }
  }

  rgbCtx.putImageData(imageData, padding, padding);

  // Draw border
  rgbCtx.strokeStyle = "#444";
  rgbCtx.lineWidth = 2;
  rgbCtx.strokeRect(padding, padding, width - 2 * padding, height - 2 * padding);

  // Draw indicator for current H,S position
  const indicatorX = padding + currentHsl.h * (width - 2 * padding);
  const indicatorY = padding + (1 - currentHsl.l) * (height - 2 * padding);

  rgbCtx.strokeStyle = "#ffffff";
  rgbCtx.lineWidth = 2;
  rgbCtx.beginPath();
  rgbCtx.arc(indicatorX, indicatorY, 8, 0, Math.PI * 2);
  rgbCtx.stroke();

  rgbCtx.fillStyle = "#000000";
  rgbCtx.beginPath();
  rgbCtx.arc(indicatorX, indicatorY, 4, 0, Math.PI * 2);
  rgbCtx.fill();

  // Draw value labels
  rgbCtx.fillStyle = "#e0e0e0";
  rgbCtx.font = "12px 'Segoe UI', sans-serif";
  rgbCtx.textAlign = "left";
  rgbCtx.fillText(`R: ${selectorState.r}`, padding, height - 30);
  rgbCtx.fillText(`G: ${selectorState.g}`, padding, height - 15);
  rgbCtx.fillText(`B: ${selectorState.b}`, padding, height - 0);
}

function drawFloorplan() {
  floorplanCtx.clearRect(0, 0, floorplanCanvas.width, floorplanCanvas.height);

  const canvasMinDim = Math.min(floorplanCanvas.width, floorplanCanvas.height);
  const lockPix = Math.round(FLOORPLAN_LOCK_SIZE * canvasMinDim);
  // lock will be drawn to the left of the coords box
  const drawLock = (controller) => {
    const { coords, locked } = controller;
    const rx = Math.round(coords.x * floorplanCanvas.width - 0.75 * lockPix);
    const ry = Math.round((coords.y + coords.h/2) * floorplanCanvas.height);
    const startAngle = Math.PI;
    const endAngle = Math.PI*2 - (locked ? 0 : 0.5);
    floorplanCtx.strokeStyle = '#000000';
    floorplanCtx.lineWidth = Math.ceil(lockPix * 0.08);
    floorplanCtx.beginPath();
    floorplanCtx.arc(rx, ry, lockPix*0.4, startAngle, endAngle);
    floorplanCtx.stroke();
    floorplanCtx.fillStyle = (locked ? '#666666' : '#006600');
    floorplanCtx.fillRect(rx-lockPix/2, ry, lockPix, lockPix/2);
    controller.lock_button = {x: rx, y: ry, r: lockPix / 2};
  };

  for (const controller of controllers) {
    const rhex = hex2(1 - controller.currentState.r/1023);
    const ghex = hex2(1 - controller.currentState.g/1023);
    const bhex = hex2(1 - controller.currentState.b/1023);
    const whex = hex2(1 - controller.currentState.w/1023);

    const x = controller.coords.x * floorplanCanvas.width;
    const y = controller.coords.y * floorplanCanvas.height;
    const w = controller.coords.w * floorplanCanvas.width;
    const h = controller.coords.h * floorplanCanvas.height;

    floorplanCtx.strokeStyle = '#cccccc';
    floorplanCtx.lineWidth = 2;
    floorplanCtx.strokeRect(x, y, w, h);
    floorplanCtx.fillStyle = `#${whex}${whex}${whex}`;
    floorplanCtx.fillRect(x, y, w/2, h);
    floorplanCtx.fillStyle = `#${rhex}${ghex}${bhex}`;
    floorplanCtx.fillRect(x+w/2, y, w/2, h);

    drawLock(controller);
  }
}

function setupEventListeners() {
  wCanvas.addEventListener("mousedown", (e) => {
    isDraggingW = true;
    handleWSliderClick(e);
  });

  wCanvas.addEventListener("mousemove", (e) => {
    if (isDraggingW) {
      handleWSliderClick(e);
    }
  });

  wCanvas.addEventListener("mouseup", () => {
    isDraggingW = false;
  });

  wCanvas.addEventListener("mouseleave", () => {
    isDraggingW = false;
  });

  rgbCanvas.addEventListener("mousedown", (e) => {
    isDraggingRgb = true;
    handleRgbGradientClick(e);
  });

  rgbCanvas.addEventListener("mousemove", (e) => {
    if (isDraggingRgb) {
      handleRgbGradientClick(e);
    }
  });

  rgbCanvas.addEventListener("mouseup", () => {
    isDraggingRgb = false;
  });

  rgbCanvas.addEventListener("mouseleave", () => {
    isDraggingRgb = false;
  });

  floorplanCanvas.addEventListener("click", (e) => {
    handleFloorplanClick(e);
  });

}

function handleWSliderClick(e) {
  const rect = wCanvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const scale = wCanvas.width / rect.width;
  const scaledX = x * scale;

  const padding = 20;
  const sliderWidth = wCanvas.width - 2 * padding;
  const relativeX = (scaledX - padding) / sliderWidth;
  const clampedX = Math.max(0, Math.min(1, relativeX));

  // Convert to controller value (inverted scale, 0 = max, 1023 = min)
  selectorState.w = Math.round((1 - clampedX) * 1023);

  hasClickedW = true;

  sendUpdateToAllControllers();
  drawWSlider();
  drawFloorplan();
}

function handleRgbGradientClick(e) {
  const rect = rgbCanvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const scaleX = rgbCanvas.width / rect.width;
  const scaleY = rgbCanvas.height / rect.height;
  const scaledX = x * scaleX;
  const scaledY = y * scaleY;

  const padding = 20;
  const gradientWidth = rgbCanvas.width - 2 * padding;
  const gradientHeight = rgbCanvas.height - 2 * padding;
  const relativeX = (scaledX - padding) / gradientWidth;
  const relativeY = (scaledY - padding) / gradientHeight;
  const clampedX = Math.max(0, Math.min(1, relativeX));
  const clampedY = Math.max(0, Math.min(1, relativeY));

  // Convert to controller values (inverted scale, 0 = max, 1023 = min)
  const rgb = hslToRgb(clampedX, 1.0, 1 - clampedY);
  selectorState = {
    ...selectorState,
    r: Math.round(1023 * (1 - rgb.r)),
    g: Math.round(1023 * (1 - rgb.g)),
    b: Math.round(1023 * (1 - rgb.b)),
  }

  sendUpdateToAllControllers();
  drawRgbGradient();
  drawFloorplan();
}

function handleFloorplanClick(e) {
  const rect = floorplanCanvas.getBoundingClientRect();
  const cx = e.clientX - rect.left;
  const cy = e.clientY - rect.top;

  for (const controller of controllers) {
    if (controller.lock_button) {
      const {x, y, r} = controller.lock_button;
      if ((cx-x)*(cx-x) + (cy-y)*(cy-y) <= r*r) {
        controller.locked = !controller.locked;
        break;
      }
    }
  }

  updateSelector();
  drawWSlider();
  drawRgbGradient();
  drawFloorplan();
}

// update color selector to match first active controller
function updateSelector() {
  let foundUnlocked = false;
  for (let i = 0; i < controllers.length; i++) {
    // propagate first unlocked light to master
    const controller = controllers[i];
    if (!controller.locked && !foundUnlocked) {
      selectorState = {...controller.currentState};
      foundUnlocked = true;
    }
  }
}

async function refreshAllStates() {
  const parseIntOr = (s, v0) => {
    const v = parseInt(s, 10);
    return Number.isFinite(v) ? v : v0;
  };

  for (let i = 0; i < controllers.length; i++) {
    try {
      const controller = controllers[i];
      const requestStart = Date.now();
      const response = await fetch(controller.endpoint);
      if (response.ok) {
        const text = await response.text();
        if (requestStart < ignorePollBefore) {
          return;
        }
        const lines = text.trim().split("\n");
        if (lines.length >= 4) {
          controller.currentState.r = parseIntOr(lines[0], 512);
          controller.currentState.g = parseIntOr(lines[1], 512);
          controller.currentState.b = parseIntOr(lines[2], 512);
          controller.currentState.w = parseIntOr(lines[3], 512);
        }
      }
    } catch (error) {
      console.error("Failed to fetch state:", error);
    }
  }
  updateSelector();
  drawWSlider();
  drawRgbGradient();
  drawFloorplan();
}

async function sendUpdateToAllControllers() {
  const makeParams = (controller) => {
    const { currentState } = controller;
    return new URLSearchParams({
      r: String(currentState.r),
      g: String(currentState.g),
      b: String(currentState.b),
      w: String(currentState.w),
    });
  };

  const timeNow = new Date().getTime();

  // Send update to all unlocked controllers
  const promises = controllers.map(async (controller) => {
    // update controller state (maybe move this logic out)
    if (controller.locked) {
      return;
    }
    if (timeNow < controller.last_update_time + RATE_LIMIT_MS) {
      //console.log(`Controller rate limited: ${controller.id}, timeLeft=${controller.last_update_time + RATE_LIMIT_MS - timeNow}`)
      return;
    }
    controller.currentState = {...selectorState};
    controller.last_update_time = timeNow;

    // send the update
    try {
      ignorePollBefore = Date.now() + POLL_RTT;
      const params = makeParams(controller);
      const response = await fetch(`${controller.endpoint}.lua?${params}`, {
        method: "POST",
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.text();
    } catch (error) {
      console.error(`Failed to update ${controller.name}:`, error);
      return null;
    }
  });

  await Promise.all(promises);
}

window.addEventListener("DOMContentLoaded", init);
