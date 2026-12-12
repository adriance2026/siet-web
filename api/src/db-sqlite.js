// Acceso a datos con SQLite integrado en Node.js.
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const archivo =
    process.env.DB_ARCHIVO ??
    path.join(__dirname, '..', 'siet.db');

const db = new DatabaseSync(archivo);

db.exec(`
  CREATE TABLE IF NOT EXISTS equipos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL COLLATE NOCASE UNIQUE
      CHECK (length(trim(codigo)) BETWEEN 2 AND 30),
    nombre TEXT NOT NULL COLLATE NOCASE UNIQUE
      CHECK (length(trim(nombre)) BETWEEN 2 AND 100),
    categoria TEXT NOT NULL
      CHECK (categoria IN (
        'Computadora',
        'Impresora',
        'Proyector',
        'Router',
        'Otro'
      )),
    estado TEXT NOT NULL
      CHECK (estado IN ('Disponible', 'Asignado', 'Mantenimiento')),
    ubicacion TEXT NOT NULL
      CHECK (length(trim(ubicacion)) BETWEEN 2 AND 100),
    responsable TEXT
      CHECK (
        responsable IS NULL
        OR length(trim(responsable)) BETWEEN 2 AND 100
      ),
    observaciones TEXT
      CHECK (observaciones IS NULL OR length(observaciones) <= 1000)
  );
  CREATE TABLE IF NOT EXISTS mantenimientos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    equipo_id INTEGER NOT NULL,
    fecha TEXT NOT NULL,
    tipo TEXT NOT NULL
      CHECK (tipo IN ('Preventivo', 'Correctivo', 'Diagnóstico', 'Actualización')),
    descripcion TEXT NOT NULL
      CHECK (length(trim(descripcion)) BETWEEN 5 AND 1000),
    tecnico TEXT NOT NULL
      CHECK (length(trim(tecnico)) BETWEEN 2 AND 100),
    resultado TEXT NOT NULL
      CHECK (resultado IN ('Operativo', 'Pendiente', 'Fuera de servicio')),
    FOREIGN KEY (equipo_id) REFERENCES equipos(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS mantenimientos_equipo_fecha
    ON mantenimientos(equipo_id, fecha DESC, id DESC);
  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    nombre TEXT NOT NULL,
    rol TEXT NOT NULL CHECK (rol IN ('ADMIN', 'USUARIO')),
    password_hash TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    fecha_creacion TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sesiones (
    token_hash TEXT PRIMARY KEY,
    usuario_id INTEGER NOT NULL,
    expira_en TEXT NOT NULL,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS sesiones_expiracion
    ON sesiones(expira_en);
  CREATE TABLE IF NOT EXISTS auditoria (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    accion TEXT NOT NULL
      CHECK (accion IN ('CREAR', 'ACTUALIZAR', 'ELIMINAR')),
    entidad TEXT NOT NULL
      CHECK (entidad IN ('EQUIPO', 'MANTENIMIENTO')),
    entidad_id INTEGER,
    equipo_id INTEGER,
    usuario_id INTEGER,
    detalle TEXT NOT NULL,
    fecha TEXT NOT NULL,
    ip TEXT
  );
  CREATE INDEX IF NOT EXISTS auditoria_fecha
    ON auditoria(fecha DESC, id DESC);
`);

if (!db.prepare('PRAGMA table_info(auditoria)').all().some(columna => columna.name === 'ip')) {
    db.exec('ALTER TABLE auditoria ADD COLUMN ip TEXT');
}
if (!db.prepare('PRAGMA table_info(auditoria)').all().some(columna => columna.name === 'usuario_id')) {
    db.exec('ALTER TABLE auditoria ADD COLUMN usuario_id INTEGER');
}

