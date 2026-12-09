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
  CREATE TABLE IF NOT EXISTS auditoria (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    accion TEXT NOT NULL
      CHECK (accion IN ('CREAR', 'ACTUALIZAR', 'ELIMINAR')),
    entidad TEXT NOT NULL
      CHECK (entidad IN ('EQUIPO', 'MANTENIMIENTO')),
    entidad_id INTEGER,
    equipo_id INTEGER,
    detalle TEXT NOT NULL,
    fecha TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS auditoria_fecha
    ON auditoria(fecha DESC, id DESC);
`);

const registrarAuditoria = (accion, entidad, entidadId, equipoId, detalle) =>
    db.prepare(`
        INSERT INTO auditoria (
          accion, entidad, entidad_id, equipo_id, detalle, fecha
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(
        accion,
        entidad,
        entidadId ?? null,
        equipoId ?? null,
        JSON.stringify(detalle),
        new Date().toISOString()
    );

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
}) => {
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
        });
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
}) => {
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
            });
        }
        return cambios;
    } catch (error) {
        if (error.errcode === 2067) {
            error.duplicado = true;
        }

        throw error;
    }
};

const eliminar = async (id) => {
    const anterior = db.prepare(`
        SELECT id, codigo, nombre, categoria, estado, ubicacion, responsable, observaciones
        FROM equipos
        WHERE id = ?
    `).get(id) ?? null;
    const cambios = Number(db.prepare('DELETE FROM equipos WHERE id = ?').run(id).changes);
    if (cambios !== 0) {
        registrarAuditoria('ELIMINAR', 'EQUIPO', id, id, {
            equipo_eliminado: anterior
        });
    }
    return cambios;
};

const listarMantenimientos = async (equipoId) => db.prepare(`
    SELECT id, equipo_id, fecha, tipo, descripcion, tecnico, resultado
    FROM mantenimientos
    WHERE equipo_id = ?
    ORDER BY fecha DESC, id DESC
`).all(equipoId);

const agregarMantenimiento = async (equipoId, datos) => {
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
        mantenimiento
    );
    return mantenimiento;
};

const listarAuditoria = async () => db.prepare(`
    SELECT id, accion, entidad, entidad_id, equipo_id, detalle, fecha
    FROM auditoria
    ORDER BY fecha DESC, id DESC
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
    listarAuditoria
};
