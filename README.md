# DSL Lightboard

Simple single-page dashboard for monitoring and controlling multiple LED controllers from one screen. No build tooling is required; open `index.html` in any modern browser.

## Configure controller endpoints

Update `controllers` inside `app.js` with the correct endpoint URL, friendly name, and canvas position for each LED controller. Each endpoint must support HTTP `GET` (returns `{ "color": "#ff0000", "brightness": 80 }`) and HTTP `POST` with the same payload to set new values.

## Mock controller server

Use the built-in Python mock server to simulate any number of controllers that expose the legacy `rgb` and `rgb.lua` endpoints. Each controller is served under its own path segment (e.g. `/controller-1/rgb`).

```bash
python3 mock_controllers.py --port 8081
# or specify explicit IDs
python3 mock_controllers.py --controllers lobby hall lab west
```

Endpoints provided for a controller named `controller-1`:

- `GET  /controller-1/rgb` → plain text body with `r`, `g`, `b`, `w` on separate lines
- `POST /controller-1/rgb.lua?r=0&g=0&b=0&w=0` → JSON response `{"error":0,"message":"OK"}`

Values follow the device quirk where `0` is max brightness and `1023` is off. The mock maintains state per controller so that `GET /rgb` matches the most recent `POST`.

## Development workflow

1. Install a lightweight static server (optional) such as `npx serve` or `python3 -m http.server`.
2. (Optional) Start the mock server: `python3 mock_controllers.py`.
3. From the project root, serve the static files: `python3 -m http.server 8080`.
4. Open `http://localhost:8080/index.html` in the browser.

The page will poll every few seconds and render controller status on the canvas, while the form cards let you send updates manually.

