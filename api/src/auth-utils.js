const {
    createHash,
    randomBytes,
    scrypt,
    timingSafeEqual
} = require('node:crypto');
const { promisify } = require('node:util');

const scryptAsync = promisify(scrypt);
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const LONGITUD_HASH = 64;

async function hashPassword(password) {
    const salt = randomBytes(16);
    const hash = await scryptAsync(password, salt, LONGITUD_HASH, SCRYPT_OPTIONS);
    return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

async function verificarPassword(password, encodedHash) {
    const [saltHex, hashHex] = encodedHash.split(':');
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    if (salt.length !== 16 || expected.length !== LONGITUD_HASH) return false;
    const actual = await scryptAsync(password, salt, expected.length, SCRYPT_OPTIONS);
    return timingSafeEqual(actual, expected);
}

function hashToken(token) {
    return createHash('sha256').update(token).digest('hex');
}

function generarTokenSesion() {
    return randomBytes(32).toString('base64url');
}

function normalizarUsuario(usuario) {
    return typeof usuario === 'string' ? usuario.trim().toLowerCase() : '';
}

function usuarioValido(usuario) {
    return /^[a-z0-9._-]{3,50}$/.test(usuario);
}

module.exports = {
    generarTokenSesion,
    hashPassword,
    hashToken,
    normalizarUsuario,
    usuarioValido,
    verificarPassword
};
