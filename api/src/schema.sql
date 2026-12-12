-- SIET: Sistema de Inventario de Equipos Tecnológicos.
-- Motor: SQLite.
-- Código y nombre únicos.
-- Responsable y observaciones opcionales.

CREATE TABLE IF NOT EXISTS equipos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    codigo TEXT NOT NULL COLLATE NOCASE UNIQUE
        CHECK (
            length(trim(codigo)) BETWEEN 2 AND 30
        ),

    nombre TEXT NOT NULL COLLATE NOCASE UNIQUE
        CHECK (
            length(trim(nombre)) BETWEEN 2 AND 100
        ),

    categoria TEXT NOT NULL
        CHECK (
            categoria IN (
                'Computadora',
                'Impresora',
                'Proyector',
                'Router',
                'Otro'
            )
        ),

    estado TEXT NOT NULL
        CHECK (
            estado IN (
                'Disponible',
                'Asignado',
                'Mantenimiento'
            )
        ),

    ubicacion TEXT NOT NULL
        CHECK (
            length(trim(ubicacion)) BETWEEN 2 AND 100
        ),

    responsable TEXT
        CHECK (
            responsable IS NULL
            OR length(trim(responsable)) BETWEEN 2 AND 100
        ),

    observaciones TEXT
        CHECK (
            observaciones IS NULL
            OR length(observaciones) <= 1000
        )
);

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

CREATE TABLE IF NOT EXISTS mantenimientos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    equipo_id INTEGER NOT NULL,
    fecha TEXT NOT NULL,
    tipo TEXT NOT NULL
        CHECK (
            tipo IN (
                'Preventivo',
                'Correctivo',
                'Diagnóstico',
                'Actualización'
            )
        ),
    descripcion TEXT NOT NULL
        CHECK (length(trim(descripcion)) BETWEEN 5 AND 1000),
    tecnico TEXT NOT NULL
        CHECK (length(trim(tecnico)) BETWEEN 2 AND 100),
    resultado TEXT NOT NULL
        CHECK (
            resultado IN (
                'Operativo',
                'Pendiente',
                'Fuera de servicio'
            )
        ),
    FOREIGN KEY (equipo_id) REFERENCES equipos(id) ON DELETE CASCADE
);