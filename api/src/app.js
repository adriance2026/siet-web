// API REST de SIET.

const express = require('express');
const cors = require('cors');

const db = require('./db');
const { validarEquipo, validarMantenimiento } = require('./validaciones');

const app = express();

const SQLITE_CONSTRAINT_UNIQUE = 2067;
const corsOrigins = (
    process.env.CORS_ORIGINS ??
    'http://localhost:4200,https://siet-web-adrian.onrender.com'
)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

app.use(cors({
    origin: corsOrigins
}));

app.use(express.json());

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

    const id = await db.agregar(datos);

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

    const cambios = await db.actualizar(req.equipoId, datos);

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

    const mantenimiento = await db.agregarMantenimiento(req.equipoId, datos);
    res
        .status(201)
        .location(`/api/equipos/${req.equipoId}/mantenimientos/${mantenimiento.id}`)
        .json(mantenimiento);
});

// Eliminar un equipo.
app.delete('/api/equipos/:id', async (req, res) => {
    const eliminados = await db.eliminar(req.equipoId);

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