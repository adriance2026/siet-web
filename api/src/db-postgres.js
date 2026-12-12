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
    CREATE TABLE IF NOT EXISTS usuarios (
      id SERIAL PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      nombre TEXT NOT NULL,
      rol TEXT NOT NULL CHECK (rol IN ('ADMIN', 'USUARIO')),
      password_hash TEXT NOT NULL,
      activo BOOLEAN NOT NULL DEFAULT TRUE,
      fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS usuarios_username_lower_unique
      ON usuarios (LOWER(username));
    CREATE TABLE IF NOT EXISTS sesiones (
      token_hash TEXT PRIMARY KEY,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      expira_en TIMESTAMPTZ NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sesiones_expiracion
      ON sesiones(expira_en);
    CREATE TABLE IF NOT EXISTS auditoria (
      id SERIAL PRIMARY KEY,
      accion TEXT NOT NULL
        CHECK (accion IN ('CREAR', 'ACTUALIZAR', 'ELIMINAR')),
      entidad TEXT NOT NULL
        CHECK (entidad IN ('EQUIPO', 'MANTENIMIENTO')),
      entidad_id INTEGER,
      equipo_id INTEGER,
      usuario_id INTEGER REFERENCES usuarios(id),
      detalle JSONB NOT NULL,
      ip TEXT,
      fecha TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE auditoria ADD COLUMN IF NOT EXISTS ip TEXT;
    ALTER TABLE auditoria ADD COLUMN IF NOT EXISTS usuario_id INTEGER REFERENCES usuarios(id);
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

const inicializarAdministrador = async (username, passwordHash) => {
    await listo;
    const existente = await pool.query(
        "SELECT id FROM usuarios WHERE rol = 'ADMIN' LIMIT 1"
    );
    if (existente.rowCount) return;
    if (!username || !passwordHash) {
        throw new Error('Configura ADMIN_USERNAME y ADMIN_PASSWORD para crear el administrador inicial.');
    }
    await pool.query(`
        INSERT INTO usuarios (username, nombre, rol, password_hash)
        VALUES ($1, 'Administrador', 'ADMIN', $2)
    `, [username, passwordHash]);
};

const buscarUsuarioPorNombre = async (username) => {
    await listo;
    const { rows } = await pool.query(`
        SELECT id, username, nombre, rol, password_hash
        FROM usuarios
        WHERE LOWER(username) = LOWER($1) AND activo = TRUE
    `, [username]);
    return rows[0] ?? null;
};

const crearUsuario = async ({ username, nombre, passwordHash }) => {
    await listo;
    try {
        const { rows } = await pool.query(`
            INSERT INTO usuarios (username, nombre, rol, password_hash)
            VALUES ($1, $2, 'USUARIO', $3)
            RETURNING id
        `, [username, nombre, passwordHash]);
        return rows[0].id;
    } catch (error) {
        if (error.code === '23505') error.usuarioDuplicado = true;
        throw error;
    }
};

const listarUsuarios = async () => {
    await listo;
    const { rows } = await pool.query(`
        SELECT id, username, nombre, rol, activo, fecha_creacion
        FROM usuarios
        ORDER BY LOWER(nombre), id
    `);
    return rows;
};

const crearSesion = async (usuarioId, tokenHash, expiraEn) => {
    await listo;
    await pool.query('DELETE FROM sesiones WHERE expira_en <= NOW()');
    await pool.query(`
        INSERT INTO sesiones (token_hash, usuario_id, expira_en)
        VALUES ($1, $2, $3)
    `, [tokenHash, usuarioId, expiraEn]);
};

const obtenerUsuarioDeSesion = async (tokenHash) => {
    await listo;
    const { rows } = await pool.query(`
        SELECT usuarios.id, usuarios.username, usuarios.nombre, usuarios.rol
        FROM sesiones
        JOIN usuarios ON usuarios.id = sesiones.usuario_id
        WHERE sesiones.token_hash = $1 AND sesiones.expira_en > NOW() AND usuarios.activo = TRUE
    `, [tokenHash]);
    return rows[0] ?? null;
};

const eliminarSesion = async (tokenHash) => {
    await listo;
    await pool.query('DELETE FROM sesiones WHERE token_hash = $1', [tokenHash]);
};

const agregar = async ({
    codigo,
    nombre,
    categoria,
    estado,
    ubicacion,
    responsable,
    observaciones
}, ip, usuarioId) => {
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
              accion, entidad, entidad_id, equipo_id, usuario_id, detalle, ip
            )
            VALUES ('CREAR', 'EQUIPO', $1, $1, $2, $3, $4)
        `, [id, usuarioId ?? null, JSON.stringify({
            codigo,
            nombre,
            categoria,
            estado,
            ubicacion,
            responsable: responsable || null,
            observaciones: observaciones || null
        }), ip ?? null]);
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
}, ip, usuarioId) => {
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
                  accion, entidad, entidad_id, equipo_id, usuario_id, detalle, ip
                )
                VALUES ('ACTUALIZAR', 'EQUIPO', $1, $1, $2, $3, $4)
            `, [id, usuarioId ?? null, JSON.stringify({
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
            }), ip ?? null]);
        }
        return rowCount;
    } catch (error) {
        if (error.code === '23505') {
            error.duplicado = true;
        }

        throw error;
    }
};

const eliminar = async (id, ip, usuarioId) => {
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
              accion, entidad, entidad_id, equipo_id, usuario_id, detalle, ip
            )
            VALUES ('ELIMINAR', 'EQUIPO', $1, $1, $2, $3, $4)
        `, [id, usuarioId ?? null, JSON.stringify({
            equipo_eliminado: anterior.rows[0] ?? null
        }), ip ?? null]);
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

const agregarMantenimiento = async (equipoId, datos, ip, usuarioId) => {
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
          accion, entidad, entidad_id, equipo_id, usuario_id, detalle, ip
        )
        VALUES ('CREAR', 'MANTENIMIENTO', $1, $2, $4, $3, $5)
    `, [rows[0].id, equipoId, JSON.stringify(rows[0]), usuarioId ?? null, ip ?? null]);
    return rows[0];
};

const listarAuditoria = async () => {
    await listo;
    const { rows } = await pool.query(`
        SELECT auditoria.id, auditoria.accion, auditoria.entidad,
               auditoria.entidad_id, auditoria.equipo_id, auditoria.usuario_id,
               usuarios.username AS usuario, auditoria.detalle, auditoria.fecha, auditoria.ip
        FROM auditoria
        LEFT JOIN usuarios ON usuarios.id = auditoria.usuario_id
        ORDER BY auditoria.fecha DESC, auditoria.id DESC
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
    listarAuditoria,
    inicializarAdministrador,
    buscarUsuarioPorNombre,
    crearUsuario,
    listarUsuarios,
    crearSesion,
    obtenerUsuarioDeSesion,
    eliminarSesion
};
