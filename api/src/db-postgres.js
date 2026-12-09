// Acceso a datos con PostgreSQL.
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const listo = pool.query(`
    CREATE TABLE IF NOT EXISTS equipos (
      id SERIAL PRIMARY KEY,
      codigo TEXT NOT NULL
        CHECK (length(trim(codigo)) BETWEEN 2 AND 30),
      nombre TEXT NOT NULL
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
    CREATE UNIQUE INDEX IF NOT EXISTS equipos_codigo_lower_unique
      ON equipos (LOWER(codigo));
    CREATE UNIQUE INDEX IF NOT EXISTS equipos_nombre_lower_unique
      ON equipos (LOWER(nombre));
`);

const listar = async () => {
    await listo;
    const { rows } = await pool.query(`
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
        ORDER BY LOWER(nombre), id
    `);

    return rows;
};

const obtener = async (id) => {
    await listo;
    const { rows } = await pool.query(`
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
        WHERE id = $1
    `, [id]);

    return rows[0] ?? null;
};

const agregar = async ({
    codigo,
    nombre,
    categoria,
    estado,
    ubicacion,
    responsable,
    observaciones
}) => {
    await listo;

    try {
        const { rows } = await pool.query(`
            INSERT INTO equipos (
              codigo,
              nombre,
              categoria,
              estado,
              ubicacion,
              responsable,
              observaciones
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING id
        `, [
            codigo,
            nombre,
            categoria,
            estado,
            ubicacion,
            responsable || null,
            observaciones || null
        ]);

        return rows[0].id;
    } catch (error) {
        if (error.code === '23505') {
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
    await listo;

    try {
        const { rowCount } = await pool.query(`
            UPDATE equipos
            SET
              codigo = $1,
              nombre = $2,
              categoria = $3,
              estado = $4,
              ubicacion = $5,
              responsable = $6,
              observaciones = $7
            WHERE id = $8
        `, [
            codigo,
            nombre,
            categoria,
            estado,
            ubicacion,
            responsable || null,
            observaciones || null,
            id
        ]);

        return rowCount;
    } catch (error) {
        if (error.code === '23505') {
            error.duplicado = true;
        }

        throw error;
    }
};

const eliminar = async (id) => {
    await listo;
    const { rowCount } = await pool.query(
        'DELETE FROM equipos WHERE id = $1',
        [id]
    );

    return rowCount;
};

module.exports = { listar, obtener, agregar, actualizar, eliminar };
