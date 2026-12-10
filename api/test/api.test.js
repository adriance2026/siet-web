// Pruebas de integración de SIET.
// Ejecutar npm test desde la carpeta api.

// Configurar la base temporal ANTES de importar app.js.
// No modifica el archivo siet.db.
process.env.DB_ARCHIVO = ':memory:';
process.env.CORS_ORIGINS =
    'http://localhost:4200,https://siet-web-adrian.onrender.com';

const {
    describe,
    test,
    before,
    after
} = require('node:test');

const assert = require('node:assert/strict');
const app = require('../src/app');

let servidor;
let url;

// Datos válidos para preparar cada prueba.
function equipoValido(numero, cambios = {}) {
    return {
        codigo: `EQ-TEST-${numero}`,
        nombre: `Computadora de prueba ${numero}`,
        categoria: 'Computadora',
        estado: 'Disponible',
        ubicacion: 'Laboratorio 1',
        responsable: '',
        observaciones: '',
        ...cambios
    };
}

// Enviar solicitudes POST o PUT con JSON.
function enviar(datos, metodo = 'POST', ruta = '') {
    return fetch(`${url}${ruta}`, {
        method: metodo,
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(datos)
    });
}

// Registrar un equipo para preparar una prueba.
async function registrar(datos) {
    const respuesta = await enviar(datos);

    assert.equal(
        respuesta.status,
        201,
        'No se pudo preparar el equipo de prueba'
    );

    return respuesta.json();
}

