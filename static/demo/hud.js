(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.ProletarTechHud = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  const MAX_RPM = 10000;
  const SEGMENT_COUNT = 20;
  const VALUE_STATUSES = new Set(["VALID", "CONFIRMED", "CANDIDATE", "STALE"]);
  const STATUS_LABELS = {
    VALID: "Capture terverifikasi",
    CONFIRMED: "Dikonfirmasi pemilik · K25G ini",
    CANDIDATE: "Kandidat · belum diverifikasi",
    STALE: "Data terakhir · tidak aktual",
    UNAVAILABLE: "Tidak tersedia · ECU memberi 0xFF",
    "WAITING FOR DATA": "Menunggu data live",
    "NOT RESPONDING": "Tidak ada respons",
    "INVALID RESPONSE": "Respons tidak valid",
    UNSUPPORTED: "Tabel tidak didukung ECU"
  };

  function findResult(results, sensors) {
    return results.find(result => sensors.includes(result?.field?.sensor)) || null;
  }

  function formatNumber(value, precision) {
    return new Intl.NumberFormat("id-ID", {
      minimumFractionDigits: precision,
      maximumFractionDigits: precision
    }).format(value);
  }

  function makeMetric(results, sensors, precision, live, formatter) {
    const result = findResult(results, sensors);
    const rawStatus = result?.status || "WAITING FOR DATA";
    const hasValue = VALUE_STATUSES.has(rawStatus) && Number.isFinite(result?.value);
    const stale = rawStatus === "STALE" || (!live && hasValue);
    const status = stale ? "STALE" : rawStatus;
    const sourceStatus = result?.previousStatus || rawStatus;

    return {
      result,
      status,
      sourceStatus,
      value: hasValue ? result.value : null,
      text: hasValue
        ? formatter ? formatter(result.value) : formatNumber(result.value, precision)
        : "—",
      evidence: stale && sourceStatus !== "STALE"
        ? `Data terakhir · ${STATUS_LABELS[sourceStatus] || sourceStatus}`
        : STATUS_LABELS[status] || status
    };
  }

  function makeCandidateMetric(results, sensor, precision, live) {
    const result = findResult(results, [sensor]);
    if (!result || !VALUE_STATUSES.has(result.status) || !Number.isFinite(result.value)) {
      return makeMetric(results, [sensor], precision, live);
    }
    const candidate = {
      ...result,
      status: result.status === "STALE" ? "STALE" : "CANDIDATE",
      previousStatus: result.status === "STALE"
        ? result.previousStatus || "CANDIDATE"
        : "CANDIDATE"
    };
    return makeMetric([candidate], [sensor], precision, live);
  }

  function buildHudModel(results, live, auxiliaryResults = []) {
    const safeResults = Array.isArray(results) ? results : [];
    const safeAuxiliaryResults = Array.isArray(auxiliaryResults) ? auxiliaryResults : [];
    const metrics = {
      rpm: makeMetric(safeResults, ["rpm"], 0, live),
      ect: makeMetric(safeResults, ["ect_temp_ref"], 1, live),
      battery: makeMetric(safeResults, ["battery_voltage"], 1, live),
      ignition: makeMetric(safeResults, ["ignition_advance_ref"], 1, live),
      tps: makeMetric(safeResults, ["tps_capture_scale"], 1, live),
      injector: makeMetric(safeResults, ["injector_duration_ref"], 2, live),
      speed: makeMetric(safeResults, ["speed_kmh_ref"], 0, live),
      mode: makeMetric(
        safeResults,
        ["byte14_raw"],
        0,
        live,
        value => `0x${Math.round(value).toString(16).toUpperCase().padStart(2, "0")}`
      ),
      o2Voltage: makeCandidateMetric(safeAuxiliaryResults, "o2_sensor_voltage_ref", 2, live),
      stft: makeCandidateMetric(safeAuxiliaryResults, "o2_stft_ref", 3, live),
      heaterVoltage: makeCandidateMetric(safeAuxiliaryResults, "o2_heater_voltage_ref", 2, live)
    };
    const rpm = metrics.rpm.value;
    const injector = metrics.injector.value;
    const canEstimateDuty = rpm != null && injector != null &&
      ["VALID", "CONFIRMED"].includes(metrics.rpm.sourceStatus) &&
      ["VALID", "CONFIRMED"].includes(metrics.injector.sourceStatus);
    const duty = canEstimateDuty ? injector * rpm / 1200 : null;
    const dutyStale = metrics.rpm.status === "STALE" || metrics.injector.status === "STALE";
    const activeSegments = rpm == null
      ? 0
      : Math.round(Math.max(0, Math.min(1, rpm / MAX_RPM)) * SEGMENT_COUNT);
    const hasLiveData = safeResults.some(result =>
      VALUE_STATUSES.has(result?.status) && Number.isFinite(result.value));
    const hasStaleMainValue = [
      metrics.rpm, metrics.ect, metrics.battery, metrics.ignition,
      metrics.tps, metrics.injector, metrics.speed
    ].some(metric => metric.status === "STALE");
    const hasStaleAuxiliaryValue = [
      metrics.o2Voltage, metrics.stft, metrics.heaterVoltage
    ].some(metric => metric.status === "STALE");
    let liveState;
    if (live && hasStaleMainValue) {
      liveState = "Polling aktif · menunggu respons ECU; data utama terakhir tidak aktual";
    } else if (live && hasStaleAuxiliaryValue) {
      liveState = "Polling live · tabel tambahan 0x20 belum diperbarui";
    } else if (live && hasLiveData) {
      liveState = "Polling live · nilai dari ECU";
    } else if (live && safeResults.length) {
      liveState = "Polling live · menunggu nilai sensor yang dapat ditampilkan";
    } else if (live) {
      liveState = "Polling live · menunggu profil";
    } else if (hasLiveData) {
      liveState = "Live berhenti · menampilkan data terakhir";
    } else if (safeResults.length) {
      liveState = "Profil dimuat · belum ada sampel valid";
    } else {
      liveState = "Menunggu profil dan data live";
    }

    return {
      metrics,
      duty: duty == null ? "—" : formatNumber(duty, 1),
      dutyEvidence: duty == null
        ? "Perlu RPM dan durasi injektor terverifikasi"
        : dutyStale
          ? "Estimasi dari data terakhir · tidak aktual"
          : live
            ? "Estimasi · asumsi 1 injeksi per 2 putaran"
            : "Estimasi data terakhir · bukan nilai aktual",
      dutyValue: duty,
      dutyStatus: duty == null ? "waiting-for-data" : dutyStale ? "stale" : "estimate",
      activeSegments,
      rpmProgress: rpm == null ? 0 : Math.max(0, Math.min(MAX_RPM, rpm)),
      liveState,
      live: Boolean(live),
      hasLiveData
    };
  }

  function renderHud(document, results, live, auxiliaryResults = []) {
    const model = buildHudModel(results, live, auxiliaryResults);
    const metricTargets = {
      rpm: "hudRpm",
      ect: "hudEct",
      battery: "hudBattery",
      ignition: "hudIgnition",
      tps: "hudTps",
      injector: "hudInjector",
      speed: "hudSpeed",
      mode: "hudMode",
      o2Voltage: "hudO2",
      stft: "hudStft",
      heaterVoltage: "hudHeater"
    };

    Object.entries(metricTargets).forEach(([key, target]) => {
      const metric = model.metrics[key];
      const value = document.getElementById(target);
      const status = document.getElementById(`${target}Status`);
      const card = document.getElementById(`${target}Card`);
      if (value) value.textContent = metric.text;
      if (status) status.textContent = metric.evidence;
      if (card) card.dataset.status = metric.status.toLowerCase().replaceAll(" ", "-");
    });

    const duty = document.getElementById("hudDuty");
    const dutyStatus = document.getElementById("hudDutyStatus");
    const dutyCard = document.getElementById("hudDutyCard");
    if (duty) duty.textContent = model.duty;
    if (dutyStatus) dutyStatus.textContent = model.dutyEvidence;
    if (dutyCard) dutyCard.dataset.status = model.dutyStatus;

    const state = document.getElementById("hudLiveState");
    if (state) {
      state.textContent = model.liveState;
      state.dataset.state = model.live ? "live" : model.hasLiveData ? "stale" : "waiting";
    }

    const bar = document.getElementById("hudShiftBar");
    if (bar) {
      const segments = Array.from(bar.children);
      segments.forEach((segment, index) => {
        segment.classList.toggle("is-active", index < model.activeSegments);
      });
      bar.setAttribute("aria-valuenow", String(Math.round(model.rpmProgress)));
      bar.setAttribute("aria-valuetext", model.metrics.rpm.value == null
        ? "Belum ada data RPM"
        : `${model.metrics.rpm.text} rpm`);
    }

    const gauge = document.getElementById("hudRpmGauge");
    if (gauge) {
      gauge.dataset.status = model.metrics.rpm.status.toLowerCase().replaceAll(" ", "-");
      gauge.setAttribute("aria-valuenow", String(Math.round(model.rpmProgress)));
      gauge.setAttribute("aria-valuetext", model.metrics.rpm.value == null
        ? "Belum ada data RPM"
        : `${model.metrics.rpm.text} rpm`);
    }
    const arc = document.getElementById("hudRpmArc");
    if (arc) {
      const circumference = 2 * Math.PI * 88;
      arc.style.strokeDashoffset = String(
        circumference * (1 - model.rpmProgress / MAX_RPM)
      );
    }
    return model;
  }

  return { buildHudModel, renderHud };
});
