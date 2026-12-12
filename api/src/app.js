// API REST de SIET.

const express = require('express');
const cors = require('cors');
const { rateLimit } = require('express-rate-limit');

const db = require('./db');
const { validarEquipo, validarMantenimiento } = require('./validaciones');
const {
    generarTokenSesion,
    hashPassword,
    hashToken,
    normalizarUsuario,
    usuarioValido,
    verificarPassword
} = require('./auth-utils');

const app = express();

const SQLITE_CONSTRAINT_UNIQUE = 2067;
const COOKIE_SESION = 'siet_sesion';
const DURACION_SESION_MS = 8 * 60 * 60 * 1000;
const corsOrigins = (
    process.env.CORS_ORIGINS ??
    'http://localhost:4200,https://siet-web-adrian.onrender.com'
)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
const trustedProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);

if (!Number.isSafeInteger(trustedProxyHops) || trustedProxyHops < 0) {
    throw new Error('TRUST_PROXY_HOPS debe ser un entero no negativo.');
}

app.set('trust proxy', trustedProxyHops);

app.use(cors({
    origin: corsOrigins,
    credentials: true
}));

app.use(express.json());

const inicializacionAuth = (async () => {
    const username = normalizarUsuario(process.env.ADMIN_USERNAME);
    const password = process.env.ADMIN_PASSWORD ?? '';
    let passwordHash = null;
    if (password) {
        if (password.length < 12 || password.length > 128) {
            throw new Error('ADMIN_PASSWORD debe tener entre 12 y 128 caracteres.');
        }
        passwordHash = await hashPassword(password);
    }
    await db.inicializarAdministrador(usuarioValido(username) ? username : '', passwordHash);
})().then(() => true).catch(error => {
    console.error('SIET: inicialización de autenticación', error);
    return false;
});

app.use(async (_req, res, next) => {
    if (!await inicializacionAuth) {
        return res.status(503).json({
            errores: ['Configura ADMIN_USERNAME y ADMIN_PASSWORD para habilitar el acceso.']
        });
    }
    next();
});

const opcionesCookie = (maxAge) => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    path: '/api',
    ...(maxAge === undefined ? {} : { maxAge })
});

const leerCookie = (req, nombre) => {
    const prefijo = `${nombre}=`;
    const cookie = (req.headers.cookie ?? '')
        .split(';')
        .map(valor => valor.trim())
        .find(valor => valor.startsWith(prefijo));
    return cookie?.slice(prefijo.length) ?? '';
};

const usuarioPublico = ({ id, username, nombre, rol }) => ({ id, username, nombre, rol });

const limitarLogin = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { errores: ['Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.'] }
});

const autenticar = async (req, res, next) => {
    const token = leerCookie(req, COOKIE_SESION);
    if (!token) {
        return res.status(401).json({ errores: ['Inicia sesión para continuar.'] });
    }
    const usuario = await db.obtenerUsuarioDeSesion(hashToken(token));
    if (!usuario) {
        res.clearCookie(COOKIE_SESION, opcionesCookie());
        return res.status(401).json({ errores: ['La sesión expiró. Inicia sesión nuevamente.'] });
    }
    req.auth = usuario;
    req.tokenSesionHash = hashToken(token);
    next();
};

const exigirAdministrador = (req, res, next) => {
    if (req.auth.rol !== 'ADMIN') {
        return res.status(403).json({ errores: ['Se requiere una cuenta administradora.'] });
    }
    next();
};

app.post('/api/auth/login', limitarLogin, async (req, res, next) => {
    try {
        const username = normalizarUsuario(req.body?.username);
        const password = req.body?.password;
        if (!usuarioValido(username) || typeof password !== 'string' ||
            password.length < 1 || password.length > 128) {
            return res.status(401).json({ errores: ['Usuario o contraseña incorrectos.'] });
        }

        const usuario = await db.buscarUsuarioPorNombre(username);
        const valida = usuario
            ? await verificarPassword(password, usuario.password_hash)
            : (await hashPassword(password), false);
        if (!usuario || !valida) {
            return res.status(401).json({ errores: ['Usuario o contraseña incorrectos.'] });
        }

        const token = generarTokenSesion();
        const expira = new Date(Date.now() + DURACION_SESION_MS);
        await db.crearSesion(usuario.id, hashToken(token), expira.toISOString());
        res.cookie(COOKIE_SESION, token, opcionesCookie(DURACION_SESION_MS));
        res.json(usuarioPublico(usuario));
    } catch (error) {
        next(error);
    }
});

app.get('/api/auth/me', autenticar, (req, res) => {
    res.json(usuarioPublico(req.auth));
});

app.post('/api/auth/logout', autenticar, async (req, res, next) => {
    try {
        await db.eliminarSesion(req.tokenSesionHash);
        res.clearCookie(COOKIE_SESION, opcionesCookie());
        res.status(204).end();
    } catch (error) {
        next(error);
    }
});

app.get('/api/auth/usuarios', autenticar, exigirAdministrador, async (_req, res, next) => {
    try {
        res.json(await db.listarUsuarios());
    } catch (error) {
        next(error);
    }
});

