const JSON_PATHS = {
  capturedLive: "data/live-profile.json",
  ecuProfiles: "data/profile-catalog.json"
};

const decodeLivePayload = window.ProletarTechLiveDecoder.decodeLivePayload;
const renderHud = window.ProletarTechHud.renderHud;
const FTDI_FILTER = { usbVendorId: 0x0403, usbProductId: 0x6001 };
const AUTO_FTDI_STORAGE_KEY = "proletartech.autoConnectFtdi";
const K25G611_CAPTURED_ECU_ID = "0101D30F01";

const state = {
  serial: null,
  serialOpen: false,
  reader: null,
  readLoopPromise: null,
  readLoopActive: false,
  rxBuffer: new Uint8Array(0),
  pendingResponse: null,
  klineReady: false,
  operationBusy: false,
  activeBaud: 10400,
  mapFile: null,
  localLog: null,
  liveProfile: null,
  liveActive: false,
  liveBusy: false,
  liveLastResults: null,
  liveHudAuxiliary: [],
  liveHistory: [],
  liveAuxiliaryPollAt: 0,
  hudDtc: { status: "UNKNOWN", dtcs: [], message: "" },
  capturedK25G611Match: false,
  ecuProfiles: [],
  matchedEcuProfile: null,
  autoFtdiEnabled: false
};

const familyProfiles = [
  { name: "Keihin H99B", evidence: "UNRESOLVED", catalog: "Kosong", note: "No dedicated frame invented." },
  { name: "Keihin KWP", evidence: "UNRESOLVED", catalog: "Kosong", note: "Session subfunctions unresolved." },
  { name: "Shindengen H99B", evidence: "UNRESOLVED", catalog: "Kosong", note: "No dedicated profile data." },
  { name: "Denso H99B", evidence: "UNRESOLVED", catalog: "Kosong", note: "No reconstructed frames." },
  { name: "Generic H99B baseline", evidence: "RECONSTRUCTED", catalog: "ID & DTC", note: "Live data unsupported." }
];

const DTC_CATALOG = {
  "1:1": ["P0107", "Tegangan sensor MAP rendah"],
  "1:2": ["P0108", "Tegangan sensor MAP tinggi"],
  "7:1": ["P0117", "Tegangan sensor ECT/EOT rendah"],
  "7:2": ["P0118", "Tegangan sensor ECT/EOT tinggi"],
  "7:0": ["P0115", "Sirkuit sensor ECT/EOT"],
  "8:1": ["P0122", "Tegangan sensor TP rendah"],
  "8:2": ["P0123", "Tegangan sensor TP tinggi"],
  "9:1": ["P0112", "Tegangan sensor IAT rendah"],
  "9:2": ["P0113", "Tegangan sensor IAT tinggi"],
  "11:1": ["P0500", "Sirkuit sensor kecepatan kendaraan"],
  "12:1": ["P0201", "Sirkuit injektor"],
  "21:1": ["P0135", "Sirkuit sensor O2"],
  "29:1": ["P0505", "Sirkuit katup IACV"],
  "33:1": ["P0605", "Memori internal ECM"],
  "54:1": ["P1601", "Sensor sudut/jatuh"]
};

const LIVE_ANALOG_PARAMETERS = [
  { sensor: "rpm", label: "Engine RPM" },
  { sensor: "tps", label: "Throttle Position" },
  { sensor: "tps_raw", label: "Throttle Position Raw Byte" },
  { sensor: "tps_adc", label: "Throttle Position ADC" },
  { sensor: "tps_voltage", label: "Throttle Position Volt" },
  { sensor: "tps_degrees", label: "Throttle Position Degree" },
  { sensor: "ect", label: "Engine Temp" },
  { sensor: "ect_voltage", label: "Engine Temp Volt" },
  { sensor: "iat", label: "Intake Air Temp" },
  { sensor: "iat_voltage", label: "Intake Air Temp Volt" },
  { sensor: "map", label: "MAP" },
  { sensor: "map_voltage", label: "MAP Volt" },
  { sensor: "battery_voltage", label: "Battery Voltage" },
  { sensor: "ignition_timing", label: "Ignition Advance" },
  { sensor: "injection_duration", label: "Injection Duration" },
  { sensor: "vehicle_speed", label: "Vehicle Speed" },
  { sensor: "mode", label: "Mode" },
  { sensor: "grip_1_voltage", label: "Handle Grip Position 1 Volt" },
  { sensor: "grip_2_voltage", label: "Handle Grip Position 2 Volt" },
  { sensor: "grip_1_angle", label: "Handle Grip Position 1 Angle" },
  { sensor: "grip_2_angle", label: "Handle Grip Position 2 Angle" },
  { sensor: "throttle_1_voltage", label: "Throttle Position 1 Volt" },
  { sensor: "throttle_2_voltage", label: "Throttle Position 2 Volt" },
  { sensor: "throttle_1_angle", label: "Throttle Position 1 Degree" },
  { sensor: "throttle_2_angle", label: "Throttle Position 2 Degree" }
];

const LIVE_STATUS_PARAMETERS = [
  { sensor: "oxygen_sensor", label: "Oxygen Sensor" },
  { sensor: "oxygen_raw", label: "Oxygen Sensor Raw" },
  { sensor: "oxygen_voltage", label: "Oxygen Sensor Volt" },
  { sensor: "short_term_fuel_trim", label: "Short Term Fuel Trim" },
  { sensor: "air_fuel_ratio", label: "Air Fuel Ratio" },
  { sensor: "cor", label: "COR" },
  { sensor: "engine_flag_a", label: "ECU Flag A" },
  { sensor: "engine_flag_b", label: "ECU Flag B" },
  { sensor: "fast_idle_step", label: "Fast Idle Step" },
  { sensor: "starter_switch", label: "Switch Starter" },
  { sensor: "side_stand_switch", label: "Side Stand Switch" },
  { sensor: "gear_status", label: "Gear Status" },
  { sensor: "fuel_pump", label: "Fuel Pump" },
  { sensor: "cooling_fan", label: "Cooling Fan" },
  { sensor: "gear_position", label: "Gear Position" }
];

const LIVE_SENSOR_ALIASES = {
  ap1_degrees: "grip_1_angle",
  ap1_voltage: "grip_1_voltage",
  ap2_degrees: "grip_2_angle",
  ap2_voltage: "grip_2_voltage",
  afr: "air_fuel_ratio",
  battery: "battery_voltage",
  flag_a: "engine_flag_a",
  flag_b: "engine_flag_b",
  gear_state: "gear_status",
  ignition_advance: "ignition_timing",
  injector: "injection_duration",
  o2: "oxygen_sensor",
  o2_raw: "oxygen_raw",
  speed: "vehicle_speed",
  stf: "short_term_fuel_trim",
  tp1_degrees: "throttle_1_angle",
  tp1_voltage: "throttle_1_voltage",
  tp2_degrees: "throttle_2_angle",
  tp2_voltage: "throttle_2_voltage",
  tps_percent: "tps"
};

function normalizeLiveSensor(sensor) {
  const key = String(sensor).toLowerCase();
  return LIVE_SENSOR_ALIASES[key] || key;
}

