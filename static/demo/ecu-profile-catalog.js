(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.ProletarTechEcuProfileCatalog = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  const ECU_ID_PATTERN = /^(?:[0-9A-F]{10}|[0-9A-F]{12})$/;

  function normalizeProfileCatalog(data) {
    if (!data || typeof data !== "object" || Array.isArray(data) ||
        !Array.isArray(data.profiles) || data.count !== data.profiles.length) {
      throw new Error("Struktur katalog profil ECU tidak valid.");
    }

    return data.profiles.map((profile, position) => {
      if (!profile || typeof profile !== "object" || Array.isArray(profile) ||
          !Number.isInteger(profile.index) || typeof profile.label !== "string" ||
          typeof profile.ecmId !== "string") {
        throw new Error(`Profil ECU pada posisi ${position} tidak valid.`);
      }

      const ecmId = profile.ecmId.trim().toUpperCase();
      if (ecmId !== "0" && !ECU_ID_PATTERN.test(ecmId)) {
        throw new Error(`ID ECU profil pada posisi ${position} tidak valid.`);
      }

      return { ...profile, ecmId };
    });
  }

  function findProfilesByEcmId(profiles, ecmId) {
    const normalizedId = String(ecmId || "").trim().toUpperCase();
    if (!ECU_ID_PATTERN.test(normalizedId)) return [];
    return profiles.filter(profile => profile.ecmId === normalizedId);
  }

  return { normalizeProfileCatalog, findProfilesByEcmId };
});