app.post('/api/auth/usuarios', autenticar, exigirAdministrador, async (req, res, next) => {
    try {
        const username = normalizarUsuario(req.body?.username);
        const nombre = typeof req.body?.nombre === 'string' ? req.body.nombre.trim() : '';
        const password = req.body?.password;
        const errores = [];
        if (!usuarioValido(username)) {
            errores.push('El usuario debe tener de 3 a 50 caracteres: letras, números, punto, guion o guion bajo.');
        }
        if (nombre.length < 2 || nombre.length > 100) {
            errores.push('El nombre debe tener entre 2 y 100 caracteres.');
        }
        if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
            errores.push('La contraseña debe tener entre 12 y 128 caracteres.');
        }
        if (errores.length) return res.status(400).json({ errores });

        const passwordHash = await hashPassword(password);
        const id = await db.crearUsuario({ username, nombre, passwordHash });
        res.status(201).json({ id, username, nombre, rol: 'USUARIO' });
    } catch (error) {
        if (error.usuarioDuplicado || error.errcode === SQLITE_CONSTRAINT_UNIQUE || error.code === '23505') {
            return res.status(409).json({ errores: ['Ese nombre de usuario ya está registrado.'] });
        }
        next(error);
    }
});

app.get('/api/public/informes/:id', async (req, res, next) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({
            errores: ['El identificador del equipo no es válido.']
        });
    }

    try {
        const equipo = await db.obtener(id);
        if (!equipo) {
            return res.status(404).json({
                errores: ['Equipo no encontrado.']
            });
        }

        const mantenimientos = await db.listarMantenimientos(id);
        res.set('Cache-Control', 'no-store');
        res.json({ equipo, mantenimientos });
    } catch (error) {
        next(error);
    }
});

app.use('/api', autenticar);

// Validar los identificadores recibidos por la URL.
app.param('id', (req, res, next, valor) => {
    const id = Number(valor);

    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({
            errores: ['El identificador del equipo no es válido.']
        });
    }

    req.equipoId = id;
    next();
});

// Consultar todos los equipos.
app.get('/api/equipos', async (_req, res) => {
    res.json(await db.listar());
});

// Consultar el historial de movimientos registrados.
app.get('/api/auditoria', async (_req, res) => {
    res.json(await db.listarAuditoria());
});

// Consultar un equipo.
app.get('/api/equipos/:id', async (req, res) => {
    const equipo = await db.obtener(req.equipoId);

    if (!equipo) {
        return res.status(404).json({
            errores: ['Equipo no encontrado.']
        });
    }

    res.json(equipo);
});

// Registrar un equipo.
app.post('/api/equipos', async (req, res) => {
    const { valido, errores, datos } = validarEquipo(req.body);

    if (!valido) {
        return res.status(400).json({ errores });
    }

    const id = await db.agregar(datos, req.ip, req.auth.id);

    res
        .status(201)
        .location(`/api/equipos/${id}`)
        .json(await db.obtener(id));
});

// Actualizar todos los campos de un equipo.
app.put('/api/equipos/:id', async (req, res) => {
    const { valido, errores, datos } = validarEquipo(req.body);

    if (!valido) {
        return res.status(400).json({ errores });
    }

    const cambios = await db.actualizar(req.equipoId, datos, req.ip, req.auth.id);

    if (cambios === 0) {
        return res.status(404).json({
            errores: ['Equipo no encontrado.']
        });
    }

    res.json(await db.obtener(req.equipoId));
});

// Consultar la bitácora de mantenimiento de un equipo.
app.get('/api/equipos/:id/mantenimientos', async (req, res) => {
    const equipo = await db.obtener(req.equipoId);
    if (!equipo) {
        return res.status(404).json({
            errores: ['Equipo no encontrado.']
        });
    }

    res.json(await db.listarMantenimientos(req.equipoId));
});

// Registrar una entrada en la bitácora de mantenimiento.
app.post('/api/equipos/:id/mantenimientos', async (req, res) => {
    const equipo = await db.obtener(req.equipoId);
    if (!equipo) {
        return res.status(404).json({
            errores: ['Equipo no encontrado.']
        });
    }

    const { valido, errores, datos } = validarMantenimiento(req.body);
    if (!valido) {
        return res.status(400).json({ errores });
    }

    const mantenimiento = await db.agregarMantenimiento(
        req.equipoId,
        datos,
        req.ip,
        req.auth.id
    );
    res
        .status(201)
        .location(`/api/equipos/${req.equipoId}/mantenimientos/${mantenimiento.id}`)
        .json(mantenimiento);
});

// Eliminar un equipo.
app.delete('/api/equipos/:id', async (req, res) => {
    const eliminados = await db.eliminar(req.equipoId, req.ip, req.auth.id);

    if (eliminados === 0) {
        return res.status(404).json({
            errores: ['Equipo no encontrado.']
        });
    }

    res.status(204).end();
});

// Responder cuando la ruta solicitada no existe.
app.use((_req, res) => {
    res.status(404).json({
        errores: ['La ruta solicitada no existe.']
    });
});

// Manejar errores sin mostrar detalles técnicos al usuario.
app.use((error, _req, res, _next) => {
    if (
        error.duplicado ||
        error.errcode === SQLITE_CONSTRAINT_UNIQUE ||
        error.code === '23505'
    ) {
        return res.status(409).json({
            errores: [
                'El código o nombre ingresado ya está registrado. ' +
                'Revisa los datos e inténtalo nuevamente.'
            ]
        });
    }

    if (error.type === 'entity.parse.failed') {
        return res.status(400).json({
            errores: ['El cuerpo de la solicitud no contiene un JSON válido.']
        });
    }

    console.error('Error en la API de SIET:', error);

    res.status(500).json({
        errores: ['No se pudo completar la operación. Inténtalo nuevamente.']
    });
});

module.exports = app;