async function fetchJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Gagal memuat ${path}: ${response.status}`);
  return response.json();
}

function el(id) {
  return document.getElementById(id);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[character]);
}

function hexBytes(hex) {
  const tokens = hex.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length || tokens.some(token => !/^[0-9a-f]{2}$/i.test(token))) {
    throw new Error("Gunakan byte hex dua digit, dipisahkan spasi.");
  }
  return tokens.map(part => parseInt(part, 16));
}

function checksum(bytes) {
  return ((~bytes.reduce((sum, byte) => sum + byte, 0) + 1) & 0xff);
}

function buildFrame(header, service, params = []) {
  const body = [header, 4 + params.length, service, ...params];
  body.push(checksum(body));
  return body;
}

function frameHex(frame) {
  return Array.from(frame, byte => byte.toString(16).padStart(2, "0").toUpperCase()).join(" ");
}

function isWellFormed(frame) {
  if (frame.length < 4) return false;
  if (!frame.every(byte => Number.isInteger(byte) && byte >= 0 && byte <= 0xff)) return false;
  if (![0x72, 0x02, 0x0e, 0x7e, 0x7c, 0xfe, 0x7d, 0x7b].includes(frame[0])) return false;
  if (frame[1] !== frame.length) return false;
  return checksum(frame.slice(0, -1)) === frame.at(-1);
}

function initNavigation() {
  const titles = {
    dtc: "Baca DTC · ECU",
    hud: "HUD · Scoopy FI K25G",
    live: "Live Data · K25G",
    serial: "Scanner"
  };

  document.querySelectorAll(".nav-item").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".nav-item").forEach(item => item.classList.remove("active"));
      document.querySelectorAll(".view").forEach(view => view.classList.remove("active"));
      button.classList.add("active");
      el(button.dataset.view).classList.add("active");
      el("pageTitle").textContent = titles[button.dataset.view];
      if (button.dataset.view === "live") drawLiveChart();
    });
  });
}

function initOverview() {
  const metrics = [
    ["153", "Unit test terverifikasi"],
    ["24", "Dokumen developer"],
    ["3", "Record ECM sintetis"],
    ["0", "Kendaraan hardware teruji"]
  ];
  el("metrics").innerHTML = metrics.map(([value, label]) =>
    `<article class="metric"><p class="eyebrow">STATUS</p><strong>${value}</strong><span>${label}</span></article>`
  ).join("");

  el("supportBounds").innerHTML = [
    "Database hanya memuat contoh sintetis, bukan katalog kendaraan terverifikasi.",
    "Katalog Live Data kendaraan bawaan tidak tersedia.",
    "Profil Keihin, Shindengen, dan Denso masih unresolved.",
    "Tidak ada pengujian hardware ECU dalam repository ini.",
    "Remap, flash, dan offset ROM kendaraan nyata tidak tersedia."
  ].map(item => `<li>${item}</li>`).join("");

  el("familySummary").innerHTML = familyProfiles.map(profile =>
    `<div class="family-row"><strong>${profile.name}</strong><span>${profile.evidence} · ${profile.catalog}</span></div>`
  ).join("");

  el("coverage").innerHTML = [
    ["Communication", "Sesi, wake, echo, retry, timeout"],
    ["Identification", "Parser, canonicalizer, resolver exact"],
    ["Diagnostic", "Pembacaan DTC dan aturan clear"],
    ["Live parser", "Layout sintetik 0x7A"],
    ["ROM read-only", "Word, checksum, diff blok"],
    ["Data/MAP", "Parser JSON dan interpolasi generik"]
  ].map(([title, text]) =>
    `<div class="coverage-item"><strong>${title}</strong><span>${text}</span></div>`
  ).join("");
}

function initDatabase() {
  const render = () => {
    const query = el("ecuSearch").value.trim().toLowerCase();
    const rows = state.ecu.filter(model =>
      Object.values(model).some(value => String(value).toLowerCase().includes(query))
    );
    el("dbCount").textContent = `${rows.length} record`;
    el("ecuTable").innerHTML = rows.length ? rows.map(model => `
      <tr>
        <td><code>${escapeHtml(model.id)}</code></td>
        <td>${escapeHtml(model.partNumber)}</td>
        <td>${escapeHtml(model.ecmId)}</td>
        <td>${escapeHtml(model.bikeName)}</td>
        <td>${escapeHtml(model.manufacturer)}</td>
        <td><span class="badge ${model.isVerifiedDiagnostic ? "" : "warn"}">${model.isVerifiedDiagnostic ? "VERIFIED" : "UNVERIFIED"}</span></td>
      </tr>
    `).join("") : `<tr><td colspan="6" class="empty">Tidak ada kecocokan.</td></tr>`;
  };
  el("ecuSearch").addEventListener("input", render);
  render();
}

function initFixtures() {
  const list = el("fixtureList");
  const render = () => {
    const query = el("fixtureSearch").value.trim().toLowerCase();
    const items = FIXTURES.filter(([label, path]) => `${label} ${path}`.toLowerCase().includes(query));
    list.innerHTML = items.map(([label]) => `<button type="button">${escapeHtml(label)}</button>`).join("");
    list.querySelectorAll("button").forEach((button, index) => {
      button.addEventListener("click", async () => {
        el("fixtureTitle").textContent = items[index][0];
        el("fixtureBody").textContent = "Memuat...";
        try {
          const response = await fetch(items[index][1]);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data = await response.json();
          el("fixtureBody").textContent = JSON.stringify(data, null, 2);
        } catch (error) {
          el("fixtureBody").textContent = `Gagal memuat fixture: ${error.message}`;
        }
      });
    });
  };
  el("fixtureSearch").addEventListener("input", render);
  render();
}

function initProtocol() {
  el("profileGrid").innerHTML = familyProfiles.map(profile => `
    <article class="profile-card">
      <span class="badge ${profile.evidence === "UNRESOLVED" ? "warn" : ""}">${profile.evidence}</span>
      <h3>${profile.name}</h3>
      <p>${profile.note}</p>
      <dl><dt>Katalog frame</dt><dd>${profile.catalog}</dd></dl>
    </article>
  `).join("");

  if (!state.frames) return;
  el("frameList").innerHTML = state.frames.frames.map(frame => `
    <div class="frame-row">
      <strong>${escapeHtml(frame.nama)}</strong>
      <code>${escapeHtml(frame.hex)}</code>
      <span>${escapeHtml(frame.arti)}</span>
    </div>
  `).join("");
}

function parseIdentityFrame() {
  let frame;
  try {
    frame = hexBytes(el("identityFrame").value);
  } catch (error) {
    el("identityResult").textContent = error.message;
    return;
  }

  const valid = isWellFormed(frame);
  if (!valid) {
    el("identityResult").textContent = JSON.stringify({
      status: "INVALID_FRAME",
      reason: "Panjang declared length atau checksum tidak cocok",
      rawHex: frameHex(frame)
    }, null, 2);
    return;
  }

  const payload = frame.slice(3, -1);
  const printable = payload.every(byte => byte >= 0x20 && byte <= 0x7e);
  const payloadAscii = String.fromCharCode(...payload);
  const negativeResponse = frame[2] === 0x7f;
  el("identityResult").textContent = JSON.stringify({
    status: negativeResponse ? "NEGATIVE_RESPONSE" : "FRAME_VALID",
    header: `0x${frame[0].toString(16).toUpperCase()}`,
    declaredLength: frame[1],
    service: `0x${frame[2].toString(16).toUpperCase()}`,
    payloadHex: payload.map(byte => byte.toString(16).padStart(2, "0").toUpperCase()).join(" "),
    payloadAscii: printable ? payloadAscii : null,
    modelPublished: false,
    reason: negativeResponse
      ? "ECU menolak request; respons negatif tidak dapat dipakai sebagai identitas"
      : "Validitas frame bukan bukti bahwa identifier cocok dengan model kendaraan"
  }, null, 2);
}

function initIdentification() {
  el("parseIdentity").addEventListener("click", parseIdentityFrame);
  if (!state.identification) return;
  el("identificationExamples").innerHTML = state.identification.contoh.map(example => `
    <div class="example">
      <strong>${escapeHtml(example.nama)}</strong>
      <code>${escapeHtml(example.frameHex)}</code>
      <p class="muted">${escapeHtml(example.arti || "Frame demonstrasi.")}</p>
    </div>
  `).join("");
}

function interpolateMap(map, rpm, load) {
  const { rpm: rpmAxis, load: loadAxis } = map.axes;
  if (!Number.isFinite(rpm) || !Number.isFinite(load) ||
      rpm < rpmAxis[0] || rpm > rpmAxis.at(-1) ||
      load < loadAxis[0] || load > loadAxis.at(-1)) {
    return null;
  }
  const lowerIndex = (axis, value) => {
    for (let index = 0; index < axis.length - 1; index++) {
      if (axis[index] <= value && value <= axis[index + 1]) return index;
    }
    return axis.length - 2;
  };
  const row = lowerIndex(rpmAxis, rpm);
  const column = lowerIndex(loadAxis, load);
  const rpmFraction = (rpm - rpmAxis[row]) / (rpmAxis[row + 1] - rpmAxis[row]);
  const loadFraction = (load - loadAxis[column]) / (loadAxis[column + 1] - loadAxis[column]);
  const top = map.cells[row][column] * (1 - loadFraction) + map.cells[row][column + 1] * loadFraction;
  const bottom = map.cells[row + 1][column] * (1 - loadFraction) + map.cells[row + 1][column + 1] * loadFraction;
  return top * (1 - rpmFraction) + bottom * rpmFraction;
}

function prepareCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const ratio = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(rect.height * ratio);
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, rect.width, rect.height);
  context.fillStyle = "#25292d";
  context.fillRect(0, 0, rect.width, rect.height);
  return { context, width: rect.width, height: rect.height };
}

function mapHeatColor(value, min, max) {
  const ratio = max === min ? 0.5 : Math.max(0, Math.min(1, (value - min) / (max - min)));
  return `hsl(${215 - ratio * 180} 92% 52%)`;
}

function mapValueRange(values) {
  return values.reduce((range, value) => ({
    min: Math.min(range.min, value),
    max: Math.max(range.max, value)
  }), { min: Infinity, max: -Infinity });
}

function drawMapChart(map) {
  const canvas = el("mapChart");
  const surface = prepareCanvas(canvas);
  if (!surface) return;
  const { context: ctx, width, height } = surface;
  if (!map) {
    ctx.fillStyle = "#b9c0c5";
    ctx.textAlign = "center";
    ctx.font = "14px Segoe UI, sans-serif";
    ctx.fillText("Buka file MAP JSON untuk melihat grafik offline", width / 2, height / 2);
    return;
  }
  const left = 58;
  const right = 22;
  const top = 24;
  const bottom = 54;
  const chartWidth = width - left - right;
  const chartHeight = height - top - bottom;
  const values = map.cells.flat();
  const { min, max } = mapValueRange(values);
  const spread = max - min || 1;
  ctx.font = "11px Segoe UI, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let tick = 0; tick <= 4; tick++) {
    const y = top + chartHeight * tick / 4;
    const value = max - spread * tick / 4;
    ctx.strokeStyle = "#4d545a";
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(width - right, y);
    ctx.stroke();
    ctx.fillStyle = "#c5cbd0";
    ctx.fillText(value.toFixed(1), left - 8, y);
  }
  const lineCount = Math.min(3, map.axes.load.length);
  const columns = Array.from({ length: lineCount }, (_, index) =>
    Math.round(index * (map.axes.load.length - 1) / Math.max(1, lineCount - 1))
  );
  columns.forEach((column, seriesIndex) => {
    const hue = 24 + seriesIndex * 35;
    ctx.strokeStyle = `hsl(${hue} 96% 58%)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    map.cells.forEach((row, index) => {
      const x = left + chartWidth * index / Math.max(1, map.axes.rpm.length - 1);
      const y = top + chartHeight * (max - row[column]) / spread;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = `hsl(${hue} 96% 58%)`;
    ctx.textAlign = "left";
    ctx.fillText(`Load ${map.axes.load[column]}${map.units.load}`, left + seriesIndex * 96, 14);
  });
  ctx.fillStyle = "#c5cbd0";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(`${map.axes.rpm[0]} RPM`, left, top + chartHeight + 12);
  ctx.textAlign = "right";
  ctx.fillText(`${map.axes.rpm.at(-1)} RPM`, width - right, top + chartHeight + 12);
  ctx.textAlign = "center";
  ctx.fillText(`RPM (${map.units.rpm})`, width / 2, height - 19);
  ctx.save();
  ctx.translate(14, top + chartHeight / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(`Value (${map.units.value})`, 0, 0);
  ctx.restore();
}

function drawMapSurface(map) {
  const canvas = el("mapSurface");
  const surface = prepareCanvas(canvas);
  if (!surface) return;
  const { context: ctx, width, height } = surface;
  if (!map) {
    ctx.fillStyle = "#b9c0c5";
    ctx.textAlign = "center";
    ctx.font = "14px Segoe UI, sans-serif";
    ctx.fillText("Buka file MAP JSON untuk merender permukaan offline", width / 2, height / 2);
    return;
  }
  const values = map.cells.flat();
  const { min, max } = mapValueRange(values);
  const spread = max - min || 1;
  const rows = map.axes.rpm.length;
  const columns = map.axes.load.length;
  const point = (row, column) => {
    const loadPosition = column / (columns - 1) - 0.5;
    const rpmPosition = row / (rows - 1) - 0.5;
    const normalized = (map.cells[row][column] - min) / spread;
    return {
      x: width * 0.51 + loadPosition * width * 0.6 + rpmPosition * width * 0.28,
      y: height * 0.68 - normalized * height * 0.42 + rpmPosition * height * 0.28 - loadPosition * height * 0.3
    };
  };
  ctx.lineWidth = 1;
  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const corners = [
        point(row, column),
        point(row, column + 1),
        point(row + 1, column + 1),
        point(row + 1, column)
      ];
      const average = (
        map.cells[row][column] + map.cells[row][column + 1] +
        map.cells[row + 1][column] + map.cells[row + 1][column + 1]
      ) / 4;
      ctx.beginPath();
      corners.forEach((position, index) => {
        if (index === 0) ctx.moveTo(position.x, position.y);
        else ctx.lineTo(position.x, position.y);
      });
      ctx.closePath();
      ctx.fillStyle = mapHeatColor(average, min, max);
      ctx.globalAlpha = 0.88;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#d5dadd";
      ctx.stroke();
    }
  }
  ctx.fillStyle = "#d5dadd";
  ctx.font = "12px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`Load (${map.units.load})`, width * 0.77, height * 0.88);
  ctx.fillText(`RPM (${map.units.rpm})`, width * 0.18, height * 0.88);
  ctx.textAlign = "left";
  ctx.fillText(`Value (${map.units.value})`, 18, 24);
  ctx.fillStyle = "#aeb7bd";
  ctx.textAlign = "left";
  ctx.fillText(`${map.id} · visualisasi file lokal saja`, 18, height - 18);
}

function renderMapVisuals() {
  const map = state.mapFile?.document || null;
  drawMapChart(map);
  drawMapSurface(map);
}

