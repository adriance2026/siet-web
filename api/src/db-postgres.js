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
    CREATE TABLE IF NOT EXISTS mantenimientos (
      id SERIAL PRIMARY KEY,
      equipo_id INTEGER NOT NULL REFERENCES equipos(id) ON DELETE CASCADE,
      fecha TEXT NOT NULL,
      tipo TEXT NOT NULL
        CHECK (tipo IN ('Preventivo', 'Correctivo', 'Diagnóstico', 'Actualización')),
      descripcion TEXT NOT NULL
        CHECK (length(trim(descripcion)) BETWEEN 5 AND 1000),
      tecnico TEXT NOT NULL
        CHECK (length(trim(tecnico)) BETWEEN 2 AND 100),
      resultado TEXT NOT NULL
        CHECK (resultado IN ('Operativo', 'Pendiente', 'Fuera de servicio'))
    );
    CREATE INDEX IF NOT EXISTS mantenimientos_equipo_fecha
      ON mantenimientos(equipo_id, fecha DESC, id DESC);
    CREATE TABLE IF NOT EXISTS auditoria (
      id SERIAL PRIMARY KEY,
      accion TEXT NOT NULL
        CHECK (accion IN ('CREAR', 'ACTUALIZAR', 'ELIMINAR')),
      entidad TEXT NOT NULL
        CHECK (entidad IN ('EQUIPO', 'MANTENIMIENTO')),
      entidad_id INTEGER,
      equipo_id INTEGER,
      detalle JSONB NOT NULL,
      fecha TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS auditoria_fecha
      ON auditoria(fecha DESC, id DESC);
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

        const id = rows[0].id;
        await pool.query(`
            INSERT INTO auditoria (
              accion, entidad, entidad_id, equipo_id, detalle
            )
            VALUES ('CREAR', 'EQUIPO', $1, $1, $2)
        `, [id, JSON.stringify({
            codigo,
            nombre,
            categoria,
            estado,
            ubicacion,
            responsable: responsable || null,
            observaciones: observaciones || null
        })]);
        return id;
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
        const anterior = await pool.query(
            'SELECT * FROM equipos WHERE id = $1',
            [id]
        );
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

        if (rowCount !== 0) {
            await pool.query(`
                INSERT INTO auditoria (
                  accion, entidad, entidad_id, equipo_id, detalle
                )
                VALUES ('ACTUALIZAR', 'EQUIPO', $1, $1, $2)
            `, [id, JSON.stringify({
                anterior: anterior.rows[0] ?? null,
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
            })]);
        }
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
    const anterior = await pool.query(
        'SELECT * FROM equipos WHERE id = $1',
        [id]
    );
    const { rowCount } = await pool.query(
        'DELETE FROM equipos WHERE id = $1',
        [id]
    );
    if (rowCount !== 0) {
        await pool.query(`
            INSERT INTO auditoria (
              accion, entidad, entidad_id, equipo_id, detalle
            )
            VALUES ('ELIMINAR', 'EQUIPO', $1, $1, $2)
        `, [id, JSON.stringify({
            equipo_eliminado: anterior.rows[0] ?? null
        })]);
    }
    return rowCount;
};

const listarMantenimientos = async (equipoId) => {
    await listo;
    const { rows } = await pool.query(`
        SELECT id, equipo_id, fecha, tipo, descripcion, tecnico, resultado
        FROM mantenimientos
        WHERE equipo_id = $1
        ORDER BY fecha DESC, id DESC
    `, [equipoId]);

    return rows;
};

const agregarMantenimiento = async (equipoId, datos) => {
    await listo;
    const { rows } = await pool.query(`
        INSERT INTO mantenimientos (
          equipo_id, fecha, tipo, descripcion, tecnico, resultado
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id, equipo_id, fecha, tipo, descripcion, tecnico, resultado
    `, [
        equipoId,
        datos.fecha,
        datos.tipo,
        datos.descripcion,
        datos.tecnico,
        datos.resultado
    ]);

    await pool.query(`
        INSERT INTO auditoria (
          accion, entidad, entidad_id, equipo_id, detalle
        )
        VALUES ('CREAR', 'MANTENIMIENTO', $1, $2, $3)
    `, [rows[0].id, equipoId, JSON.stringify(rows[0])]);
    return rows[0];
};

const listarAuditoria = async () => {
    await listo;
    const { rows } = await pool.query(`
        SELECT id, accion, entidad, entidad_id, equipo_id, detalle, fecha
        FROM auditoria
        ORDER BY fecha DESC, id DESC
    `);
    return rows;
};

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
