const controllers = [
  {
    id: "ctrl-led-1",
    name: "LED 1",
    endpoint: "http://helios2.in.dimsumlabs.com/rgb",
  },
  {
    id: "ctrl-led-2",
    name: "LED 2",
    endpoint: "http://helios3.in.dimsumlabs.com/rgb",
  },
  {
    id: "ctrl-led-3",
    name: "LED 3",
    endpoint: "http://helios.in.dimsumlabs.com/rgb",
  },
  {
    id: "ctrl-led-4",
    name: "LED 4",
    endpoint: "http://helios4.in.dimsumlabs.com/rgb",
  },
  {
    id: "ctrl-led-5",
    name: "LED 5",
    endpoint: "http://helios5.in.dimsumlabs.com/rgb",
  },
];

const POLL_INTERVAL_MS = 7000;
let currentState = { r: 512, g: 512, b: 512, w: 512 };

const wCanvas = document.getElementById("wSliderCanvas");
const wCtx = wCanvas.getContext("2d");
const rgbCanvas = document.getElementById("rgbGradientCanvas");
const rgbCtx = rgbCanvas.getContext("2d");

let isDraggingW = false;
let isDraggingRgb = false;

function init() {
  drawWSlider();
  drawRgbGradient();
  setupEventListeners();
  refreshAllStates();
  setInterval(refreshAllStates, POLL_INTERVAL_MS);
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
  const normalizedW = 1 - currentState.w / 1023;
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
  wCtx.fillText(`W: ${currentState.w}`, width / 2, height - 5);
}

function drawRgbGradient() {
  const width = rgbCanvas.width;
  const height = rgbCanvas.height;
  const padding = 20;

  rgbCtx.clearRect(0, 0, width, height);

  // Draw RGB gradient rectangle
  // Horizontal axis: Red (left=0, right=255)
  // Vertical axis: Green (top=0, bottom=255)
  // Blue is fixed at current value for now (could add a third dimension later)
  const imageData = rgbCtx.createImageData(width - 2 * padding, height - 2 * padding);
  const data = imageData.data;
  const b = Math.round((1 - currentState.b / 1023) * 255);

  for (let y = 0; y < imageData.height; y++) {
    for (let x = 0; x < imageData.width; x++) {
      const r = Math.round((x / imageData.width) * 255);
      const g = Math.round((y / imageData.height) * 255);
      const idx = (y * imageData.width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  rgbCtx.putImageData(imageData, padding, padding);

  // Draw border
  rgbCtx.strokeStyle = "#444";
  rgbCtx.lineWidth = 2;
  rgbCtx.strokeRect(padding, padding, width - 2 * padding, height - 2 * padding);

  // Draw indicator for current R,G position
  const normalizedR = (1 - currentState.r / 1023);
  const normalizedG = (1 - currentState.g / 1023);
  const indicatorX = padding + normalizedR * (width - 2 * padding);
  const indicatorY = padding + normalizedG * (height - 2 * padding);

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
  rgbCtx.fillText(`R: ${currentState.r}`, padding, height - 30);
  rgbCtx.fillText(`G: ${currentState.g}`, padding, height - 15);
  rgbCtx.fillText(`B: ${currentState.b}`, padding, height - 0);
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

  // Convert to controller value (0 = max, 1023 = min, so invert)
  currentState.w = Math.round((1 - clampedX) * 1023);

  drawWSlider();
  drawRgbGradient(); // Redraw RGB to update B indicator if needed
  sendUpdateToAllControllers();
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

  // Convert to controller values (0 = max, 1023 = min, so invert)
  currentState.r = Math.round((1 - clampedX) * 1023);
  currentState.g = Math.round((1 - clampedY) * 1023);

  drawRgbGradient();
  sendUpdateToAllControllers();
}

async function refreshAllStates() {
  // For now, just update from the first controller as a reference
  // In a real scenario, you might want to show all controllers separately
  try {
    const response = await fetch(controllers[0].endpoint);
    if (response.ok) {
      const text = await response.text();
      const lines = text.trim().split("\n");
      if (lines.length >= 4) {
        currentState.r = parseInt(lines[0], 10) || 512;
        currentState.g = parseInt(lines[1], 10) || 512;
        currentState.b = parseInt(lines[2], 10) || 512;
        currentState.w = parseInt(lines[3], 10) || 512;
        drawWSlider();
        drawRgbGradient();
      }
    }
  } catch (error) {
    console.error("Failed to fetch state:", error);
  }
}

async function sendUpdateToAllControllers() {
  const params = new URLSearchParams({
    r: String(currentState.r),
    g: String(currentState.g),
    b: String(currentState.b),
    w: String(currentState.w),
  });

  // Send update to all controllers
  const promises = controllers.map(async (controller) => {
    try {
      const response = await fetch(`${controller.endpoint}.lua?${params}`, {
        method: "POST",
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      console.error(`Failed to update ${controller.name}:`, error);
      return null;
    }
  });

  await Promise.all(promises);
}

window.addEventListener("DOMContentLoaded", init);
