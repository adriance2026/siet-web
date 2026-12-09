// api/src/validaciones.js
// Reglas de negocio de SIET.
// Se ejecutan en la API antes de guardar o actualizar.

const CATEGORIAS = [
    'Computadora',
    'Impresora',
    'Proyector',
    'Router',
    'Otro'
];

const ESTADOS = [
    'Disponible',
    'Asignado',
    'Mantenimiento'
];

// Letras y números, con guiones o guiones bajos entre grupos.
const PATRON_CODIGO = /^[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)*$/;

function validarEquipo(equipo = {}) {
    const errores = [];

    // Rechazar cuerpos que no sean objetos.
    if (
        equipo === null ||
        typeof equipo !== 'object' ||
        Array.isArray(equipo)
    ) {
        return {
            valido: false,
            errores: ['Los datos del equipo deben ser un objeto.'],
            datos: null
        };
    }

    // Normalizar textos y comprobar su tipo.
    function leerTexto(campo, etiqueta, opcional = false) {
        const valor = equipo[campo];

        if (valor === undefined || valor === null) {
            if (!opcional) {
                errores.push(`${etiqueta}: este campo es obligatorio.`);
            }

            return '';
        }

        if (typeof valor !== 'string') {
            errores.push(`${etiqueta}: debe ser un texto.`);
            return '';
        }

        return valor.trim();
    }

    const datos = {
        codigo: leerTexto('codigo', 'Código'),
        nombre: leerTexto('nombre', 'Nombre'),
        categoria: leerTexto('categoria', 'Categoría'),
        estado: leerTexto('estado', 'Estado'),
        ubicacion: leerTexto('ubicacion', 'Ubicación'),
        responsable: leerTexto('responsable', 'Responsable', true),
        observaciones: leerTexto('observaciones', 'Observaciones', true)
    };

    // Revisar longitudes y caracteres de control.
    function revisarTexto(
        campo,
        etiqueta,
        minimo,
        maximo,
        opcional = false,
        multilinea = false
    ) {
        // Los errores de tipo o ausencia ya fueron registrados.
        if (
            equipo[campo] === undefined ||
            equipo[campo] === null ||
            typeof equipo[campo] !== 'string'
        ) {
            return;
        }

        const valor = datos[campo];

        if (!valor) {
            if (!opcional) {
                errores.push(`${etiqueta}: este campo es obligatorio.`);
            }

            return;
        }

        if (valor.length < minimo || valor.length > maximo) {
            errores.push(
                `${etiqueta}: debe tener entre ${minimo} y ${maximo} caracteres.`
            );
        }

        // Observaciones permite saltos de línea y tabulaciones.
        const controles = multilinea
            ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/
            : /[\u0000-\u001F\u007F]/;

        if (controles.test(valor)) {
            errores.push(
                `${etiqueta}: contiene caracteres de control no permitidos.`
            );
        }
    }

    revisarTexto('codigo', 'Código', 2, 30);
    revisarTexto('nombre', 'Nombre', 2, 100);
    revisarTexto('ubicacion', 'Ubicación', 2, 100);
    revisarTexto('responsable', 'Responsable', 2, 100, true);
    revisarTexto('observaciones', 'Observaciones', 1, 1000, true, true);

    if (
        datos.codigo &&
        !PATRON_CODIGO.test(datos.codigo)
    ) {
        errores.push(
            'El código debe contener letras, números y guiones ' +
            'o guiones bajos entre grupos. Ejemplo: EQ-001.'
        );
    }

    // Revisar las opciones seleccionadas.
    if (
        typeof equipo.categoria === 'string' &&
        !CATEGORIAS.includes(datos.categoria)
    ) {
        errores.push('Selecciona una categoría válida.');
    }

    if (
        typeof equipo.estado === 'string' &&
        !ESTADOS.includes(datos.estado)
    ) {
        errores.push('Selecciona un estado válido.');
    }

    return {
        valido: errores.length === 0,
        errores,
        datos
    };
}

module.exports = {
    validarEquipo
};