describe('API REST de SIET', { concurrency: false }, () => {
    // Iniciar el servidor en un puerto disponible.
    before(() => new Promise((resolve, reject) => {
        servidor = app.listen(0, '127.0.0.1', () => {
            url =
                `http://127.0.0.1:${servidor.address().port}/api/equipos`;

            resolve();
        });

        servidor.once('error', reject);
    }));

    // Cerrar el servidor al terminar.
    after(() => new Promise((resolve, reject) => {
        if (!servidor || !servidor.listening) {
            resolve();
            return;
        }

        servidor.close((error) => {
            if (error) reject(error);
            else resolve();
        });
    }));

    test('GET lista los equipos y responde 200', async () => {
        const equipo = await registrar(equipoValido(1));

        const respuesta = await fetch(url);

        assert.equal(respuesta.status, 200);

        const lista = await respuesta.json();

        assert.ok(Array.isArray(lista));
        assert.ok(
            lista.some((item) => item.id === equipo.id)
        );
    });

    test('CORS permite la URL pública configurada para la web', async () => {
        const respuesta = await fetch(url, {
            headers: { Origin: 'https://siet-web-adrian.onrender.com' }
        });

        assert.equal(
            respuesta.headers.get('access-control-allow-origin'),
            'https://siet-web-adrian.onrender.com'
        );
    });

    test('POST registra un equipo válido y responde 201', async () => {
        const datos = equipoValido(2);

        const respuesta = await enviar(datos);

        assert.equal(respuesta.status, 201);

        const cuerpo = await respuesta.json();

        assert.ok(
            Number.isInteger(cuerpo.id) && cuerpo.id > 0
        );

        assert.equal(cuerpo.codigo, datos.codigo);
        assert.equal(cuerpo.nombre, datos.nombre);

        assert.equal(
            respuesta.headers.get('location'),
            `/api/equipos/${cuerpo.id}`
        );

        // Comprobar que el registro quedó almacenado.
        const consulta = await fetch(`${url}/${cuerpo.id}`);

        assert.equal(consulta.status, 200);

        const guardado = await consulta.json();

        assert.equal(guardado.codigo, datos.codigo);
    });

    test('POST rechaza datos inválidos con 400 y no los guarda', async () => {
        const antes = await (await fetch(url)).json();

        const respuesta = await enviar(
            equipoValido(3, {
                codigo: ' ',
                nombre: 'A',
                categoria: 'No permitida',
                estado: 'No permitido',
                ubicacion: ''
            })
        );

        assert.equal(respuesta.status, 400);

        const cuerpo = await respuesta.json();

        assert.ok(
            Array.isArray(cuerpo.errores) &&
            cuerpo.errores.length > 0
        );

        const despues = await (await fetch(url)).json();

        assert.equal(despues.length, antes.length);
    });

    test('POST rechaza un código duplicado sin distinguir mayúsculas con 409', async () => {
        const datos = equipoValido(4);

        await registrar(datos);

        const respuesta = await enviar(
            equipoValido(5, {
                codigo: datos.codigo.toLowerCase()
            })
        );

        assert.equal(respuesta.status, 409);

        const cuerpo = await respuesta.json();

        assert.match(cuerpo.errores[0], /registrado/i);
    });

    test('POST rechaza un nombre duplicado sin distinguir mayúsculas con 409', async () => {
        const datos = equipoValido(6);

        await registrar(datos);

        const respuesta = await enviar(
            equipoValido(7, {
                nombre: datos.nombre.toUpperCase()
            })
        );

        assert.equal(respuesta.status, 409);

        const cuerpo = await respuesta.json();

        assert.match(cuerpo.errores[0], /registrado/i);
    });

    test('GET consulta un equipo por su ID con 200', async () => {
        const equipo = await registrar(equipoValido(8));

        const respuesta = await fetch(`${url}/${equipo.id}`);

        assert.equal(respuesta.status, 200);

        const cuerpo = await respuesta.json();

        assert.equal(cuerpo.id, equipo.id);
        assert.equal(cuerpo.codigo, equipo.codigo);
    });

    test('GET responde 404 cuando el equipo no existe', async () => {
        const respuesta = await fetch(`${url}/2147483647`);

        assert.equal(respuesta.status, 404);

        const cuerpo = await respuesta.json();

        assert.deepEqual(
            cuerpo.errores,
            ['Equipo no encontrado.']
        );
    });

    test('GET rechaza un identificador inválido con 400', async () => {
        const respuesta = await fetch(`${url}/abc`);

        assert.equal(respuesta.status, 400);

        const cuerpo = await respuesta.json();

        assert.ok(cuerpo.errores.length > 0);
    });

    test('PUT actualiza el equipo con 200 y persiste los cambios', async () => {
        const datos = equipoValido(9);

        const equipo = await registrar(datos);

        const respuesta = await enviar(
            {
                ...datos,
                estado: 'Mantenimiento',
                ubicacion: 'Taller técnico'
            },
            'PUT',
            `/${equipo.id}`
        );

        assert.equal(respuesta.status, 200);

        const cuerpo = await respuesta.json();

        assert.equal(cuerpo.estado, 'Mantenimiento');

        const consulta = await fetch(`${url}/${equipo.id}`);

        assert.equal(consulta.status, 200);

        const actualizado = await consulta.json();

        assert.equal(
            actualizado.ubicacion,
            'Taller técnico'
        );
    });

    test('PUT rechaza códigos duplicados con 409', async () => {
        const existente = await registrar(equipoValido(13));
        const equipo = await registrar(equipoValido(14));

        const respuesta = await enviar(
            {
                ...equipoValido(14),
                codigo: existente.codigo.toLowerCase()
            },
            'PUT',
            `/${equipo.id}`
        );

        assert.equal(respuesta.status, 409);

        const consulta = await fetch(`${url}/${equipo.id}`);
        const guardado = await consulta.json();

        assert.equal(guardado.codigo, equipo.codigo);
    });

    test('PUT rechaza datos inválidos con 400 y conserva el registro', async () => {
        const datos = equipoValido(10);

        const equipo = await registrar(datos);

        const respuesta = await enviar(
            {
                ...datos,
                nombre: 'A'
            },
            'PUT',
            `/${equipo.id}`
        );

        assert.equal(respuesta.status, 400);

        await respuesta.json();

        const consulta = await fetch(`${url}/${equipo.id}`);

        assert.equal(consulta.status, 200);

        const guardado = await consulta.json();

        assert.equal(guardado.nombre, datos.nombre);
    });

    test('PUT responde 404 cuando el equipo no existe', async () => {
        const respuesta = await enviar(
            equipoValido(11),
            'PUT',
            '/2147483647'
        );

        assert.equal(respuesta.status, 404);

        await respuesta.json();
    });

    test('POST y GET registran y consultan la bitácora de mantenimiento', async () => {
        const equipo = await registrar(equipoValido(15));
        const ruta = `${url}/${equipo.id}/mantenimientos`;

        const respuesta = await fetch(ruta, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                fecha: '2026-12-08',
                tipo: 'Preventivo',
                descripcion: 'Limpieza interna y revisión de componentes.',
                tecnico: 'Técnico de pruebas',
                resultado: 'Operativo'
            })
        });

        assert.equal(respuesta.status, 201);
        const registro = await respuesta.json();
        assert.equal(registro.equipo_id, equipo.id);

        const consulta = await fetch(ruta);
        assert.equal(consulta.status, 200);
        const bitacora = await consulta.json();
        assert.ok(bitacora.some(item => item.id === registro.id));
    });

    test('GET auditoría registra altas, cambios, eliminaciones y mantenimientos', async () => {
        const equipo = await registrar(equipoValido(17));

        await enviar(
            { ...equipoValido(17), estado: 'Mantenimiento' },
            'PUT',
            `/${equipo.id}`
        );

        await fetch(`${url}/${equipo.id}/mantenimientos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                fecha: '2026-12-08',
                tipo: 'Correctivo',
                descripcion: 'Reemplazo y prueba de componentes.',
                tecnico: 'Técnico auditor',
                resultado: 'Operativo'
            })
        });

        await fetch(`${url}/${equipo.id}`, { method: 'DELETE' });

        const respuesta = await fetch(
            'http://127.0.0.1:' +
            url.split(':')[2].split('/')[0] +
            '/api/auditoria'
        );
        assert.equal(respuesta.status, 200);
        const movimientos = await respuesta.json();

        assert.ok(movimientos.some(item =>
            item.accion === 'CREAR' && item.entidad === 'EQUIPO'
        ));
        assert.ok(movimientos.some(item =>
            item.accion === 'ACTUALIZAR' && item.entidad === 'EQUIPO'
        ));
        assert.ok(movimientos.some(item =>
            item.accion === 'CREAR' && item.entidad === 'MANTENIMIENTO'
        ));
        assert.ok(movimientos.some(item =>
            item.accion === 'ELIMINAR' && item.entidad === 'EQUIPO'
        ));
    });

    test('POST rechaza un mantenimiento inválido', async () => {
        const equipo = await registrar(equipoValido(16));
        const respuesta = await fetch(
            `${url}/${equipo.id}/mantenimientos`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    fecha: 'fecha',
                    tipo: 'Otro',
                    descripcion: 'x',
                    tecnico: '',
                    resultado: 'Otro'
                })
            }
        );

        assert.equal(respuesta.status, 400);
        const cuerpo = await respuesta.json();
        assert.ok(cuerpo.errores.length > 0);
    });

    test('DELETE elimina con 204; consultar o eliminar otra vez devuelve 404', async () => {
        const equipo = await registrar(equipoValido(12));

        const respuesta = await fetch(
            `${url}/${equipo.id}`,
            { method: 'DELETE' }
        );

        assert.equal(respuesta.status, 204);
        assert.equal(await respuesta.text(), '');

        // Comprobar que ya no se puede consultar.
        const consulta = await fetch(`${url}/${equipo.id}`);

        assert.equal(consulta.status, 404);

        await consulta.json();

        // Intentar eliminar nuevamente el mismo equipo.
        const segundoIntento = await fetch(
            `${url}/${equipo.id}`,
            { method: 'DELETE' }
        );

        assert.equal(segundoIntento.status, 404);

        await segundoIntento.json();
    });
});