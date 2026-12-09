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
`);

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

        return Number(resultado.lastInsertRowid);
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

        return Number(resultado.changes);
    } catch (error) {
        if (error.errcode === 2067) {
            error.duplicado = true;
        }

        throw error;
    }
};

const eliminar = async (id) =>
    Number(db.prepare('DELETE FROM equipos WHERE id = ?').run(id).changes);

module.exports = { listar, obtener, agregar, actualizar, eliminar };