const registrarAuditoria = (accion, entidad, entidadId, equipoId, detalle, ip, usuarioId) =>
    db.prepare(`
        INSERT INTO auditoria (
          accion, entidad, entidad_id, equipo_id, usuario_id, detalle, fecha, ip
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        accion,
        entidad,
        entidadId ?? null,
        equipoId ?? null,
        usuarioId ?? null,
        JSON.stringify(detalle),
        new Date().toISOString(),
        ip ?? null
    );

const inicializarAdministrador = async (username, passwordHash) => {
    const administrador = db.prepare(`
        SELECT id FROM usuarios WHERE rol = 'ADMIN' LIMIT 1
    `).get();
    if (administrador) return;
    if (!username || !passwordHash) {
        throw new Error('Configura ADMIN_USERNAME y ADMIN_PASSWORD para crear el administrador inicial.');
    }
    db.prepare(`
        INSERT INTO usuarios (username, nombre, rol, password_hash, fecha_creacion)
        VALUES (?, 'Administrador', 'ADMIN', ?, ?)
    `).run(username, passwordHash, new Date().toISOString());
};

const buscarUsuarioPorNombre = async (username) => db.prepare(`
    SELECT id, username, nombre, rol, password_hash
    FROM usuarios
    WHERE username = ? AND activo = 1
`).get(username) ?? null;

const crearUsuario = async ({ username, nombre, passwordHash }) => {
    try {
        const resultado = db.prepare(`
            INSERT INTO usuarios (username, nombre, rol, password_hash, fecha_creacion)
            VALUES (?, ?, 'USUARIO', ?, ?)
        `).run(username, nombre, passwordHash, new Date().toISOString());
        return Number(resultado.lastInsertRowid);
    } catch (error) {
        if (error.errcode === 2067) error.usuarioDuplicado = true;
        throw error;
    }
};

const listarUsuarios = async () => db.prepare(`
    SELECT id, username, nombre, rol, activo, fecha_creacion
    FROM usuarios
    ORDER BY nombre COLLATE NOCASE, id
`).all().map(usuario => ({
    ...usuario,
    activo: Boolean(usuario.activo)
}));

const crearSesion = async (usuarioId, tokenHash, expiraEn) => {
    db.prepare('DELETE FROM sesiones WHERE expira_en <= ?').run(new Date().toISOString());
    db.prepare(`
        INSERT INTO sesiones (token_hash, usuario_id, expira_en)
        VALUES (?, ?, ?)
    `).run(tokenHash, usuarioId, expiraEn);
};

const obtenerUsuarioDeSesion = async (tokenHash) => db.prepare(`
    SELECT usuarios.id, usuarios.username, usuarios.nombre, usuarios.rol
    FROM sesiones
    JOIN usuarios ON usuarios.id = sesiones.usuario_id
    WHERE sesiones.token_hash = ? AND sesiones.expira_en > ? AND usuarios.activo = 1
`).get(tokenHash, new Date().toISOString()) ?? null;

const eliminarSesion = async (tokenHash) => {
    db.prepare('DELETE FROM sesiones WHERE token_hash = ?').run(tokenHash);
};

const listar = async () => db.prepare(`
    SELECT
      id,
      codigo,
      nombre,
      categoria,
      estado,
      ubicacion,
      responsable,
      observaciones
    FROM equipos
    ORDER BY nombre COLLATE NOCASE, id
  `).all();

const obtener = async (id) => db.prepare(`
    SELECT
      id,
      codigo,
      nombre,
      categoria,
      estado,
      ubicacion,
      responsable,
      observaciones
    FROM equipos
    WHERE id = ?
  `).get(id) ?? null;

const agregar = async ({
    codigo,
    nombre,
    categoria,
    estado,
    ubicacion,
    responsable,
    observaciones
}, ip, usuarioId) => {
    try {
        const resultado = db.prepare(`
            INSERT INTO equipos (
              codigo,
              nombre,
              categoria,
              estado,
              ubicacion,
              responsable,
              observaciones
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
            codigo,
            nombre,
            categoria,
            estado,
            ubicacion,
            responsable || null,
            observaciones || null
        );
        const id = Number(resultado.lastInsertRowid);
        registrarAuditoria('CREAR', 'EQUIPO', id, id, {
            codigo,
            nombre,
            categoria,
            estado,
            ubicacion,
            responsable: responsable || null,
            observaciones: observaciones || null
        }, ip, usuarioId);
        return id;
    } catch (error) {
        if (error.errcode === 2067) {
            error.duplicado = true;
        }

        throw error;
    }
};

