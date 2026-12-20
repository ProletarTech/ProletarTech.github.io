(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.ProletarTechLiveDecoder = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  const CAPTURE_VERIFIED = "CAPTURE_VERIFIED";
  const OWNER_CONFIRMED = "OWNER_CONFIRMED";

  function decodeLivePayload(payload, profile) {
    return profile.fields.map(field => {
      const length = field.length ?? 1;
      const alternateOffsets = field.alternateOffsets || [];
      const unavailableWhen = field.unavailableWhen;
      if (unavailableWhen &&
          unavailableWhen.values.includes(payload[unavailableWhen.offset])) {
        return {
          field,
          status: "UNAVAILABLE",
          reason: `ECU returned 0x${payload[unavailableWhen.offset].toString(16).padStart(2, "0").toUpperCase()}`
        };
      }

      let offset = field.offset;
      if (alternateOffsets.length && length === 1 && payload[offset] === 0xff) {
        offset = alternateOffsets.find(candidate => payload[candidate] !== 0xff);
      }
      if (!Number.isInteger(offset) || offset + length > payload.length) {
        return { field, status: "NOT RESPONDING" };
      }

      let raw = 0;
      for (let index = 0; index < length; index++) {
        const byteIndex = offset + (field.endian === "LITTLE" ? length - 1 - index : index);
        raw = raw * 256 + payload[byteIndex];
      }
      if (field.signed) {
        const sign = 2 ** (length * 8 - 1);
        if (raw >= sign) raw -= 2 ** (length * 8);
      }
      const value = raw * (field.scale ?? 1) + (field.bias ?? 0);
      if (!Number.isFinite(value) || value < field.validMin || value > field.validMax) {
        return { field, status: "INVALID RESPONSE" };
      }

      const status = field.evidence === CAPTURE_VERIFIED
        ? "VALID"
        : field.evidence === OWNER_CONFIRMED
          ? "CONFIRMED"
          : "CANDIDATE";
      return {
        field,
        status,
        value
      };
    });
  }

  return { decodeLivePayload };
});