function initMap() {
  const validAxis = values => Array.isArray(values) && values.length >= 2 &&
    values.every((value, index) => Number.isFinite(value) && (index === 0 || value > values[index - 1]));
  const renderMap = map => {
    const header = `<tr><th scope="colgroup">RPM \\ Load</th>${map.axes.load.map(load => `<th scope="col">${load}</th>`).join("")}</tr>`;
    const values = map.cells.flat();
    const { min, max } = mapValueRange(values);
    const rows = map.cells.map((row, index) =>
      `<tr><th scope="row">${map.axes.rpm[index]}</th>${row.map((value, column) =>
        `<td style="background-color:${mapHeatColor(value, min, max)}"><input class="map-cell" type="number" step="any" data-row="${index}" data-column="${column}" value="${value}" aria-label="RPM ${map.axes.rpm[index]}, load ${map.axes.load[column]}"></td>`
      ).join("")}</tr>`
    ).join("");
    el("mapTable").innerHTML = `<table class="map-table" aria-label="Peta nilai menurut RPM dan beban">${header}${rows}</table>`;
    renderMapVisuals();
  };
  document.querySelectorAll(".map-view-tab").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".map-view-tab").forEach(tab => tab.classList.remove("active"));
      document.querySelectorAll(".map-visual-panel").forEach(panel => panel.classList.remove("active"));
      button.classList.add("active");
      el(`map${button.dataset.mapPanel.charAt(0).toUpperCase()}${button.dataset.mapPanel.slice(1)}Panel`).classList.add("active");
      renderMapVisuals();
    });
  });
  el("mapTable").addEventListener("input", event => {
    const input = event.target.closest(".map-cell");
    if (!input || !state.mapFile) return;
    const value = input.valueAsNumber;
    if (!Number.isFinite(value)) {
      input.setCustomValidity("Masukkan nilai angka yang valid.");
      state.mapFile.invalidCell = true;
      el("exportMap").disabled = true;
      return;
    }
    input.setCustomValidity("");
    const row = Number(input.dataset.row);
    const column = Number(input.dataset.column);
    state.mapFile.document.cells[row][column] = value;
    const allValues = state.mapFile.document.cells.flat();
    const { min, max } = mapValueRange(allValues);
    input.closest("td").style.backgroundColor = mapHeatColor(value, min, max);
    state.mapFile.invalidCell = [...el("mapTable").querySelectorAll(".map-cell")]
      .some(cell => !Number.isFinite(cell.valueAsNumber));
    el("exportMap").disabled = state.mapFile.invalidCell;
    el("mapStatus").textContent = state.mapFile.invalidCell ? "INPUT TIDAK VALID" : "DIUBAH · OFFLINE";
    el("mapDescription").textContent = state.mapFile.invalidCell
      ? "Perbaiki sel yang kosong atau bukan angka sebelum mengekspor."
      : "Sel diedit hanya di browser. Ekspor menghasilkan file JSON baru; file asal dan ECU tidak diubah.";
    renderMapVisuals();
  });
  el("mapFileInput").addEventListener("change", async () => {
    state.mapFile = null;
    el("sampleMap").disabled = true;
    el("exportMap").disabled = true;
    el("mapTable").textContent = "";
    renderMapVisuals();
    const file = el("mapFileInput").files[0];
    if (!file) return;
    try {
      if (file.size > 16 * 1024 * 1024) throw new Error("Batas inspeksi MAP adalah 16 MiB.");
      const source = await file.text();
      let map;
      try {
        map = JSON.parse(source);
      } catch (error) {
        if (!file.name.toLowerCase().endsWith(".map")) throw error;
        const bytes = new Uint8Array(await file.arrayBuffer());
        el("mapStatus").textContent = "FORMAT TIDAK DIKENALI";
        el("mapDescription").textContent = "File .map ini bukan format MAP ProletarTech yang dikenali. Format belum diketahui; data hanya ditampilkan sebagai byte dan tidak ditafsirkan.";
        el("mapResult").textContent = `Ukuran: ${bytes.length} byte\nHex preview:\n${bytesPreview(bytes, 256)}`;
        return;
      }
      const { rpm, load } = map.axes || {};
      if (map.format !== "proletartech-synthetic-map" || map.version !== 1 ||
          typeof map.id !== "string" || !map.id.trim() ||
          !["REFERENCE", "RECONSTRUCTED", "VERIFIED", "UNVERIFIED"].includes(map.status) ||
          !map.units || ["rpm", "load", "value"].some(key => typeof map.units[key] !== "string") ||
          typeof map.notes !== "string" ||
          !validAxis(rpm) || !validAxis(load) || !Array.isArray(map.cells) ||
          map.cells.length !== rpm.length ||
          map.cells.some(row => !Array.isArray(row) || row.length !== load.length ||
            row.some(value => !Number.isFinite(value)))) {
        throw new Error("File bukan MAP ProletarTech v1 yang valid (format, metadata, sumbu, atau matriks tidak cocok).");
      }
      state.mapFile = { document: map, fileName: file.name, invalidCell: false };
      el("mapStatus").textContent = "MAP SINTETIS · OFFLINE";
      el("mapDescription").textContent = `${map.id} · ${map.status} · ${map.notes} File ini bukan kalibrasi ECU yang dapat ditulis.`;
      el("mapResult").textContent = "MAP ProletarTech v1 dimuat. Sel dapat diedit; perubahan hanya berlaku pada salinan lokal.";
      el("sampleMap").disabled = false;
      el("exportMap").disabled = false;
      renderMap(map);
    } catch (error) {
      el("mapStatus").textContent = "FILE TIDAK VALID";
      el("mapDescription").textContent = error.message;
      el("mapResult").textContent = "MAP tidak dimuat.";
    }
  });
  el("sampleMap").addEventListener("click", () => {
    if (!state.mapFile) return;
    const rpm = el("mapRpm").valueAsNumber;
    const load = el("mapLoad").valueAsNumber;
    const map = state.mapFile.document;
    const result = interpolateMap(map, rpm, load);
    el("mapResult").textContent = result === null
      ? "Input kosong/tidak valid atau di luar sumbu; ekstrapolasi tidak dilakukan."
      : `Nilai: ${result.toFixed(2)} ${map.units.value} (hasil matematis file, bukan rekomendasi tuning).`;
  });
  el("exportMap").addEventListener("click", () => {
    if (!state.mapFile || state.mapFile.invalidCell) return;
    const blob = new Blob([`${JSON.stringify(state.mapFile.document, null, 2)}\n`], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${state.mapFile.fileName.replace(/\.[^.]+$/, "")}-copy.json`;
    link.click();
    URL.revokeObjectURL(url);
    el("mapResult").textContent = "Salinan JSON diekspor. File asal dan ECU tidak diubah.";
  });
}

function sum16(bytes) {
  let total = 0;
  for (const byte of bytes) total = (total + byte) & 0xffff;
  return total;
}

function crc16Modbus(bytes) {
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 1) ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
    }
  }
  return crc & 0xffff;
}

function bytesPreview(bytes, limit = 128) {
  const rows = [];
  for (let offset = 0; offset < Math.min(bytes.length, limit); offset += 16) {
    const slice = bytes.slice(offset, offset + 16);
    rows.push(`${offset.toString(16).padStart(8, "0").toUpperCase()}  ${Array.from(slice, value => value.toString(16).padStart(2, "0").toUpperCase()).join(" ")}`);
  }
  if (bytes.length > limit) rows.push(`... preview dibatasi ${limit} byte ...`);
  return rows.join("\n");
}

async function analyzeRomFile(file) {
  const maxBytes = 16 * 1024 * 1024;
  if (file.size > maxBytes) throw new Error("Batas analisis file adalah 16 MiB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let sha256 = "tidak tersedia di browser ini";
  if (globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    sha256 = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
  }
  return { file, bytes, sha256 };
}

function compareRomFiles(first, second) {
  const commonLength = Math.min(first.length, second.length);
  const offsets = [];
  let different = 0;
  for (let index = 0; index < commonLength; index++) {
    if (first[index] !== second[index]) {
      different++;
      if (offsets.length < 32) offsets.push(`0x${index.toString(16).toUpperCase()}`);
    }
  }
  return { different, offsets, sizeMismatch: first.length !== second.length };
}

function initRomAnalysis() {
  el("analyzeRom").addEventListener("click", async () => {
    const first = el("romFileA").files[0];
    const second = el("romFileB").files[0];
    if (!first) {
      el("romResult").textContent = "Pilih file A terlebih dahulu.";
      return;
    }
    el("romResult").textContent = "Membaca file secara read-only...";
    try {
      const a = await analyzeRomFile(first);
      let output = [
        `File A: ${a.file.name}`,
        `Ukuran: ${a.bytes.length} byte (${(a.bytes.length / 1024).toFixed(2)} KiB)`,
        `SHA-256: ${a.sha256}`,
        `Additive 16-bit: 0x${sum16(a.bytes).toString(16).padStart(4, "0").toUpperCase()}`,
        `CRC-16/Modbus: 0x${crc16Modbus(a.bytes).toString(16).padStart(4, "0").toUpperCase()}`,
        "",
        "Hex preview:",
        bytesPreview(a.bytes)
      ];
      if (second) {
        const b = await analyzeRomFile(second);
        const diff = compareRomFiles(a.bytes, b.bytes);
        output.splice(1, 0,
          `File B: ${b.file.name}`,
          `Ukuran B: ${b.bytes.length} byte`,
          `SHA-256 B: ${b.sha256}`,
          `Byte berbeda pada ukuran bersama: ${diff.different}`,
          `Ukuran file berbeda: ${diff.sizeMismatch ? "Ya" : "Tidak"}`,
          `Offset awal berbeda (maks 32): ${diff.offsets.join(", ") || "tidak ada"}`
        );
      }
      el("romResult").textContent = output.join("\n");
    } catch (error) {
      el("romResult").textContent = `Analisis gagal: ${error.message}`;
    }
  });
}

function initLocalLog() {
  const render = () => {
    if (state.localLog === null) return;
    const query = el("logFilter").value.trim().toLowerCase();
    const lines = state.localLog.split(/\r?\n/);
    const matching = query ? lines.filter(line => line.toLowerCase().includes(query)) : lines;
    const limit = 2000;
    el("logFilePreview").textContent = matching.slice(0, limit).join("\n") +
      (matching.length > limit ? `\n... preview dibatasi ${limit} dari ${matching.length} baris ...` : "");
    el("logFileInfo").textContent = `${el("logFileInput").files[0]?.name || "File"} · ${lines.length} baris · ${matching.length} cocok`;
  };
  el("logFileInput").addEventListener("change", async () => {
    const file = el("logFileInput").files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      state.localLog = null;
      el("logFilePreview").textContent = "File log melebihi batas 5 MiB.";
      el("logFileInfo").textContent = "Pilih file yang lebih kecil.";
      el("logFilter").disabled = true;
      return;
    }
    try {
      state.localLog = await file.text();
      el("logFilter").disabled = false;
      render();
    } catch (error) {
      state.localLog = null;
      el("logFilePreview").textContent = `Gagal membuka file: ${error.message}`;
      el("logFileInfo").textContent = "File tidak dapat dibaca.";
    }
  });
  el("logFilter").addEventListener("input", render);
}

function markdownToHtml(markdown) {
  const escaped = escapeHtml(markdown);
  const lines = escaped.split(/\r?\n/);
  const output = [];
  let inCode = false;
  let codeLines = [];
  let paragraph = [];
  let listType = null;
  const closeParagraph = () => {
    if (paragraph.length) output.push(`<p>${paragraph.join(" ")}</p>`);
    paragraph = [];
  };
  const closeList = () => {
    if (listType) output.push(`</${listType}>`);
    listType = null;
  };
  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      closeParagraph();
      closeList();
      if (inCode) {
        output.push(`<pre><code>${codeLines.join("\n")}</code></pre>`);
        codeLines = [];
      }
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }
    if (!line.trim()) {
      closeParagraph();
      closeList();
      continue;
    }
    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      closeParagraph();
      closeList();
      const level = Math.min(heading[1].length, 3);
      output.push(`<h${level}>${heading[2]}</h${level}>`);
      continue;
    }
    const unordered = line.match(/^\s*[-*]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+\.\s+(.+)$/);
    if (unordered || ordered) {
      closeParagraph();
      const nextType = ordered ? "ol" : "ul";
      if (listType !== nextType) {
        closeList();
        output.push(`<${nextType}>`);
        listType = nextType;
      }
      output.push(`<li>${(unordered || ordered)[1]}</li>`);
      continue;
    }
    closeList();
    paragraph.push(line);
  }
  closeParagraph();
  closeList();
  if (inCode) output.push(`<pre><code>${codeLines.join("\n")}</code></pre>`);
  return output.join("\n");
}

async function showDocument(documentInfo, button) {
  document.querySelectorAll(".doc-list button").forEach(item => item.classList.remove("active"));
  button.classList.add("active");
  el("docTitle").textContent = documentInfo[0];
  el("docBody").textContent = "Memuat...";
  try {
    const response = await fetch(documentInfo[1]);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    el("docBody").innerHTML = markdownToHtml(await response.text());
  } catch (error) {
    el("docBody").textContent = `Gagal memuat ${documentInfo[0]}: ${error.message}`;
  }
}

function initDocumentation() {
  const list = el("docList");
  const render = () => {
    const query = el("docSearch").value.trim().toLowerCase();
    const documents = DOCUMENTS.filter(([name]) => name.toLowerCase().includes(query));
    list.innerHTML = documents.map(([name]) =>
      `<button type="button">${escapeHtml(name)}</button>`
    ).join("");
    list.querySelectorAll("button").forEach((button, index) => {
      button.addEventListener("click", () => showDocument(documents[index], button));
    });
  };
  el("docSearch").addEventListener("input", render);
  render();
}

function initDtc() {
  el("readDtcPage").addEventListener("click", readDtcFromEcu);
  el("clearDtcConfirm").addEventListener("change", updateDiagnosticControls);
  el("clearDtcHardware").addEventListener("click", clearDtcsFromEcu);
}

function validateLiveFields(fields, minPayload, path) {
  const names = new Set();
  return fields.map((field, index) => {
    const fieldPath = `${path}[${index}]`;
    if (!field || typeof field !== "object" || Array.isArray(field)) {
      throw new Error(`${fieldPath} harus berupa object.`);
    }
    const sensor = String(field.sensor || "").trim();
    const offset = field.offset;
    const length = field.length === undefined ? 1 : field.length;
    const endian = field.endian || "BIG";
    const scale = field.scale === undefined ? 1 : field.scale;
    const bias = field.bias === undefined ? 0 : field.bias;
    const evidence = field.evidence || "UNVERIFIED_REFERENCE";
    const validMin = field.validMin;
    const validMax = field.validMax;
    const alternateOffsets = field.alternateOffsets === undefined ? [] : field.alternateOffsets;
    const unavailableWhen = field.unavailableWhen === undefined ? null : field.unavailableWhen;
    if (!sensor || names.has(sensor)) throw new Error(`Nama sensor ${fieldPath} kosong atau duplikat.`);
    if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(length) || length < 1 || length > 6) {
      throw new Error(`Offset/panjang ${fieldPath} tidak valid (panjang 1..6 byte).`);
    }
    if (!["BIG", "LITTLE"].includes(endian)) throw new Error(`Endian ${fieldPath} harus BIG atau LITTLE.`);
    if (!["CAPTURE_VERIFIED", "OWNER_CONFIRMED", "UNVERIFIED_REFERENCE"].includes(evidence)) {
      throw new Error(`Evidence ${fieldPath} tidak dikenal.`);
    }
    if (![scale, bias, validMin, validMax].every(Number.isFinite) || validMin > validMax) {
      throw new Error(`Skala atau rentang ${fieldPath} tidak valid.`);
    }
    if (!Array.isArray(alternateOffsets) ||
        alternateOffsets.length > 16 ||
        alternateOffsets.some(value => !Number.isInteger(value) || value < 0)) {
      throw new Error(`alternateOffsets ${fieldPath} tidak valid.`);
    }
    if (unavailableWhen !== null &&
        (!unavailableWhen || typeof unavailableWhen !== "object" || Array.isArray(unavailableWhen) ||
         !Number.isInteger(unavailableWhen.offset) || unavailableWhen.offset < 0 ||
         unavailableWhen.offset >= minPayload || !Array.isArray(unavailableWhen.values) ||
         unavailableWhen.values.length === 0 || unavailableWhen.values.length > 16 ||
         unavailableWhen.values.some(value => !Number.isInteger(value) || value < 0 || value > 0xff))) {
      throw new Error(`unavailableWhen ${fieldPath} tidak valid.`);
    }
    if (offset + length > minPayload ||
        alternateOffsets.some(value => value + length > minPayload)) {
      throw new Error(`Field ${sensor} berada di luar minPayload.`);
    }
    names.add(sensor);
    return {
      sensor,
      label: String(field.label || sensor),
      offset,
      length,
      endian,
      signed: Boolean(field.signed),
      scale,
      bias,
      evidence,
      unit: String(field.unit || ""),
      validMin,
      validMax,
      alternateOffsets,
      unavailableWhen
    };
  });
}

function validateLiveProfile(profile) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
    throw new Error("Akar profil harus berupa object JSON.");
  }
  if (typeof profile.id !== "string" || !profile.id.trim()) {
    throw new Error("Profil harus memiliki id.");
  }
  if (typeof profile.requestHex !== "string") {
    throw new Error("requestHex harus berupa string hex.");
  }
  const request = hexBytes(profile.requestHex || "");
  if (!isWellFormed(request)) throw new Error("requestHex bukan frame K-Line dengan panjang/checksum valid.");
  const payloadStart = profile.payloadStart;
  const minPayload = profile.minPayload;
  const ownerConfirmation = profile.ownerConfirmation === undefined
    ? null
    : profile.ownerConfirmation;
  if (ownerConfirmation !== null &&
      (!ownerConfirmation || typeof ownerConfirmation !== "object" ||
       typeof ownerConfirmation.statement !== "string" ||
       typeof ownerConfirmation.scope !== "string")) {
    throw new Error("ownerConfirmation harus menjelaskan pernyataan dan cakupan konfirmasi.");
  }
  if (!Number.isInteger(payloadStart) || payloadStart < 3 ||
      !Number.isInteger(minPayload) || minPayload < 1) {
    throw new Error("payloadStart dan minPayload harus bilangan bulat yang valid.");
  }
  if (request[2] === 0x71 &&
      (!Number.isInteger(profile.tableId) || request[3] !== profile.tableId)) {
    throw new Error("tableId harus sama dengan byte tabel pada request 0x71.");
  }
  if (!Array.isArray(profile.fields) || profile.fields.length === 0 || profile.fields.length > 128) {
    throw new Error("Profil harus memiliki 1..128 field sensor.");
  }
  const fields = validateLiveFields(profile.fields, minPayload, "fields");
  const additionalTables = profile.additionalTables === undefined ? [] : profile.additionalTables;
  if (!Array.isArray(additionalTables) || additionalTables.length > 8) {
    throw new Error("additionalTables harus berupa array dengan maksimal 8 tabel.");
  }
  const additionalIds = new Set([profile.tableId]);
  const normalizedAdditionalTables = additionalTables.map((table, index) => {
    if (!table || typeof table !== "object" || Array.isArray(table)) {
      throw new Error(`additionalTables[${index}] harus berupa object.`);
    }
    if (typeof table.requestHex !== "string") {
      throw new Error(`additionalTables[${index}].requestHex harus berupa string hex.`);
    }
    const request = hexBytes(table.requestHex);
    const tableId = table.tableId;
    const payloadStart = table.payloadStart;
    const minPayload = table.minPayload;
    if (!isWellFormed(request) || request[2] !== 0x71 ||
        !Number.isInteger(tableId) || request[3] !== tableId ||
        additionalIds.has(tableId)) {
      throw new Error(`Request/tableId additionalTables[${index}] tidak valid atau duplikat.`);
    }
    if (!Number.isInteger(payloadStart) || payloadStart < 3 ||
        !Number.isInteger(minPayload) || minPayload < 0 ||
        payloadStart + minPayload > 4096) {
      throw new Error(`payloadStart/minPayload additionalTables[${index}] tidak valid.`);
    }
    const tableFields = table.fields === undefined ? [] : table.fields;
    if (!Array.isArray(tableFields) || tableFields.length > 128) {
      throw new Error(`additionalTables[${index}].fields harus berupa array dengan maksimal 128 field.`);
    }
    additionalIds.add(tableId);
    return {
      id: String(table.id || `table-${tableId.toString(16).padStart(2, "0")}`),
      label: String(table.label || `Tabel 0x${tableId.toString(16).padStart(2, "0").toUpperCase()}`),
      tableId,
      request,
      payloadStart,
      minPayload,
      fields: validateLiveFields(tableFields, minPayload, `additionalTables[${index}].fields`)
    };
  });
  if (payloadStart > 4096 || minPayload > 4096) {
    throw new Error("Ukuran payload profil melebihi batas 4096 byte.");
  }
  return {
    id: profile.id.trim(),
    target: typeof profile.target === "string" ? profile.target : "",
    source: typeof profile.source === "string" ? profile.source : "",
    evidence: typeof profile.evidence === "string" ? profile.evidence : "",
    ownerConfirmation,
    tableId: profile.tableId,
    request,
    payloadStart,
    minPayload,
    fields,
    additionalTables: normalizedAdditionalTables,
    intervalMs: Number.isInteger(profile.intervalMs)
      ? Math.min(3000, Math.max(150, profile.intervalMs))
      : 250,
    additionalIntervalMs: Number.isInteger(profile.additionalIntervalMs)
      ? Math.min(5000, Math.max(250, profile.additionalIntervalMs))
      : 750,
    timeoutMs: Number.isInteger(profile.timeoutMs)
      ? Math.min(3000, Math.max(250, profile.timeoutMs))
      : 700
  };
}

function validateLiveResponse(frame, request, payloadStart, minPayload) {
  if (request[2] === 0x71 &&
      (frame[2] !== 0x71 || frame[3] !== request[3])) {
    throw new Error("Service atau table echo pada respons tidak cocok dengan profil.");
  }
  if (frame.length < payloadStart + minPayload + 1) {
    throw new Error("Payload respons lebih pendek dari minPayload profil.");
  }
  return frame.slice(payloadStart, -1);
}

function renderLiveResults(results) {
  el("liveAnalogRows").innerHTML = results.map((result, index) => {
    const hasValue = ["VALID", "CONFIRMED", "CANDIDATE"].includes(result?.status) &&
      Number.isFinite(result.value);
    const valid = result?.status === "VALID" && hasValue;
    const rowClass = valid
      ? "live-row-valid"
      : result?.status === "CONFIRMED"
        ? "live-row-confirmed"
      : result?.status === "CANDIDATE"
        ? "live-row-candidate"
        : result?.status === "UNAVAILABLE"
          ? "live-row-unavailable"
          : "live-row-unmapped";
    const precision = normalizeLiveSensor(result.field.sensor) === "rpm" ? 0 : 3;
    const value = hasValue ? `${result.value.toFixed(precision)} ${result.field.unit}` : "—";
    const statusLabel = {
      VALID: "✓ CAPTURE-VERIFIED",
      CONFIRMED: "✓ DIKONFIRMASI PEMILIK · K25G INI",
      CANDIDATE: "? KANDIDAT · RUMUS BELUM DIVERIFIKASI",
      UNAVAILABLE: "— TIDAK TERSEDIA · ECU MEMBERI 0xFF"
    }[result.status] || result.status;
    return `<tr class="${rowClass}">
      <td>${index + 1}</td>
      <td>${escapeHtml(result.field.label)}</td>
      <td class="live-value">${escapeHtml(value)}</td>
      <td><span class="live-row-status">${escapeHtml(statusLabel)}</span></td>
    </tr>`;
  }).join("");
  const validCount = results.filter(result => result.status === "VALID").length;
  const confirmedCount = results.filter(result => result.status === "CONFIRMED").length;
  const candidateCount = results.filter(result => result.status === "CANDIDATE").length;
  el("analogMappedCount").textContent = results.length
    ? `${validCount} raw · ${confirmedCount} confirmed · ${candidateCount} kandidat`
    : "Menunggu profil";
  renderHud(document, results, state.liveActive, state.liveHudAuxiliary);
  drawLiveChart();
}

function getHudLiveResults() {
  return state.liveLastResults || (state.liveProfile?.fields || []).map(field => ({
    field,
    status: "WAITING FOR DATA",
    value: null
  }));
}

function recordLiveSample(results) {
  const sample = { at: Date.now() };
  results.forEach(result => {
    if (result.status === "VALID" && Number.isFinite(result.value)) {
      sample[normalizeLiveSensor(result.field.sensor)] = result.value;
    }
  });
  if (!Number.isFinite(sample.rpm) && !Number.isFinite(sample.tps)) return;
  state.liveHistory.push(sample);
  if (state.liveHistory.length > 240) state.liveHistory.shift();
}

function drawLiveChart() {
  const surface = prepareCanvas(el("liveChart"));
  if (!surface) return;
  const { context: ctx, width, height } = surface;
  const definitions = [
    { key: "rpm", label: "RPM", color: "#ff8a00" },
    { key: "tps_raw", label: "TPS raw · count", color: "#65c8ef" }
  ].filter(series => state.liveHistory.some(sample => Number.isFinite(sample[series.key])));
  el("liveChartLegend").textContent = definitions.length
    ? `${definitions.map(series => series.label).join(" · ")} · auto-scale`
    : "Menunggu data valid";
  const left = 44;
  const right = 18;
  const top = 24;
  const bottom = 28;
  const chartWidth = width - left - right;
  const chartHeight = height - top - bottom;
  ctx.strokeStyle = "#4d545a";
  ctx.fillStyle = "#b9c0c5";
  ctx.font = "10px Segoe UI, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let tick = 0; tick <= 4; tick++) {
    const y = top + chartHeight * tick / 4;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(width - right, y);
    ctx.stroke();
  }
  if (!definitions.length) {
    ctx.fillStyle = "#d1d6da";
    ctx.textAlign = "center";
    ctx.font = "13px Segoe UI, sans-serif";
    ctx.fillText("Belum ada data live yang valid", width / 2, height / 2);
    return;
  }
  definitions.forEach(series => {
    const points = state.liveHistory
      .map((sample, index) => ({ index, value: sample[series.key] }))
      .filter(point => Number.isFinite(point.value));
    const values = points.map(point => point.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const spread = max - min || 1;
    ctx.strokeStyle = series.color;
    ctx.fillStyle = series.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((point, index) => {
      const x = left + chartWidth * point.index / Math.max(1, state.liveHistory.length - 1);
      const y = top + chartHeight * (max - point.value) / spread;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    points.forEach(point => {
      const x = left + chartWidth * point.index / Math.max(1, state.liveHistory.length - 1);
      const y = top + chartHeight * (max - point.value) / spread;
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
  });
}

function markLiveValuesStale(emptyStatus = "NOT RESPONDING", profile = state.liveProfile) {
  const results = state.liveLastResults
    ? state.liveLastResults.map(result => {
      if (!["VALID", "CONFIRMED", "CANDIDATE"].includes(result.status)) return result;
      return {
        ...result,
        previousStatus: result.previousStatus || result.status,
        status: "STALE"
      };
    })
    : (profile?.fields || []).map(field => ({ field, status: emptyStatus, value: null }));
  if (state.liveProfile === profile) {
    renderLiveResults(results);
    state.liveLastResults = results;
  } else {
    state.liveLastResults = null;
  }
  return results;
}

function appendLiveLog(message) {
  const log = el("liveLog");
  const lines = `${log.textContent}\n${new Date().toLocaleTimeString("id-ID")} ${message}`
    .trim().split(/\r?\n/);
  log.textContent = lines.slice(-100).join("\n");
  log.scrollTop = log.scrollHeight;
}

function setLiveAuxiliaryData(message) {
  if (el("liveAuxiliaryData")) el("liveAuxiliaryData").textContent = message;
}

function setLivePrimaryData(message) {
  if (el("livePrimaryData")) el("livePrimaryData").textContent = message;
}

function setHudAuxiliaryResults(table, results, fallbackStatus) {
  if (table.tableId !== 0x20) return;
  if (results) {
    state.liveHudAuxiliary = results;
  } else {
    const hasPreviousValue = state.liveHudAuxiliary.some(result => Number.isFinite(result.value));
    if (hasPreviousValue && fallbackStatus === "NOT RESPONDING") {
      state.liveHudAuxiliary = state.liveHudAuxiliary.map(result => ({
        ...result,
        previousStatus: result.previousStatus || "CANDIDATE",
        status: "STALE"
      }));
    } else {
      state.liveHudAuxiliary = table.fields.map(field => ({
        field,
        status: fallbackStatus,
        value: null
      }));
    }
  }
  renderHud(document, getHudLiveResults(), state.liveActive, state.liveHudAuxiliary);
}

function formatPayloadWithOffsets(payload) {
  const offsets = Array.from(payload, (_, index) => index.toString(16).padStart(2, "0")).join(" ");
  return `Offset: ${offsets}\nByte:   ${frameHex(payload)}`;
}

async function pollLiveProfile() {
  const profile = state.liveProfile;
  if (!profile || !state.klineReady || !state.liveActive) return;
  try {
    const frame = await transactKline(
      `live.table.${profile.tableId?.toString(16).toUpperCase() || profile.id}`,
      profile.request,
      profile.timeoutMs
    );
    if (!frame) {
      const results = markLiveValuesStale();
      el("liveStatus").textContent = results.some(result => result.status === "STALE")
        ? "DATA TERAKHIR STALE"
        : "TIDAK ADA RESPONS";
      setLivePrimaryData("Tidak ada respons baru. Byte terakhir (jika ada) bukan data terkini.");
      if (profile.additionalTables.length) {
        setLiveAuxiliaryData("Tabel tambahan tidak diperbarui karena tabel utama tidak merespons; data sebelumnya jangan dianggap aktual.");
      }
      appendLiveLog("Tidak menerima frame live data yang valid.");
      return;
    }
    if (frame[2] === 0x7f) {
      const results = profile.fields.map(field => ({ field, status: "UNSUPPORTED", value: null }));
      state.liveLastResults = results;
      renderLiveResults(results);
      el("liveStatus").textContent = "QUERY DITOLAK ECU";
      setLivePrimaryData(`ECU menolak tabel utama: ${frameHex(frame)}`);
      if (profile.additionalTables.length) {
        setLiveAuxiliaryData("ECU menolak query tabel utama; tabel tambahan tidak dibaca.");
      }
      appendLiveLog(`ECU menolak query Live Data: ${frameHex(frame)}`);
      state.liveActive = false;
      return;
    }
    const payload = validateLiveResponse(frame, profile.request, profile.payloadStart, profile.minPayload);
    setLivePrimaryData(
      `Payload (${payload.length} byte)\n${formatPayloadWithOffsets(Array.from(payload))}\nFrame: ${frameHex(frame)}`
    );
    const results = decodeLivePayload(payload, profile);
    state.liveLastResults = results;
    recordLiveSample(results);
    renderLiveResults(results);
    const validCount = results.filter(result => result.status === "VALID").length;
    const confirmedCount = results.filter(result => result.status === "CONFIRMED").length;
    const candidateCount = results.filter(result => result.status === "CANDIDATE").length;
    const unavailableCount = results.filter(result => result.status === "UNAVAILABLE").length;
    el("liveStatus").textContent =
      `FRAME VALID · ${validCount} RAW · ${confirmedCount} CONFIRMED · ${candidateCount} KANDIDAT · ${unavailableCount} 0xFF`;
    appendLiveLog(
      `Frame valid ${frameHex(frame)}; ${validCount} raw capture, ${confirmedCount} dikonfirmasi pemilik, ` +
      `${candidateCount} formula belum dikonfirmasi, ${unavailableCount} field ECU tidak tersedia (0xFF).`
    );
    if (profile.additionalTables.length &&
        Date.now() - state.liveAuxiliaryPollAt >= profile.additionalIntervalMs) {
      state.liveAuxiliaryPollAt = Date.now();
      const auxiliaryMessages = [];
      for (const table of profile.additionalTables) {
        try {
          const auxiliaryFrame = await transactKline(
            `live.table.${table.tableId.toString(16).toUpperCase()}`,
            table.request,
            profile.timeoutMs
          );
          if (!auxiliaryFrame) {
            setHudAuxiliaryResults(table, null, "NOT RESPONDING");
            auxiliaryMessages.push(`${table.label}: TIDAK ADA RESPONS. Tidak ada nilai sensor yang ditafsirkan.`);
            appendLiveLog(`${table.label}: tidak ada frame valid.`);
            continue;
          }
          if (auxiliaryFrame[2] === 0x7f) {
            setHudAuxiliaryResults(table, null, "UNSUPPORTED");
            auxiliaryMessages.push(`${table.label}: UNSUPPORTED (${frameHex(auxiliaryFrame)}).`);
            appendLiveLog(`${table.label} ditolak ECU: ${frameHex(auxiliaryFrame)}`);
            continue;
          }
          const rawPayload = validateLiveResponse(
            auxiliaryFrame,
            table.request,
            table.payloadStart,
            table.minPayload
          );
          if (table.tableId === 0x11 &&
              rawPayload.length === 0 &&
              auxiliaryFrame.length === 5 &&
              auxiliaryFrame[4] === 0x77) {
            auxiliaryMessages.push(
              `${table.label}: ECU mengembalikan tabel kosong (02 05 71 11 77); tabel 0x17 tetap dipakai sebagai data utama.\nFrame: ${frameHex(auxiliaryFrame)}`
            );
            appendLiveLog("Tabel 0x11 kosong; polling tabel 0x17 tetap dilanjutkan.");
            continue;
          }
          const auxiliaryResults = decodeLivePayload(rawPayload, table);
          setHudAuxiliaryResults(table, auxiliaryResults);
          const decoded = auxiliaryResults.map(result => {
            const table20Candidate = table.tableId === 0x20 &&
              ["VALID", "CONFIRMED", "CANDIDATE"].includes(result.status);
            if (!table20Candidate && !["VALID", "CONFIRMED", "CANDIDATE"].includes(result.status)) {
              return `${result.field.label}: ${result.status}`;
            }
            const value = result.value.toFixed(3);
            const evidence = table20Candidate
              ? "KANDIDAT · REFERENSI HONDAECU-1, BELUM DIVERIFIKASI KHUSUS K25G"
              : {
                VALID: "CAPTURE-VERIFIED",
                CONFIRMED: "DIKONFIRMASI PEMILIK · K25G INI",
                CANDIDATE: "KANDIDAT · BELUM DIVERIFIKASI"
              }[result.status];
            return `${result.field.label}: ${value}${result.field.unit ? ` ${result.field.unit}` : ""} · ${evidence}`;
          });
          const referenceNote = table.fields.length
            ? `Status bukti per field:\n${decoded.join("\n")}\n`
            : "";
          const rawNote = table.fields.length ? "Payload raw:" : "RAW, belum dipetakan:";
          auxiliaryMessages.push(
            `${table.label}\n${referenceNote}${rawNote}\n${formatPayloadWithOffsets(rawPayload)}\nFrame: ${frameHex(auxiliaryFrame)}`
          );
          appendLiveLog(`${table.label} payload mentah (belum dipetakan): ${frameHex(rawPayload)}.`);
        } catch (error) {
          setHudAuxiliaryResults(table, null, "INVALID RESPONSE");
          auxiliaryMessages.push(`${table.label}: RESPONS TIDAK VALID · ${error.message}`);
          appendLiveLog(`${table.label}: ${error.message}`);
        }
      }
      setLiveAuxiliaryData(auxiliaryMessages.join("\n\n"));
    }
  } catch (error) {
    markLiveValuesStale("INVALID RESPONSE", profile);
    el("liveStatus").textContent = "ERROR PROFIL/RESPONS";
    setLivePrimaryData(`Respons tabel utama tidak valid: ${error.message}`);
    appendLiveLog(error.message);
  }
}

function activateLiveProfile(profile, status) {
  state.liveProfile = profile;
  state.liveActive = false;
  state.liveLastResults = null;
  state.liveHudAuxiliary = [];
  state.liveHistory = [];
  state.liveAuxiliaryPollAt = 0;
  const target = profile.target ? `${profile.target} · ` : "";
  const source = profile.source ? ` · ${profile.source}` : "";
  const confirmation = profile.ownerConfirmation
    ? " · hasil capture dikonfirmasi pemilik untuk kendaraan ini saja"
    : "";
  el("liveProfileInfo").textContent =
    `${target}${profile.id} · ${profile.fields.length} sensor${profile.additionalTables.length ? ` · ${profile.additionalTables.length} tabel tambahan` : ""}${source}${confirmation}`;
  el("liveProfileStatus").textContent = status;
  el("liveStatus").textContent = "SIAP, BELUM DIMULAI";
  setLivePrimaryData("Belum ada respons tabel utama.");
  renderLiveResults(profile.fields.map(field => ({ field, status: "WAITING FOR DATA", value: null })));
  setLiveAuxiliaryData(profile.additionalTables.length
    ? "Tabel tambahan belum dibaca."
    : "Profil ini tidak memuat tabel tambahan.");
  updateDiagnosticControls();
}

async function loadCapturedLiveProfile() {
  if (!state.capturedK25G611Match) return false;
  try {
    const profile = validateLiveProfile(await fetchJson(JSON_PATHS.capturedLive));
    activateLiveProfile(profile, "ID K25G-611 cocok · capture khusus kendaraan");
    appendLiveLog("Profil live K25G dimuat otomatis setelah ID ECU cocok; polling sensor menunggu tombol Start Live.");
    return true;
  } catch (error) {
    el("liveProfileInfo").textContent = `Profil capture tidak dapat dimuat: ${error.message}`;
    el("liveProfileStatus").textContent = "PROFIL CAPTURE GAGAL";
    appendLiveLog(`Gagal memuat profil capture K25G: ${error.message}`);
    return false;
  }
}

async function runLiveLoop() {
  state.liveBusy = true;
  updateDiagnosticControls();
  try {
    while (state.liveActive && state.serial && state.klineReady) {
      const startedAt = performance.now();
      await pollLiveProfile();
      if (!state.liveActive || !state.liveProfile) break;
      const waitMs = Math.max(0, state.liveProfile.intervalMs - (performance.now() - startedAt));
      if (state.liveActive && waitMs) await delay(waitMs);
    }
  } finally {
    state.liveActive = false;
    state.liveBusy = false;
    renderHud(document, getHudLiveResults(), state.liveActive, state.liveHudAuxiliary);
    updateDiagnosticControls();
  }
}

function initLive() {
  if (el("loadCapturedProfile")) {
    el("loadCapturedProfile").addEventListener("click", loadCapturedLiveProfile);
  }
  el("startLive").addEventListener("click", () => {
    if (!state.liveProfile || !state.klineReady || state.liveBusy || state.operationBusy) return;
    state.liveLastResults = null;
    state.liveHudAuxiliary = [];
    state.liveHistory = [];
    state.liveAuxiliaryPollAt = 0;
    renderLiveResults(state.liveProfile.fields.map(field => ({
      field,
      status: "WAITING FOR DATA",
      value: null
    })));
    state.liveActive = true;
    el("liveStatus").textContent = "MEMULAI";
    renderHud(document, getHudLiveResults(), state.liveActive, state.liveHudAuxiliary);
    updateDiagnosticControls();
    runLiveLoop();
  });
  el("stopLive").addEventListener("click", () => {
    state.liveActive = false;
    el("liveStatus").textContent = "DIHENTIKAN";
    if (state.liveProfile && state.liveLastResults) markLiveValuesStale();
    renderHud(document, getHudLiveResults(), state.liveActive, state.liveHudAuxiliary);
    updateDiagnosticControls();
  });
  el("readDtcLive").addEventListener("click", readDtcFromEcu);
  el("exitLive").addEventListener("click", () => {
    document.querySelector('.nav-item[data-view="serial"]')?.click();
  });
  renderLiveResults([]);
}

function initHud() {
  el("readDtcHud").addEventListener("click", readDtcFromEcu);
  el("hudMirror").addEventListener("click", event => {
    const button = event.currentTarget;
    const mirrored = button.getAttribute("aria-pressed") !== "true";
    button.setAttribute("aria-pressed", String(mirrored));
    el("hudDisplay").classList.toggle("is-mirrored", mirrored);
  });
  el("hudOpenLive").addEventListener("click", () => {
    document.querySelector('.nav-item[data-view="live"]')?.click();
  });
  renderHud(document, getHudLiveResults(), state.liveActive, state.liveHudAuxiliary);
  renderHudDtc();
}

function appendSerialLog(direction, text) {
  const log = el("serialLog");
  const stamp = new Date().toLocaleTimeString("id-ID");
  log.textContent += `\n${stamp} ${direction} ${text}`;
  log.scrollTop = log.scrollHeight;
}

function updateDiagnosticControls() {
  const connected = Boolean(state.serial && state.klineReady);
  const targetMatched = state.capturedK25G611Match;
  const canReadDtc = targetMatched || Boolean(state.matchedEcuProfile);
  const busy = state.operationBusy || state.liveActive || state.liveBusy;
  el("connectSerial").disabled = Boolean(state.serial) || !el("readOnlyConfirm").checked || busy;
  el("disconnectSerial").disabled = !state.serial || busy;
  el("identifyHardware").disabled = !connected || busy;
  el("readDtcHardware").disabled = !connected || !canReadDtc || busy;
  if (el("readDtcPage")) el("readDtcPage").disabled = !connected || !canReadDtc || busy;
  if (el("readDtcLive")) el("readDtcLive").disabled = !connected || !targetMatched || busy;
  if (el("clearDtcHardware")) {
    el("clearDtcHardware").disabled = !connected || !targetMatched || busy ||
      !el("clearDtcConfirm").checked;
  }
  el("baud").disabled = Boolean(state.serial);
  if (el("startLive")) el("startLive").disabled =
    !connected || !targetMatched || !state.liveProfile || busy;
  if (el("readDtcHud")) el("readDtcHud").disabled =
    !connected || !targetMatched || busy;
  if (el("stopLive")) el("stopLive").disabled = !state.liveActive;
  if (el("autoConnectFtdi")) {
    el("autoConnectFtdi").disabled = (!el("readOnlyConfirm").checked && !state.autoFtdiEnabled) || busy;
  }
  if (el("autoFtdiConfirm")) el("autoFtdiConfirm").disabled = busy;
  if (el("loadCapturedProfile")) {
    el("loadCapturedProfile").disabled = !state.capturedK25G611Match || busy;
  }
}

function appendRxBytes(bytes) {
  appendSerialLog("RX", frameHex(Array.from(bytes)));
  const combined = new Uint8Array(state.rxBuffer.length + bytes.length);
  combined.set(state.rxBuffer);
  combined.set(bytes, state.rxBuffer.length);
  state.rxBuffer = combined;
  scanRxBuffer();
}

function scanRxBuffer() {
  const headers = new Set([0x02, 0x0e, 0x72, 0x7e, 0x7c, 0xfe, 0x7d, 0x7b]);
  while (state.rxBuffer.length) {
    const headerIndex = state.rxBuffer.findIndex(byte => headers.has(byte));
    if (headerIndex < 0) {
      state.rxBuffer = state.rxBuffer.slice(Math.max(0, state.rxBuffer.length - 1));
      return;
    }
    if (headerIndex > 0) state.rxBuffer = state.rxBuffer.slice(headerIndex);
    if (state.rxBuffer.length < 2) return;
    const length = state.rxBuffer[1];
    if (length < 4 || length > 0xfe) {
      state.rxBuffer = state.rxBuffer.slice(1);
      continue;
    }
    if (state.rxBuffer.length < length) return;
    const frame = Array.from(state.rxBuffer.slice(0, length));
    if (!isWellFormed(frame)) {
      appendSerialLog("INVALID", `Frame ditolak (length/checksum): ${frameHex(frame)}`);
      state.rxBuffer = state.rxBuffer.slice(1);
      continue;
    }
    state.rxBuffer = state.rxBuffer.slice(length);
    const pending = state.pendingResponse;
    if (pending && frameHex(frame) === frameHex(pending.request)) {
      appendSerialLog("ECHO", frameHex(frame));
      continue;
    }
    if (pending) {
      clearTimeout(pending.timer);
      state.pendingResponse = null;
      appendSerialLog("FRAME", `Valid ${frameHex(frame)}`);
      pending.resolve(frame);
    } else {
      appendSerialLog("FRAME", `Tidak diminta ${frameHex(frame)}`);
    }
  }
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function openSerialPort(baudRate) {
  if (!state.serial) throw new Error("Adapter belum dipilih.");
  await state.serial.open({
    baudRate,
    dataBits: 8,
    stopBits: 1,
    parity: "none",
    flowControl: "none"
  });
  state.activeBaud = baudRate;
  state.serialOpen = true;
}

async function closeSerialPort() {
  if (!state.serial || !state.serialOpen) return;
  await state.serial.close();
  state.serialOpen = false;
}

async function stopSerialReadLoop() {
  const wasActive = state.readLoopActive;
  state.readLoopActive = false;
  if (wasActive && state.reader) await state.reader.cancel();
  if (state.readLoopPromise) await state.readLoopPromise;
  state.reader = null;
  state.readLoopPromise = null;
}

function startSerialReadLoop() {
  if (!state.serialOpen || state.readLoopActive) return;
  state.readLoopActive = true;
  state.readLoopPromise = readSerialLoop();
}

async function wakeKline() {
  if (!state.serial) throw new Error("Adapter belum terbuka.");
  const restartReader = Boolean(state.readLoopActive || state.readLoopPromise || state.reader);
  if (restartReader) await stopSerialReadLoop();
  let breakSet = false;
  try {
    await state.serial.setSignals({ dataTerminalReady: true, requestToSend: true });
    await state.serial.setSignals({ break: true });
    breakSet = true;
    appendSerialLog("SYS", "K-Line BREAK LOW 70 ms");
    await delay(70);
    await state.serial.setSignals({ break: false });
    breakSet = false;
    appendSerialLog("SYS", "K-Line BREAK dilepas; tunggu HIGH 130 ms");
    await delay(130);
    await closeSerialPort();
    await openSerialPort(state.activeBaud);
    await state.serial.setSignals({ dataTerminalReady: true, requestToSend: true });
    appendSerialLog("SYS", "Port serial dibuka ulang setelah BREAK untuk memulihkan RX.");
    state.rxBuffer = new Uint8Array(0);
  } catch (error) {
    state.klineReady = false;
    if (breakSet) {
      try {
        await state.serial.setSignals({ break: false });
      } catch (releaseError) {
        appendSerialLog("ERROR", `Gagal melepas BREAK: ${releaseError.message}`);
      }
    }
    throw new Error(`Adapter/browser tidak dapat menghasilkan K-Line wake BREAK: ${error.message}`);
  } finally {
    if (restartReader && state.serial) startSerialReadLoop();
  }
}

async function transactKline(name, request, timeoutMs = 800, postWriteDelayMs = 0) {
  if (!state.serial || !state.klineReady) throw new Error("Sesi K-Line belum siap.");
  if (state.pendingResponse) throw new Error("Transaksi lain sedang berlangsung.");
  state.rxBuffer = new Uint8Array(0);
  const responsePromise = new Promise(resolve => {
    const pending = {
      request,
      resolve,
      timer: setTimeout(() => {
        if (state.pendingResponse === pending) state.pendingResponse = null;
        resolve(null);
      }, timeoutMs)
    };
    state.pendingResponse = pending;
  });

  appendSerialLog("TX", `${name}: ${frameHex(request)}`);
  const writer = state.serial.writable.getWriter();
  try {
    await writer.write(new Uint8Array(request));
  } catch (error) {
    const pending = state.pendingResponse;
    if (pending) {
      clearTimeout(pending.timer);
      state.pendingResponse = null;
      pending.resolve(null);
    }
    throw new Error(`Gagal TX ${name}: ${error.message}`);
  } finally {
    writer.releaseLock();
  }
  if (postWriteDelayMs > 0) await delay(postWriteDelayMs);
  const response = await responsePromise;
  if (!response) appendSerialLog("TIMEOUT", `${name}: tidak ada frame valid dalam ${timeoutMs} ms`);
  return response;
}

function setHardwareBusy(busy) {
  state.operationBusy = busy;
  updateDiagnosticControls();
}

function isFtdiPort(port) {
  const info = port.getInfo();
  return info.usbVendorId === FTDI_FILTER.usbVendorId &&
    info.usbProductId === FTDI_FILTER.usbProductId;
}

async function selectFtdiPort(authorizedOnly) {
  const ports = (await navigator.serial.getPorts()).filter(isFtdiPort);
  if (ports.length === 1) return ports[0];
  if (authorizedOnly) {
    el("autoFtdiStatus").textContent = ports.length
      ? "Pilih FTDI manual · lebih dari satu izin"
      : "FTDI belum diizinkan browser";
    el("hardwareResult").textContent = ports.length
      ? "Ada beberapa FTDI yang sudah diizinkan. Tekan Auto Connect FTDI + Scan ECU untuk memilih port."
      : "Belum ada FTDI yang pernah diizinkan. Tekan Auto Connect FTDI + Scan ECU dan pilih port di dialog browser.";
    return null;
  }
  return navigator.serial.requestPort({ filters: [FTDI_FILTER] });
}

async function connectSerial(options = {}) {
  const { autoFtdi = false, autoScan = false, authorizedOnly = false, port = null } = options;
  if (!el("readOnlyConfirm").checked || state.operationBusy || state.serial) return;
  if (!("serial" in navigator)) {
    const message = "Web Serial tidak tersedia. Gunakan Chrome/Edge melalui localhost atau HTTPS.";
    appendSerialLog("ERROR", message);
    el("serialStatus").textContent = "TIDAK DIDUKUNG";
    el("adapterBadge").textContent = "Web Serial tidak tersedia";
    el("hardwareResult").textContent = message;
    return;
  }
  setHardwareBusy(true);
  let autoScanReady = false;
  try {
    state.serial = port || (autoFtdi
      ? await selectFtdiPort(authorizedOnly)
      : await navigator.serial.requestPort());
    if (!state.serial) return;
    markHudDtcStale("Port baru dipilih; hasil DTC dari koneksi sebelumnya perlu diverifikasi ulang.");
    state.capturedK25G611Match = false;
    state.matchedEcuProfile = null;
    renderProfileMatch([], null, "Belum ada scan pada port ini");
    const baudRate = Number(el("baud").value);
    await openSerialPort(baudRate);
    const info = state.serial.getInfo();
    appendSerialLog("INFO", `Port serial terbuka; VID=${info.usbVendorId?.toString(16) || "?"} PID=${info.usbProductId?.toString(16) || "?"}, ${baudRate} baud 8N1`);
    await wakeKline();
    startSerialReadLoop();
    state.klineReady = true;
    el("serialStatus").textContent = "ADAPTER SIAP";
    el("adapterBadge").textContent = "Adapter terhubung";
    el("adapterBadge").className = "pill";
    el("hardwareResult").textContent = autoScan
      ? "FTDI terbuka. Deteksi ECU baca-saja dimulai otomatis..."
      : "Adapter terbuka dan wake pulse diminta. ECU belum teridentifikasi; tekan Scan ECU untuk mencari respons.";
    if (autoFtdi) el("autoFtdiStatus").textContent = "FTDI tersambung · deteksi ECU";
    appendSerialLog("INFO", "Wake pulse diminta; ECU belum dianggap merespons sampai ada frame valid.");
    updateDiagnosticControls();
    autoScanReady = autoScan;
  } catch (error) {
    appendSerialLog("ERROR", error.message);
    if (state.serial) await disconnectSerial();
    else updateDiagnosticControls();
    el("serialStatus").textContent = "GAGAL";
    el("hardwareResult").textContent = `Koneksi/inisialisasi gagal: ${error.message}`;
    if (autoFtdi) el("autoFtdiStatus").textContent = "Koneksi FTDI gagal";
  } finally {
    setHardwareBusy(false);
  }
  if (autoScanReady) await identifyHardware({ alreadyWoken: true });
}

async function autoConnectFtdi(options = {}) {
  if (!el("readOnlyConfirm").checked) {
    el("hardwareResult").textContent = "Centang persetujuan baca-saja sebelum menghubungkan FTDI dan menjalankan deteksi ECU.";
    return;
  }
  if (state.serial) {
    if (!state.klineReady) {
      el("hardwareResult").textContent = "Port serial sudah dipilih tetapi belum siap. Putuskan port lalu coba Auto Connect kembali.";
      return;
    }
    if (!isFtdiPort(state.serial)) {
      el("hardwareResult").textContent = "Port yang sedang terbuka bukan FTDI dengan VID 0403 / PID 6001. Gunakan Scan ECU atau tutup port lalu hubungkan FTDI.";
      return;
    }
    await identifyHardware();
    return;
  }
  await connectSerial({ autoFtdi: true, autoScan: true, ...options });
}

async function disconnectSerial() {
  state.capturedK25G611Match = false;
  state.matchedEcuProfile = null;
  renderProfileMatch([], null, "Koneksi terputus");
  state.liveActive = false;
  if (state.liveProfile && state.liveLastResults) markLiveValuesStale();
  markHudDtcStale("Koneksi terputus setelah pembacaan; hasil DTC lama perlu diverifikasi ulang.");
  if (el("liveStatus")) el("liveStatus").textContent = "KONEKSI TERPUTUS";
  state.klineReady = false;
  state.readLoopActive = false;
  if (state.pendingResponse) {
    clearTimeout(state.pendingResponse.timer);
    state.pendingResponse.resolve(null);
    state.pendingResponse = null;
  }
  if (state.reader) {
    try {
      await state.reader.cancel();
    } catch (error) {
      appendSerialLog("ERROR", `Gagal menghentikan RX: ${error.message}`);
    }
  }
  if (state.readLoopPromise) await state.readLoopPromise;
  let closeFailed = false;
  if (state.serial && state.serialOpen) {
    try {
      await closeSerialPort();
    } catch (error) {
      closeFailed = true;
      appendSerialLog("ERROR", `Gagal menutup port: ${error.message}`);
    }
  }
  state.serial = null;
  state.serialOpen = false;
  state.reader = null;
  state.readLoopPromise = null;
  el("serialStatus").textContent = closeFailed ? "ERROR" : "TERPUTUS";
  el("adapterBadge").textContent = closeFailed ? "Gagal menutup adapter" : "Adapter belum terhubung";
  el("adapterBadge").className = closeFailed ? "pill warn" : "pill warn";
  el("profileBadge").textContent = "Profil ECU belum diketahui";
  el("profileBadge").className = "pill";
  updateDiagnosticControls();
  if (!closeFailed) appendSerialLog("INFO", "Port ditutup");
}

async function readSerialLoop() {
  let reader;
  try {
    if (!state.serialOpen || !state.serial?.readable) {
      throw new Error("Serial RX tidak tersedia setelah membuka port.");
    }
    reader = state.serial.readable.getReader();
    state.reader = reader;
    while (state.readLoopActive) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value?.length) appendRxBytes(value);
    }
  } catch (error) {
    if (state.readLoopActive) appendSerialLog("ERROR", `RX berhenti: ${error.message}`);
  } finally {
    if (reader) {
      reader.releaseLock();
      if (state.reader === reader) state.reader = null;
    }
    if (state.readLoopActive) {
      state.readLoopActive = false;
      state.klineReady = false;
      state.liveActive = false;
      if (state.liveProfile && state.liveLastResults) markLiveValuesStale();
      el("serialStatus").textContent = "RX TERPUTUS";
      el("adapterBadge").textContent = "Koneksi serial terputus";
      el("adapterBadge").className = "pill warn";
      if (el("liveStatus")) el("liveStatus").textContent = "KONEKSI TERPUTUS";
      updateDiagnosticControls();
    }
  }
}

async function setSerialBaudRate(baudRate) {
  if (!state.serial) throw new Error("Adapter belum terbuka.");
  if (state.activeBaud === baudRate) return;
  state.klineReady = false;
  await stopSerialReadLoop();
  await closeSerialPort();
  await openSerialPort(baudRate);
  state.rxBuffer = new Uint8Array(0);
  await wakeKline();
  startSerialReadLoop();
  state.klineReady = true;
  updateDiagnosticControls();
  appendSerialLog("INFO", `Port dibuka ulang pada ${baudRate} baud; wake pulse selesai.`);
}

function canonicalizeIdentifierResponse(query, frame) {
  const payload = frame.slice(3, -1);
  const toHex = bytes => bytes.map(byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  const rawHex = toHex(payload);
  const result = {
    query,
    frame: frameHex(frame),
    payloadHex: rawHex,
    payloadAscii: null,
    canonicalId: null,
    candidates: [],
    method: "unparsed",
    protocolPrefixHex: null,
    trailingHex: null
  };
  if (!payload.length || payload.every(byte => byte === 0 || byte === 0xff)) {
    result.method = payload.length ? "padding-only" : "empty-payload";
    return result;
  }

  const ascii = payload.every(byte => byte >= 0x20 && byte <= 0x7e)
    ? new TextDecoder().decode(new Uint8Array(payload)).trim()
    : null;
  if (ascii) {
    result.payloadAscii = ascii;
    const tokens = [...new Set(ascii.toUpperCase().match(/(?<![0-9A-F])(?:[0-9A-F]{10}|[0-9A-F]{12})(?![0-9A-F])/g) || [])];
    if (/^(?:[0-9A-F]{10}|[0-9A-F]{12})$/.test(ascii.toUpperCase())) {
      result.canonicalId = ascii.toUpperCase();
      result.candidates = [result.canonicalId];
      result.method = "ascii-whole-payload";
      return result;
    }
    if (tokens.length === 1) {
      result.canonicalId = tokens[0];
      result.candidates = tokens;
      result.method = "ascii-token";
    } else if (tokens.length > 1) {
      result.candidates = tokens;
      result.method = "ambiguous-ascii";
    } else {
      result.method = "payload-ascii";
    }
    return result;
  }

  const candidates = [];
  const addCandidate = (startByte, byteLength, method) => {
    const bytes = payload.slice(startByte, startByte + byteLength);
    if (bytes.length !== byteLength || bytes.every(byte => byte === 0 || byte === 0xff)) return;
    const value = toHex(bytes);
    if (!/^(?:[0-9A-F]{10}|[0-9A-F]{12})$/.test(value)) return;
    if (!candidates.some(candidate => candidate.value === value &&
        candidate.startByte === startByte && candidate.byteLength === byteLength)) {
      candidates.push({ value, startByte, byteLength, method });
    }
  };

  if (query === "id.7200") {
    addCandidate(2, 5, "protocol-layout");
  }
  if (query === "id.7100") {
    addCandidate(1, 5, "vin-layout");
  }
  if (payload.length === 5 || payload.length === 6) {
    addCandidate(0, payload.length, "whole-payload");
  }
  for (const byteLength of [5, 6]) {
    if (payload.length > byteLength) {
      addCandidate(payload.length - byteLength, byteLength, "trailing-field");
      addCandidate(0, byteLength, "leading-field");
    }
  }

  result.candidates = candidates.map(candidate => candidate.value);
  const selected = candidates.find(candidate => candidate.method === "protocol-layout") ||
    candidates.find(candidate => candidate.method === "vin-layout") ||
    candidates.find(candidate => candidate.method === "whole-payload") ||
    (candidates.length === 1 ? candidates[0] : null);
  if (!selected && candidates.length > 1) result.method = "ambiguous-boundary";
  if (!selected) return result;
  result.canonicalId = selected.value;
  result.method = selected.method;
  result.protocolPrefixHex = selected.startByte
    ? toHex(payload.slice(0, selected.startByte))
    : null;
  const trailingStart = selected.startByte + selected.byteLength;
  result.trailingHex = trailingStart < payload.length
    ? toHex(payload.slice(trailingStart))
    : null;
  return result;
}

async function identifyAtBaud(baudRate) {
  await setSerialBaudRate(baudRate);
  const requests = [
    ["tester.present", [0xfe, 0x04, 0x72, 0x8c], 600, 10],
    ["id.7100", [0x72, 0x05, 0x71, 0x00, 0x18], 800, 10],
    ["id.7200", [0x72, 0x07, 0x72, 0x00, 0x00, 0x05, 0x10], 800, 10]
  ];
  const replies = [];
  for (const [name, request, timeout, postDelay] of requests) {
    const frame = await transactKline(name, request, timeout, postDelay);
    if (frame) replies.push({ name, frame });
  }
  return replies;
}

function renderProfileCatalog() {
  const query = el("ecuProfileSearch").value.trim().toLowerCase();
  const filtered = state.ecuProfiles.filter(profile =>
    [profile.label, profile.ecmId, profile.resourceName, String(profile.index)]
      .some(value => String(value || "").toLowerCase().includes(query))
  );
  const matchableCount = state.ecuProfiles.filter(profile => profile.ecmId !== "0").length;
  el("profileCatalogCount").textContent = `${state.ecuProfiles.length} profil`;
  el("profileCatalogStatus").textContent =
    `${filtered.length} dari ${state.ecuProfiles.length} profil ditampilkan · ${matchableCount} memiliki ID ECU`;
  el("profileCatalogResults").innerHTML = filtered.length ? `
    <table class="profile-catalog-table">
      <thead><tr><th scope="col">#</th><th scope="col">Label profil</th><th scope="col">ECM ID</th><th scope="col">Berkas referensi</th></tr></thead>
      <tbody>${filtered.map(profile => `
        <tr>
          <td>${profile.index}</td>
          <td>${escapeHtml(profile.label)}</td>
          <td><code>${profile.ecmId === "0" ? "—" : escapeHtml(profile.ecmId)}</code></td>
          <td>${escapeHtml(profile.resourceName || "—")}</td>
        </tr>
      `).join("")}</tbody>
    </table>
  ` : `<p class="empty">Tidak ada profil yang cocok dengan pencarian.</p>`;
}

function renderProfileMatch(matches = [], ecuId = null, status = "") {
  const name = el("profileMatchName");
  const details = el("profileMatchDetails");
  if (status) {
    name.textContent = status;
    details.textContent = "Baca DTC tersedia setelah ID cocok; Live Data memerlukan pemetaan sensor khusus model.";
    return;
  }
  if (matches.length > 1) {
    name.textContent = `${matches.length} profil memiliki ID ${ecuId}`;
    details.textContent = "Kecocokan ambigu; hanya ID ECU yang dapat ditampilkan, model tidak dipilih otomatis.";
    return;
  }
  if (matches.length === 1) {
    const profile = matches[0];
    name.textContent = profile.label;
    details.textContent =
      `ID ${profile.ecmId} cocok persis dengan profil #${profile.index} (${profile.resourceName || "tanpa nama file"}). Baca DTC hanya-baca dapat dicoba; Live Data memerlukan definisi sensor khusus model.`;
    return;
  }
  name.textContent = ecuId ? "Tidak ada kecocokan ID persis" : "ID profil belum tersedia";
  details.textContent = ecuId
    ? `ECU merespons dengan ID ${ecuId}, tetapi ID tersebut tidak ada pada katalog profil ECU.`
    : "Belum ada ID 0x72 00 yang dapat dicocokkan; respons ECU tetap dapat diperiksa di log.";
}

async function initProfileCatalog() {
  el("ecuProfileSearch").addEventListener("input", renderProfileCatalog);
  try {
    const data = await fetchJson(JSON_PATHS.ecuProfiles);
    state.ecuProfiles = window.ProletarTechEcuProfileCatalog.normalizeProfileCatalog(data);
    el("ecuProfileSearch").disabled = false;
    renderProfileCatalog();
  } catch (error) {
    el("profileCatalogCount").textContent = "Gagal dimuat";
    el("profileCatalogStatus").textContent = `Katalog profil gagal dimuat: ${error.message}`;
    el("profileCatalogResults").textContent = "Identifikasi ECU baca-saja tetap dapat berjalan tanpa katalog.";
    appendSerialLog("ERROR", `Katalog profil profil ECU gagal dimuat: ${error.message}`);
  }
}

async function identifyHardware(options = {}) {
  const { alreadyWoken = false } = options;
  if (!state.klineReady || state.operationBusy) return;
  markHudDtcStale("Signature ECU sedang diperiksa ulang; hasil DTC sebelumnya perlu diverifikasi ulang.");
  state.capturedK25G611Match = false;
  state.matchedEcuProfile = null;
  renderProfileMatch([], null, "Sedang membaca identitas ECU…");
  setHardwareBusy(true);
  el("profileBadge").textContent = "Memeriksa ID ECU";
  el("profileBadge").className = "pill warn";
  el("ecuIdResult").textContent = "Meminta ID ECU...";
  el("hardwareResult").textContent = "Mengirim request identifikasi ECU baca-saja melalui K-Line...";
  try {
    if (!alreadyWoken) await wakeKline();
    const replies = await identifyAtBaud(10400);
    if (!replies.length) {
      el("ecuIdResult").textContent = "Tidak ada respons pada request ID/VIN.";
      el("hardwareResult").textContent = "Tidak ada frame valid dari request identifikasi. Periksa kontak, ground, pin K-Line, dan adaptor; ini bukan bukti ECU rusak.";
      el("adapterBadge").textContent = "Adapter terhubung · ECU tidak merespons";
      el("adapterBadge").className = "pill warn";
      if (el("autoFtdiStatus")) el("autoFtdiStatus").textContent = "FTDI siap · ECU tidak merespons";
      el("profileBadge").textContent = "ECU tidak merespons";
      el("profileBadge").className = "pill warn";
      renderProfileMatch([], null, "ECU belum merespons");
      return;
    }
    const idReplies = replies.filter(item => item.name !== "tester.present");
    const identityResponses = idReplies.map(item => canonicalizeIdentifierResponse(item.name, item.frame));
    const candidates = [...new Set(identityResponses.flatMap(item => item.candidates))];
    const id7200Response = identityResponses.find(item =>
      item.query === "id.7200" && item.canonicalId
    );
    const profileMatches = window.ProletarTechEcuProfileCatalog.findProfilesByEcmId(
      state.ecuProfiles,
      id7200Response?.canonicalId
    );
    state.matchedEcuProfile = profileMatches.length === 1 ? profileMatches[0] : null;
    renderProfileMatch(profileMatches, id7200Response?.canonicalId || null);
    const canonicalEcuId = id7200Response?.canonicalId ||
      identityResponses.find(item => item.canonicalId)?.canonicalId || null;
    const vinIdentity = identityResponses.find(item => item.query === "id.7100");
    el("ecuIdResult").textContent = vinIdentity
      ? `${vinIdentity.canonicalId || "ID tidak terurai"} · ${vinIdentity.frame}`
      : "Respons ID/VIN tidak diterima";
    const capturedIdentityMatched = id7200Response?.canonicalId === K25G611_CAPTURED_ECU_ID;
    let capturedSignatureMatched = false;
    if (capturedIdentityMatched) {
      const signatureFrame = await transactKline(
        "probe.k25g611.table16",
        [0x72, 0x05, 0x71, 0x16, 0x02],
        800,
        10
      );
      if (signatureFrame) {
        replies.push({ name: "probe.k25g611.table16", frame: signatureFrame });
        capturedSignatureMatched = frameHex(signatureFrame) === "02 05 71 16 72";
      }
    }
    const capturedK25G611Match = capturedSignatureMatched || capturedIdentityMatched;
    state.capturedK25G611Match = capturedK25G611Match;
    if (capturedK25G611Match) await loadCapturedLiveProfile();
    el("adapterBadge").textContent = "ECU merespons";
    el("adapterBadge").className = "pill";
    el("profileBadge").textContent = capturedK25G611Match
      ? "Capture K25G-611 cocok"
      : state.matchedEcuProfile
      ? "Kandidat profil referensi cocok"
      : "Model belum teridentifikasi";
    el("profileBadge").className = capturedK25G611Match ? "pill" : "pill warn";
    if (el("autoFtdiStatus")) {
      el("autoFtdiStatus").textContent = capturedK25G611Match
        ? "FTDI tersambung · Scoopy FI K25G"
        : state.matchedEcuProfile
        ? `ECU merespons · kandidat ${state.matchedEcuProfile.label}`
        : "ECU merespons · belum ada profil referensi yang cocok";
    }
    el("hardwareResult").textContent = JSON.stringify({
      status: "ECU_RESPONDED",
      baudRate: state.activeBaud,
      canonicalEcuId,
      capturedK25G611Signature: capturedSignatureMatched,
      capturedK25G611Identity: capturedIdentityMatched,
      k25g611CaptureMatch: capturedK25G611Match,
      ecuProfileMatch: state.matchedEcuProfile ? {
        index: state.matchedEcuProfile.index,
        label: state.matchedEcuProfile.label,
        ecmId: state.matchedEcuProfile.ecmId,
        resourceName: state.matchedEcuProfile.resourceName
      } : null,
      ecuProfileMatchCount: profileMatches.length,
      idCandidatesHex: candidates,
      identityResponses,
      validResponses: replies.map(item => ({ query: item.name, frame: frameHex(item.frame) })),
      note: capturedIdentityMatched
        ? `ID ${K25G611_CAPTURED_ECU_ID} cocok dengan capture Scoopy FI 2015 K25G pengguna.`
        : capturedSignatureMatched
        ? "Signature cocok dengan capture K25G-611 pengguna; kecocokan belum diverifikasi pabrikan."
        : state.matchedEcuProfile
        ? `ID cocok persis dengan profil referensi "${state.matchedEcuProfile.label}"; baca DTC dapat dicoba, sedangkan Live Data belum memiliki pemetaan sensor khusus.`
        : canonicalEcuId
        ? `ECU merespons dengan ID ${canonicalEcuId}, tetapi tidak cocok dengan katalog profil.`
        : "ECU merespons, tetapi ID tidak cukup untuk menentukan profil."
    }, null, 2);
  } catch (error) {
    el("hardwareResult").textContent = `Identifikasi gagal: ${error.message}`;
    el("profileBadge").textContent = "Scan ECU gagal";
    el("profileBadge").className = "pill warn";
    renderProfileMatch([], null, "Scan identifikasi gagal");
    if (el("autoFtdiStatus")) el("autoFtdiStatus").textContent = "Deteksi ECU gagal";
  } finally {
    setHardwareBusy(false);
  }
}

function parseDtcResponseFrame(frame) {
  if (!isWellFormed(frame) || frame.length < 5 || frame[2] === 0x7f) return null;
  const dataStart = frame.length >= 6 ? 4 : 3;
  const payload = frame[2] === 0x03 ? frame.slice(3, -1) : frame.slice(dataStart, -1);
  const protocolHeaders = new Set([
    0x02, 0x04, 0x60, 0x71, 0x72, 0x74, 0x7f, 0x80, 0xb0, 0xc1, 0xc4, 0xff
  ]);
  const unique = dtcs => [...new Map(dtcs.map(dtc => [
    `${dtc.code}:${dtc.subCode}`,
    dtc
  ])).values()];
  const makeDtc = (code, subCode) => ({
    code,
    subCode,
    known: DTC_CATALOG[`${code}:${subCode}`] || null
  });

  if (!payload.length) return { dtcs: [], format: "empty-payload", payload };
  if (payload.length === 1 && payload[0] === 0) {
    return { dtcs: [], format: "count-prefixed", payload };
  }
  const count = payload[0];
  if (count >= 1 && count <= 10 && payload.length >= 1 + count * 2) {
    const pairs = [];
    let validCountedList = true;
    for (let index = 0; index < count; index++) {
      const code = payload[1 + index * 2];
      const subCode = payload[2 + index * 2];
      if (code < 1 || code > 99 || protocolHeaders.has(code)) {
        validCountedList = false;
        break;
      }
      pairs.push(makeDtc(code, subCode));
    }
    if (validCountedList && pairs.length) {
      return { dtcs: unique(pairs), format: "count-prefixed", payload };
    }
  }

  const pairs = [];
  for (let index = 0; index < payload.length;) {
    const code = payload[index];
    if (code === 0 || code === 0xff || protocolHeaders.has(code) || code < 1 || code > 99) {
      index++;
      continue;
    }
    const rawSubCode = payload[index + 1];
    const subCode = Number.isInteger(rawSubCode) && rawSubCode <= 15 ? rawSubCode : 0;
    pairs.push(makeDtc(code, subCode));
    index += 2;
  }
  return {
    dtcs: unique(pairs),
    format: count >= 1 && count <= 10 ? "pair-stream-fallback" : "pair-stream",
    payload
  };
}

async function queryBaselineDtcs() {
  const requests = [["dtc.read.7401", [0x72, 0x05, 0x74, 0x01, 0x14]]];
  const rejectedResponses = [];
  for (const [name, request] of requests) {
    const frame = await transactKline(name, request, 700);
    if (!frame) continue;
    if (frame[2] !== 0x74 || frame[3] !== 0x01) {
      rejectedResponses.push(`${name}: service/subcommand tidak cocok ${frameHex(frame)}`);
      continue;
    }
    const parsed = parseDtcResponseFrame(frame);
    if (!parsed) {
      rejectedResponses.push(`${name}: format DTC tidak dikenali ${frameHex(frame)}`);
      continue;
    }
    return { frame, queryName: name, parsed, rejectedResponses };
  }
  return { frame: null, queryName: "", parsed: null, rejectedResponses };
}

function renderDtcRead(result) {
  const { frame, queryName, parsed } = result;
  const dtcs = parsed.dtcs;
  if (state.capturedK25G611Match) {
    state.hudDtc = {
      status: "READ",
      dtcs,
      message: `Respons valid dari ${queryName}; hanya halaman current 0x74/01 yang dibaca.`
    };
    renderHudDtc();
  }
  el("dtcResult").innerHTML = dtcs.length
    ? dtcs.map(dtc => `<div class="dtc-item"><strong>${dtc.known ? escapeHtml(dtc.known[0]) : `Kode ECU ${dtc.code}.${dtc.subCode}`}</strong><span>${dtc.known ? escapeHtml(dtc.known[1]) : "Arti belum terverifikasi"}</span></div>`).join("")
    : `<p class="muted">Respons ECU valid dengan format ${escapeHtml(parsed.format)} dan tidak memuat pasangan DTC: ${frameHex(frame)}</p>`;
  el("dtcRequest").textContent = `Query berhasil: ${queryName}\nFormat: ${parsed.format}\nPayload: ${frameHex(parsed.payload)}\nRespons: ${frameHex(frame)}`;
  el("hardwareResult").textContent = `Respons DTC valid dari ${queryName}; ${dtcs.length} kode terurai.`;
}

function renderHudDtc() {
  const { status, dtcs, message } = state.hudDtc;
  const badge = el("hudDtcBadge");
  const headline = el("hudDtcHeadline");
  const results = el("hudDtcResults");
  const badgeStatus = status === "READ"
    ? dtcs.length ? "read-codes" : "read-empty"
    : status.toLowerCase();
  badge.dataset.status = badgeStatus;

  if (status === "READ") {
    headline.textContent = dtcs.length
      ? `${dtcs.length} kode pada respons`
      : "Respons halaman 01 tanpa kode";
    results.innerHTML = dtcs.length
      ? dtcs.map(dtc => `<div class="hud-dtc-code"><strong>${escapeHtml(`${dtc.code}.${dtc.subCode}`)}</strong><span>${escapeHtml(dtc.known?.[1] || "Arti belum terverifikasi")}</span></div>`).join("")
      : `<span>${escapeHtml(message)}</span>`;
    return;
  }

  headline.textContent = status === "READING"
    ? "Sedang membaca ECU"
    : status === "STALE"
      ? "Hasil lama · perlu baca ulang"
      : status === "ERROR"
        ? "Pembacaan belum valid"
        : "Belum dibaca";
  results.textContent = message || (status === "READING"
    ? "Menunggu respons DTC berstruktur valid."
    : status === "STALE"
      ? "Koneksi berubah setelah hasil DTC terakhir; hasil tersebut tidak lagi dianggap terkini."
      : "Jalankan pembacaan DTC untuk memperbarui status ECU.");
}

function markHudDtcStale(message) {
  if (state.hudDtc.status !== "READ") return;
  state.hudDtc = { status: "STALE", dtcs: state.hudDtc.dtcs, message };
  renderHudDtc();
}

async function readDtcFromEcu() {
  const canReadDtc = state.capturedK25G611Match || Boolean(state.matchedEcuProfile);
  if (!state.klineReady || state.operationBusy || !canReadDtc) {
    el("dtcResult").textContent = "Hubungkan, lalu Scan ECU dan cocokkan ID dengan profil referensi sebelum mencoba baca DTC.";
    return;
  }
  setHardwareBusy(true);
  if (state.capturedK25G611Match) {
    state.hudDtc = {
      status: "READING",
      dtcs: [],
      message: "Mengirim query current DTC 0x74/01."
    };
    renderHudDtc();
  }
  el("dtcRequest").textContent = "Request Honda K-Line: 72 05 74 01 14";
  el("dtcResult").textContent = "Membaca DTC dari ECU...";
  try {
    const result = await queryBaselineDtcs();
    if (!result.frame) {
      const message =
        `Tidak ada respons DTC berstruktur valid. Status bukan “DTC kosong”.${result.rejectedResponses.length ? `\n${result.rejectedResponses.join("\n")}` : ""} Lihat log RX/TX.`;
      if (state.capturedK25G611Match) {
        state.hudDtc = { status: "ERROR", dtcs: [], message };
        renderHudDtc();
      }
      el("dtcResult").textContent = message;
      return;
    }
    renderDtcRead(result);
  } catch (error) {
    el("dtcResult").textContent = `Pembacaan DTC gagal: ${error.message}`;
    if (state.capturedK25G611Match) {
      state.hudDtc = {
        status: "ERROR",
        dtcs: [],
        message: `Pembacaan DTC gagal: ${error.message}`
      };
      renderHudDtc();
    }
  } finally {
    setHardwareBusy(false);
  }
}

async function clearDtcsFromEcu() {
  if (!state.klineReady || state.operationBusy ||
      !state.capturedK25G611Match || !el("clearDtcConfirm").checked) return;
  setHardwareBusy(true);
  markHudDtcStale("DTC dapat berubah setelah perintah clear; hasil sebelumnya tidak lagi terkini.");
  el("clearDtcResult").textContent = "Mengirim request Clear DTC K25G-611...";
  try {
    const request = [0x72, 0x05, 0x60, 0x01, 0x28];
    const frame = await transactKline("dtc.clear.6001", request, 800);
    if (!frame || !isWellFormed(frame) || frame[2] !== 0x60 ||
        frame[3] !== 0x01 || frameHex(frame) !== "02 05 60 01 98") {
      el("clearDtcResult").textContent =
        `CLEAR TIDAK DIKONFIRMASI. Respons harus cocok dengan ACK contoh 02 05 60 01 98. DTC tidak dianggap terhapus.${frame ? `\nRespons: ${frameHex(frame)}` : "\nTidak ada respons ECU."}`;
      return;
    }

    el("clearDtcResult").textContent =
      `ACK valid: ${frameHex(frame)}\nMenunggu 250 ms lalu membaca ulang DTC...`;
    await delay(250);
    const reread = await queryBaselineDtcs();
    if (!reread.frame) {
      el("clearDtcResult").textContent =
        `CLEAR ACKNOWLEDGED, HASIL BELUM TERVERIFIKASI. Pembacaan ulang tidak valid; ini bukan bukti DTC telah hilang.${reread.rejectedResponses.length ? `\n${reread.rejectedResponses.join("\n")}` : ""}`;
      return;
    }
    renderDtcRead(reread);
    if (reread.parsed.dtcs.length === 0) {
      el("clearDtcResult").textContent =
        `CLEAR VERIFIED EMPTY. ECU memberi ACK dan pembacaan ulang ${reread.queryName} berstruktur valid serta kosong. Ini tidak membuktikan MIL padam; perbaiki penyebab kerusakan dan lakukan siklus kontak/uji jalan.`;
    } else {
      const codes = reread.parsed.dtcs.map(dtc => dtc.known?.[0] || `ECU ${dtc.code}.${dtc.subCode}`);
      el("clearDtcResult").textContent =
        `DTC MUNCUL KEMBALI SETELAH ACK CLEAR: ${codes.join(", ")}. Kemungkinan gangguan masih aktif; hasil bukan sukses.`;
    }
  } catch (error) {
    el("clearDtcResult").textContent = `Clear DTC gagal: ${error.message}`;
  } finally {
    el("clearDtcConfirm").checked = false;
    setHardwareBusy(false);
  }
}

function initSerial() {
  try {
    state.autoFtdiEnabled = localStorage.getItem(AUTO_FTDI_STORAGE_KEY) !== "false";
  } catch (error) {
    el("autoFtdiStatus").textContent = `Preferensi otomatis tidak dapat dibaca: ${error.message}`;
  }
  el("autoFtdiConfirm").checked = state.autoFtdiEnabled;
  el("readOnlyConfirm").checked = state.autoFtdiEnabled;
  if (state.autoFtdiEnabled) {
    el("autoFtdiStatus").textContent = "Auto-connect aktif · mencari FTDI yang diizinkan";
  }
  el("readOnlyConfirm").addEventListener("change", () => {
    updateDiagnosticControls();
    if (el("readOnlyConfirm").checked && state.autoFtdiEnabled && !state.serial) {
      autoConnectFtdi({ authorizedOnly: true });
    }
  });
  el("autoFtdiConfirm").addEventListener("change", () => {
    state.autoFtdiEnabled = el("autoFtdiConfirm").checked;
    let preferenceError = null;
    try {
      localStorage.setItem(AUTO_FTDI_STORAGE_KEY, String(state.autoFtdiEnabled));
    } catch (error) {
      preferenceError = error;
      state.autoFtdiEnabled = false;
      el("autoFtdiConfirm").checked = false;
      appendSerialLog("ERROR", `Preferensi auto-connect FTDI tidak dapat disimpan: ${error.message}`);
    }
    if (preferenceError) {
      el("autoFtdiStatus").textContent = `Preferensi otomatis gagal disimpan: ${preferenceError.message}`;
    } else if (state.autoFtdiEnabled) {
      el("readOnlyConfirm").checked = true;
      el("autoFtdiStatus").textContent = "Auto-connect dimulai";
    } else {
      el("autoFtdiStatus").textContent = "FTDI auto-connect tidak aktif";
    }
    updateDiagnosticControls();
    if (state.autoFtdiEnabled && !state.serial) {
      void autoConnectFtdi();
    }
  });
  el("connectSerial").addEventListener("click", () => connectSerial());
  el("autoConnectFtdi").addEventListener("click", () => autoConnectFtdi());
  el("disconnectSerial").addEventListener("click", disconnectSerial);
  el("identifyHardware").addEventListener("click", () => identifyHardware());
  el("readDtcHardware").addEventListener("click", readDtcFromEcu);
  el("clearLog").addEventListener("click", () => { el("serialLog").textContent = ""; });
  if ("serial" in navigator) {
    navigator.serial.addEventListener("connect", event => {
      if (state.autoFtdiEnabled && el("readOnlyConfirm").checked &&
          !state.serial && isFtdiPort(event.port)) {
        connectSerial({
          autoFtdi: true,
          autoScan: true,
          authorizedOnly: true,
          port: event.port
        });
      }
    });
  }
  updateDiagnosticControls();

}

async function init() {
  initNavigation();
  initSerial();
  await initProfileCatalog();
  initLive();
  initDtc();
  initHud();
  window.addEventListener("resize", drawLiveChart);
  if (state.autoFtdiEnabled) {
    await autoConnectFtdi({ authorizedOnly: true });
  }
}

init();