const actualizar = async (id, {
    codigo,
    nombre,
    categoria,
    estado,
    ubicacion,
    responsable,
    observaciones
}, ip, usuarioId) => {
    try {
        const anterior = db.prepare(`
            SELECT id, codigo, nombre, categoria, estado, ubicacion, responsable, observaciones
            FROM equipos
            WHERE id = ?
        `).get(id) ?? null;
        const resultado = db.prepare(`
            UPDATE equipos
            SET
              codigo = ?,
              nombre = ?,
              categoria = ?,
              estado = ?,
              ubicacion = ?,
              responsable = ?,
              observaciones = ?
            WHERE id = ?
        `).run(
            codigo,
            nombre,
            categoria,
            estado,
            ubicacion,
            responsable || null,
            observaciones || null,
            id
        );
        const cambios = Number(resultado.changes);
        if (cambios !== 0) {
            registrarAuditoria('ACTUALIZAR', 'EQUIPO', id, id, {
                anterior,
                nuevo: {
                    id,
                    codigo,
                    nombre,
                    categoria,
                    estado,
                    ubicacion,
                    responsable: responsable || null,
                    observaciones: observaciones || null
                }
            }, ip, usuarioId);
        }
        return cambios;
    } catch (error) {
        if (error.errcode === 2067) {
            error.duplicado = true;
        }

        throw error;
    }
};

const eliminar = async (id, ip, usuarioId) => {
    const anterior = db.prepare(`
        SELECT id, codigo, nombre, categoria, estado, ubicacion, responsable, observaciones
        FROM equipos
        WHERE id = ?
    `).get(id) ?? null;
    const cambios = Number(db.prepare('DELETE FROM equipos WHERE id = ?').run(id).changes);
    if (cambios !== 0) {
        registrarAuditoria('ELIMINAR', 'EQUIPO', id, id, {
            equipo_eliminado: anterior
        }, ip, usuarioId);
    }
    return cambios;
};

const listarMantenimientos = async (equipoId) => db.prepare(`
    SELECT id, equipo_id, fecha, tipo, descripcion, tecnico, resultado
    FROM mantenimientos
    WHERE equipo_id = ?
    ORDER BY fecha DESC, id DESC
`).all(equipoId);

const agregarMantenimiento = async (equipoId, datos, ip, usuarioId) => {
    const resultado = db.prepare(`
        INSERT INTO mantenimientos (
          equipo_id, fecha, tipo, descripcion, tecnico, resultado
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(
        equipoId,
        datos.fecha,
        datos.tipo,
        datos.descripcion,
        datos.tecnico,
        datos.resultado
    );

    const mantenimiento = db.prepare(`
        SELECT id, equipo_id, fecha, tipo, descripcion, tecnico, resultado
        FROM mantenimientos
        WHERE id = ?
    `).get(Number(resultado.lastInsertRowid));

    registrarAuditoria(
        'CREAR',
        'MANTENIMIENTO',
        mantenimiento.id,
        equipoId,
        mantenimiento,
        ip,
        usuarioId
    );
    return mantenimiento;
};

const listarAuditoria = async () => db.prepare(`
    SELECT auditoria.id, accion, entidad, entidad_id, equipo_id, usuario_id,
           usuarios.username AS usuario, detalle, fecha, ip
    FROM auditoria
    LEFT JOIN usuarios ON usuarios.id = auditoria.usuario_id
    ORDER BY auditoria.fecha DESC, auditoria.id DESC
`).all().map(registro => ({
    ...registro,
    detalle: JSON.parse(registro.detalle)
}));

module.exports = {
    listar,
    obtener,
    agregar,
    actualizar,
    eliminar,
    listarMantenimientos,
    agregarMantenimiento,
    listarAuditoria,
    inicializarAdministrador,
    buscarUsuarioPorNombre,
    crearUsuario,
    listarUsuarios,
    crearSesion,
    obtenerUsuarioDeSesion,
    eliminarSesion
};
