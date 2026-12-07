/** Never store a raw IP address. A salted hash is enough to tell "same device/network" apart. */
const { sha256, getSecret } = require("./crypto");

const day = () => new Date().toISOString().slice(0, 10);
/** Daily salt: hashes cannot be linked across days, nor reversed by trying every IPv4 address without the server secret. */
const hashIp = (ip) => sha256(`${getSecret()}|${day()}|${ip || ""}`).slice(0, 16);
const cleanUa = (ua) => String(ua || "").replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 160);

module.exports = { hashIp, cleanUa };
