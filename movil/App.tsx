import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  Auditoria,
  Equipo,
  ErrorApi,
  Mantenimiento,
  NuevoEquipo,
  NuevoMantenimiento,
  equipoApi,
} from './src/siet-api';

type Vista = 'inicio' | 'registro' | 'inventario' | 'bitacora' | 'auditoria';
type Mensaje = { texto: string; error: boolean } | null;

const CATEGORIAS = ['Computadora', 'Impresora', 'Proyector', 'Router', 'Otro'];
const ESTADOS = ['Disponible', 'Asignado', 'Mantenimiento'];
const TIPOS_MANTENIMIENTO = ['Preventivo', 'Correctivo', 'Diagnóstico', 'Actualización'];
const RESULTADOS_MANTENIMIENTO = ['Operativo', 'Pendiente', 'Fuera de servicio'];
const VACIO: NuevoEquipo = {
  codigo: '',
  nombre: '',
  categoria: '',
  estado: '',
  ubicacion: '',
  responsable: '',
  observaciones: '',
};
const mantenimientoVacio = (): NuevoMantenimiento => ({
  fecha: new Date().toISOString().slice(0, 10),
  tipo: 'Preventivo',
  descripcion: '',
  tecnico: '',
  resultado: 'Operativo',
});

export default function App() {
  return (
    <SafeAreaProvider>
      <AppContenido />
    </SafeAreaProvider>
  );
}

function AppContenido() {
  const [vista, setVista] = useState<Vista>('inicio');
  const [equipos, setEquipos] = useState<Equipo[]>([]);
  const [formulario, setFormulario] = useState<NuevoEquipo>(VACIO);
  const [idEdicion, setIdEdicion] = useState<number | null>(null);
  const [mensaje, setMensaje] = useState<Mensaje>(null);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [intentoGuardar, setIntentoGuardar] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [menuVisible, setMenuVisible] = useState(false);
  const [equipoSeleccionado, setEquipoSeleccionado] = useState<Equipo | null>(null);
  const [equipoBitacora, setEquipoBitacora] = useState<Equipo | null>(null);
  const [mantenimientos, setMantenimientos] = useState<Mantenimiento[]>([]);
  const [formularioMantenimiento, setFormularioMantenimiento] =
    useState<NuevoMantenimiento>(mantenimientoVacio);
  const [cargandoBitacora, setCargandoBitacora] = useState(false);
  const [guardandoMantenimiento, setGuardandoMantenimiento] = useState(false);
  const [auditoria, setAuditoria] = useState<Auditoria[]>([]);
  const [cargandoAuditoria, setCargandoAuditoria] = useState(false);

  const mostrarError = useCallback((error: unknown) => {
    setMensaje({
      texto:
        error instanceof ErrorApi
          ? error.errores.join('\n')
          : 'No se pudo conectar con la API. Revisa la URL y que el servidor esté activo.',
      error: true,
    });
  }, []);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      setEquipos(await equipoApi.listar());
      setMensaje((actual) => actual?.error ? actual : null);
    } catch (error) {
      mostrarError(error);
    } finally {
      setCargando(false);
    }
  }, [mostrarError]);

  useEffect(() => {
    const temporizador = setTimeout(() => {
      void cargar();
    }, 0);
    return () => clearTimeout(temporizador);
  }, [cargar]);

  const cambiarCampo = (campo: keyof NuevoEquipo) => (texto: string) =>
    setFormulario((actual) => ({ ...actual, [campo]: texto }));

  const limpiar = () => {
    setFormulario(VACIO);
    setIdEdicion(null);
    setMensaje(null);
    setIntentoGuardar(false);
  };

  const nuevo = () => {
    limpiar();
    setVista('registro');
    setMenuVisible(false);
  };

  const cancelarRegistro = () => {
    limpiar();
    setVista('inventario');
  };

  const cargarAuditoria = async () => {
    setCargandoAuditoria(true);
    try {
      setAuditoria(await equipoApi.listarAuditoria());
    } catch (error) {
      mostrarError(error);
    } finally {
      setCargandoAuditoria(false);
    }
  };

  const navegar = (destino: Vista) => {
    setVista(destino);
    setMenuVisible(false);
    setMensaje(null);
    if (destino === 'auditoria') void cargarAuditoria();
    if (destino === 'bitacora') {
      setEquipoBitacora(null);
      setMantenimientos([]);
    }
  };

  const cargarBitacora = async (equipo: Equipo) => {
    setCargandoBitacora(true);
    try {
      setMantenimientos(await equipoApi.listarMantenimientos(equipo.id));
    } catch (error) {
      mostrarError(error);
    } finally {
      setCargandoBitacora(false);
    }
  };

  const abrirBitacora = (equipo: Equipo) => {
    setEquipoBitacora(equipo);
    setFormularioMantenimiento(mantenimientoVacio());
    setMensaje(null);
    setVista('bitacora');
    setMenuVisible(false);
    void cargarBitacora(equipo);
  };

  const guardarMantenimiento = async () => {
    if (!equipoBitacora) return;
    const datos: NuevoMantenimiento = {
      fecha: formularioMantenimiento.fecha.trim(),
      tipo: formularioMantenimiento.tipo.trim(),
      descripcion: formularioMantenimiento.descripcion.trim(),
      tecnico: formularioMantenimiento.tecnico.trim(),
      resultado: formularioMantenimiento.resultado.trim(),
    };
    const fechaValida = /^\d{4}-\d{2}-\d{2}$/.test(datos.fecha) &&
      !Number.isNaN(Date.parse(`${datos.fecha}T00:00:00`));
    if (!fechaValida || !TIPOS_MANTENIMIENTO.includes(datos.tipo) ||
      datos.descripcion.length < 5 || datos.descripcion.length > 1000 ||
      datos.tecnico.length < 2 || datos.tecnico.length > 100 ||
      !RESULTADOS_MANTENIMIENTO.includes(datos.resultado)) {
      setMensaje({
        texto: 'Revisa la fecha, el tipo, la descripción, el técnico y el resultado.',
        error: true,
      });
      return;
    }

    setGuardandoMantenimiento(true);
    try {
      await equipoApi.agregarMantenimiento(equipoBitacora.id, datos);
      setFormularioMantenimiento(mantenimientoVacio());
      await cargarBitacora(equipoBitacora);
      setMensaje({ texto: 'Mantenimiento registrado en la bitácora.', error: false });
    } catch (error) {
      mostrarError(error);
    } finally {
      setGuardandoMantenimiento(false);
    }
  };

  const iconoCategoria = (categoria: string) => {
    switch (categoria) {
      case 'Computadora': return '💻';
      case 'Impresora': return '🖨️';
      case 'Proyector': return '📽️';
      case 'Router': return '📡';
      default: return '▦';
    }
  };

  const editar = (equipo: Equipo) => {
    setFormulario({
      codigo: equipo.codigo,
      nombre: equipo.nombre,
      categoria: equipo.categoria,
      estado: equipo.estado,
      ubicacion: equipo.ubicacion,
      responsable: equipo.responsable ?? '',
      observaciones: equipo.observaciones ?? '',
    });
    setIdEdicion(equipo.id);
    setMensaje(null);
    setVista('registro');
  };

  const validar = () => {
    const datos = Object.fromEntries(
      Object.entries(formulario).map(([clave, valor]) => [clave, valor.trim()]),
    ) as unknown as NuevoEquipo;

    if (!/^[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)*$/.test(datos.codigo) ||
      datos.codigo.length < 2 || datos.codigo.length > 30) {
      return 'Ingresa un código válido de 2 a 30 caracteres.';
    }
    if (datos.nombre.length < 2 || datos.nombre.length > 100) {
      return 'Ingresa un nombre de 2 a 100 caracteres.';
    }
    if (!CATEGORIAS.includes(datos.categoria)) return 'Selecciona una categoría.';
    if (!ESTADOS.includes(datos.estado)) return 'Selecciona un estado.';
    if (datos.ubicacion.length < 2 || datos.ubicacion.length > 100) {
      return 'Ingresa una ubicación de 2 a 100 caracteres.';
    }
    if (datos.responsable &&
      (datos.responsable.length < 2 || datos.responsable.length > 100)) {
      return 'El responsable debe tener entre 2 y 100 caracteres.';
    }
    if (datos.observaciones.length > 1000) {
      return 'Las observaciones no pueden superar 1000 caracteres.';
    }
    setFormulario(datos);
    return null;
  };

  const errorCampo = (campo: keyof NuevoEquipo): string | null => {
    const valor = formulario[campo].trim();
    switch (campo) {
      case 'codigo':
        return /^[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)*$/.test(valor) && valor.length >= 2 && valor.length <= 30
          ? null : 'Usa de 2 a 30 letras o números; puedes separarlos con guiones.';
      case 'nombre':
        return valor.length >= 2 && valor.length <= 100 ? null : 'El nombre debe tener entre 2 y 100 caracteres.';
      case 'categoria':
        return CATEGORIAS.includes(valor) ? null : 'Selecciona una categoría.';
      case 'estado':
        return ESTADOS.includes(valor) ? null : 'Selecciona un estado.';
      case 'ubicacion':
        return valor.length >= 2 && valor.length <= 100 ? null : 'La ubicación debe tener entre 2 y 100 caracteres.';
      case 'responsable':
        return !valor || (valor.length >= 2 && valor.length <= 100)
          ? null : 'El responsable debe tener entre 2 y 100 caracteres.';
      case 'observaciones':
        return valor.length <= 1000 ? null : 'Usa un máximo de 1000 caracteres.';
    }
    return null;
  };

  const guardar = async () => {
    setIntentoGuardar(true);
    const error = validar();
    if (error) {
      setMensaje({ texto: error, error: true });
      return;
    }

    setGuardando(true);
    try {
      if (idEdicion === null) {
        await equipoApi.agregar(formulario);
        setMensaje({ texto: 'Equipo registrado correctamente.', error: false });
      } else {
        await equipoApi.actualizar(idEdicion, formulario);
        setMensaje({ texto: 'Equipo actualizado correctamente.', error: false });
      }
      limpiar();
      await cargar();
      setVista('inventario');
    } catch (caught) {
      mostrarError(caught);
    } finally {
      setGuardando(false);
    }
  };

  const eliminar = (equipo: Equipo) => {
    Alert.alert(
      'Eliminar equipo',
      `¿Deseas eliminar ${equipo.codigo} - ${equipo.nombre}? Esta acción no se puede deshacer.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await equipoApi.eliminar(equipo.id);
              setMensaje({ texto: 'Equipo eliminado correctamente.', error: false });
              await cargar();
            } catch (caught) {
              mostrarError(caught);
            }
          },
        },
      ],
    );
  };

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLocaleLowerCase();
    return equipos.filter((equipo) =>
      (!texto ||
        `${equipo.codigo} ${equipo.nombre} ${equipo.categoria} ${equipo.ubicacion}`
          .toLocaleLowerCase()
          .includes(texto)) &&
      (!filtroEstado || equipo.estado === filtroEstado),
    );
  }, [equipos, busqueda, filtroEstado]);

  const disponibles = equipos.filter((e) => e.estado === 'Disponible').length;
  const asignados = equipos.filter((e) => e.estado === 'Asignado').length;
  const mantenimiento = equipos.filter((e) => e.estado === 'Mantenimiento').length;

  const contenidoRegistro = (
    <ScrollView
      contentContainerStyle={estilos.contenidoScroll}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={estilos.titulo}>{idEdicion === null ? 'Registrar equipo' : 'Editar equipo'}</Text>
      <Text style={estilos.subtitulo}>Completa los datos para mantener el inventario organizado.</Text>
      <Text style={estilos.ayudaObligatorios}>* Campos obligatorios</Text>

      {intentoGuardar && <Text style={estilos.resumenValidacion}>Revisa los campos marcados antes de guardar.</Text>}

      <View style={estilos.seccionFormulario}>
        <Text style={estilos.tituloSeccion}>Identificación</Text>
        <Text style={estilos.ayudaSeccion}>Código único y nombre del equipo.</Text>
        <CampoEtiqueta etiqueta="Código del equipo *" />
        <TextInput
          style={[estilos.campo, intentoGuardar && !!errorCampo('codigo') && estilos.campoError]}
          value={formulario.codigo}
          onChangeText={cambiarCampo('codigo')}
          maxLength={30}
          placeholder="Ej. EQ-001"
          autoCapitalize="characters"
          returnKeyType="next"
        />
        {intentoGuardar && <ErrorCampo texto={errorCampo('codigo')} />}

        <CampoEtiqueta etiqueta="Nombre del equipo *" />
        <TextInput
          style={[estilos.campo, intentoGuardar && !!errorCampo('nombre') && estilos.campoError]}
          value={formulario.nombre}
          onChangeText={cambiarCampo('nombre')}
          maxLength={100}
          placeholder="Ej. Computadora Dell"
          returnKeyType="next"
        />
        {intentoGuardar && <ErrorCampo texto={errorCampo('nombre')} />}

        <CampoEtiqueta etiqueta="Categoría *" />
        <View style={estilos.opciones}>
          {CATEGORIAS.map((categoria) => (
            <BotonOpcion
              key={categoria}
              texto={`${iconoCategoria(categoria)} ${categoria}`}
              seleccionado={formulario.categoria === categoria}
              onPress={() => setFormulario((actual) => ({ ...actual, categoria }))}
            />
          ))}
        </View>
        {intentoGuardar && <ErrorCampo texto={errorCampo('categoria')} />}
      </View>

      <View style={estilos.seccionFormulario}>
        <Text style={estilos.tituloSeccion}>Asignación</Text>
        <Text style={estilos.ayudaSeccion}>Define el estado actual y dónde se encuentra.</Text>
        <CampoEtiqueta etiqueta="Estado *" />
        <View style={estilos.opciones}>
          {ESTADOS.map((estado) => (
            <BotonOpcion
              key={estado}
              texto={estado}
              seleccionado={formulario.estado === estado}
              onPress={() => setFormulario((actual) => ({ ...actual, estado }))}
            />
          ))}
        </View>
        {intentoGuardar && <ErrorCampo texto={errorCampo('estado')} />}

        <CampoEtiqueta etiqueta="Ubicación *" />
        <TextInput
          style={[estilos.campo, intentoGuardar && !!errorCampo('ubicacion') && estilos.campoError]}
          value={formulario.ubicacion}
          onChangeText={cambiarCampo('ubicacion')}
          maxLength={100}
          placeholder="Ej. Laboratorio 2"
          returnKeyType="next"
        />
        {intentoGuardar && <ErrorCampo texto={errorCampo('ubicacion')} />}

        <CampoEtiqueta etiqueta="Responsable (opcional)" />
        <TextInput
          style={[estilos.campo, intentoGuardar && !!errorCampo('responsable') && estilos.campoError]}
          value={formulario.responsable}
          onChangeText={cambiarCampo('responsable')}
          maxLength={100}
          placeholder="Ej. Personal del laboratorio"
          returnKeyType="done"
        />
        {intentoGuardar && <ErrorCampo texto={errorCampo('responsable')} />}
      </View>

      <View style={estilos.seccionFormulario}>
        <Text style={estilos.tituloSeccion}>Información adicional</Text>
        <Text style={estilos.ayudaSeccion}>Agrega características útiles para futuras consultas.</Text>
        <CampoEtiqueta etiqueta="Descripción / observaciones (opcional)" />
        <TextInput
          style={[estilos.campo, estilos.area, intentoGuardar && !!errorCampo('observaciones') && estilos.campoError]}
          value={formulario.observaciones}
          onChangeText={cambiarCampo('observaciones')}
          maxLength={1000}
          multiline
          textAlignVertical="top"
          placeholder="Detalles, características o notas del equipo"
        />
        <Text style={estilos.contador}>{formulario.observaciones.length}/1000</Text>
        {intentoGuardar && <ErrorCampo texto={errorCampo('observaciones')} />}
      </View>
      {mensaje && <MensajeTexto mensaje={mensaje} />}

      <View style={estilos.accionesFormulario}>
        <Pressable style={estilos.botonCancelar} onPress={cancelarRegistro} disabled={guardando}>
          <Text style={estilos.textoCancelar}>Cancelar</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [estilos.botonPrimario, estilos.botonGuardar, (pressed || guardando) && estilos.botonPresionado]}
          onPress={guardar}
          disabled={guardando}
        >
          <Text style={estilos.textoBoton}>
            {guardando ? 'Guardando…' : idEdicion === null ? 'Guardar equipo' : 'Actualizar equipo'}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );

  return (
    <SafeAreaView style={estilos.pantalla}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={estilos.pantalla}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={estilos.encabezado}>
          <Pressable
            style={estilos.botonMenu}
            onPress={() => setMenuVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Abrir menú de navegación"
          >
            <Text style={estilos.iconoMenu}>☰</Text>
          </Pressable>
          <View style={estilos.encabezadoTexto}>
            <Text style={estilos.marca}>SIET</Text>
            <Text style={estilos.tituloEncabezado}>
              {vista === 'inicio' ? 'Panel principal'
                : vista === 'registro' ? 'Registro de equipo'
                  : vista === 'inventario' ? 'Inventario'
                    : vista === 'bitacora' ? 'Bitácora de mantenimiento' : 'Auditoría'}
            </Text>
          </View>
          <View style={estilos.espaciadorEncabezado} />
        </View>

        {vista === 'inicio' && (
          <ScrollView contentContainerStyle={estilos.contenidoScroll}>
            <Text style={estilos.titulo}>Hola, bienvenido</Text>
            <Text style={estilos.subtitulo}>Resumen de tus equipos tecnológicos.</Text>
            {mensaje && <MensajeTexto mensaje={mensaje} />}
            <View style={estilos.estadisticas}>
              <TarjetaEstadistica titulo="Total" valor={equipos.length} color="#2563EB" />
              <TarjetaEstadistica titulo="Disponibles" valor={disponibles} color="#15803D" />
              <TarjetaEstadistica titulo="Asignados" valor={asignados} color="#7C3AED" />
              <TarjetaEstadistica titulo="Mantenimiento" valor={mantenimiento} color="#B45309" />
            </View>
            <Pressable style={estilos.botonPrimario} onPress={nuevo}>
              <Text style={estilos.textoBoton}>+ Registrar equipo</Text>
            </Pressable>
            <Pressable style={estilos.botonSecundario} onPress={() => setVista('inventario')}>
              <Text style={estilos.textoSecundario}>Ver inventario</Text>
            </Pressable>
          </ScrollView>
        )}

        {vista === 'registro' && contenidoRegistro}

        {vista === 'inventario' && (
          <FlatList
            data={filtrados}
            keyExtractor={(equipo) => String(equipo.id)}
            refreshing={cargando}
            onRefresh={cargar}
            contentContainerStyle={estilos.contenidoLista}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              <View>
                <Text style={estilos.titulo}>Inventario</Text>
                <TextInput
                  style={estilos.campo}
                  value={busqueda}
                  onChangeText={setBusqueda}
                  placeholder="Buscar código, nombre o ubicación"
                  autoCapitalize="none"
                />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.filtros}>
                  <BotonOpcion texto="Todos" seleccionado={!filtroEstado} onPress={() => setFiltroEstado('')} />
                  {ESTADOS.map((estado) => (
                    <BotonOpcion key={estado} texto={estado} seleccionado={filtroEstado === estado} onPress={() => setFiltroEstado(estado)} />
                  ))}
                </ScrollView>
                {mensaje && <MensajeTexto mensaje={mensaje} />}
                <Text style={estilos.subtitulo}>
                  Mostrando {filtrados.length} de {equipos.length} equipos
                </Text>
              </View>
            }
            ListEmptyComponent={
              <Text style={estilos.vacio}>
                {cargando
                  ? 'Cargando equipos…'
                  : equipos.length
                    ? 'No hay equipos que coincidan.'
                    : 'Todavía no hay equipos registrados.'}
              </Text>
            }
            renderItem={({ item }) => (
              <View style={estilos.tarjeta}>
                <Pressable
                  style={({ pressed }) => [pressed && estilos.tarjetaPresionada]}
                  onPress={() => setEquipoSeleccionado(item)}
                  accessibilityRole="button"
                  accessibilityLabel={`Ver detalles del equipo ${item.codigo}, ${item.nombre}`}
                >
                  <View style={estilos.cabeceraTarjeta}>
                    <View style={estilos.iconoEquipo}>
                      <Text style={estilos.emojiEquipo} accessibilityElementsHidden>{iconoCategoria(item.categoria)}</Text>
                    </View>
                    <View style={estilos.datosTarjeta}>
                      <Text style={estilos.codigo}>{item.codigo}</Text>
                      <Text style={estilos.nombre}>{item.nombre}</Text>
                      <Text style={estilos.detalle}>{item.categoria}</Text>
                    </View>
                    <Text style={[estilos.estado, estilosEstado(item.estado)]}>{item.estado}</Text>
                  </View>
                  <Text style={estilos.ayudaTarjeta}>Pulsa para ver todos los detalles</Text>
                </Pressable>
                <View style={estilos.accionesTarjeta}>
                  <Pressable style={estilos.botonEditar} onPress={() => editar(item)}>
                    <Text style={estilos.textoEditar}>Editar</Text>
                  </Pressable>
                  <Pressable style={estilos.botonBitacora} onPress={() => abrirBitacora(item)}>
                    <Text style={estilos.textoBitacora}>Bitácora</Text>
                  </Pressable>
                </View>
              </View>
            )}
          />
        )}

        {vista === 'bitacora' && (
          <ScrollView contentContainerStyle={estilos.contenidoScroll} keyboardShouldPersistTaps="handled">
            <Text style={estilos.titulo}>Bitácora de mantenimiento</Text>
            {equipoBitacora ? (
              <>
                <Text style={estilos.subtitulo}>
                  {equipoBitacora.codigo} · {equipoBitacora.nombre}
                </Text>
                <Pressable style={estilos.botonSecundario} onPress={() => {
                  setEquipoBitacora(null);
                  setMantenimientos([]);
                  setMensaje(null);
                }}>
                  <Text style={estilos.textoSecundario}>Elegir otro equipo</Text>
                </Pressable>

                <View style={estilos.seccionFormulario}>
                  <Text style={estilos.tituloSeccion}>Registrar mantenimiento</Text>
                  <CampoEtiqueta etiqueta="Fecha (AAAA-MM-DD) *" />
                  <TextInput
                    style={estilos.campo}
                    value={formularioMantenimiento.fecha}
                    onChangeText={(fecha) => setFormularioMantenimiento(actual => ({ ...actual, fecha }))}
                    placeholder="2026-12-08"
                    autoCapitalize="none"
                  />
                  <CampoEtiqueta etiqueta="Tipo *" />
                  <View style={estilos.opciones}>
                    {TIPOS_MANTENIMIENTO.map(tipo => (
                      <BotonOpcion
                        key={tipo}
                        texto={tipo}
                        seleccionado={formularioMantenimiento.tipo === tipo}
                        onPress={() => setFormularioMantenimiento(actual => ({ ...actual, tipo }))}
                      />
                    ))}
                  </View>
                  <CampoEtiqueta etiqueta="Trabajo realizado *" />
                  <TextInput
                    style={[estilos.campo, estilos.area]}
                    value={formularioMantenimiento.descripcion}
                    onChangeText={(descripcion) => setFormularioMantenimiento(actual => ({ ...actual, descripcion }))}
                    maxLength={1000}
                    multiline
                    textAlignVertical="top"
                    placeholder="Describe las tareas realizadas"
                  />
                  <CampoEtiqueta etiqueta="Técnico responsable *" />
                  <TextInput
                    style={estilos.campo}
                    value={formularioMantenimiento.tecnico}
                    onChangeText={(tecnico) => setFormularioMantenimiento(actual => ({ ...actual, tecnico }))}
                    maxLength={100}
                    placeholder="Nombre del técnico"
                  />
                  <CampoEtiqueta etiqueta="Resultado *" />
                  <View style={estilos.opciones}>
                    {RESULTADOS_MANTENIMIENTO.map(resultado => (
                      <BotonOpcion
                        key={resultado}
                        texto={resultado}
                        seleccionado={formularioMantenimiento.resultado === resultado}
                        onPress={() => setFormularioMantenimiento(actual => ({ ...actual, resultado }))}
                      />
                    ))}
                  </View>
                  <Pressable
                    style={[estilos.botonPrimario, guardandoMantenimiento && estilos.botonPresionado]}
                    onPress={() => void guardarMantenimiento()}
                    disabled={guardandoMantenimiento}
                  >
                    <Text style={estilos.textoBoton}>
                      {guardandoMantenimiento ? 'Guardando…' : 'Guardar mantenimiento'}
                    </Text>
                  </Pressable>
                </View>
                <Text style={estilos.tituloSeccion}>Historial</Text>
                {cargandoBitacora ? <Text style={estilos.subtitulo}>Cargando historial…</Text> : null}
                {!cargandoBitacora && mantenimientos.length === 0
                  ? <Text style={estilos.vacio}>Todavía no hay mantenimientos registrados.</Text>
                  : mantenimientos.map(item => (
                    <View key={item.id} style={estilos.tarjeta}>
                      <View style={estilos.cabeceraHistorial}>
                        <Text style={estilos.codigo}>{item.fecha} · {item.tipo}</Text>
                        <Text style={[estilos.estado, estilosEstado(item.resultado)]}>{item.resultado}</Text>
                      </View>
                      <Text style={estilos.detalle}>Técnico: {item.tecnico}</Text>
                      <Text style={estilos.detalle}>{item.descripcion}</Text>
                    </View>
                  ))}
              </>
            ) : (
              <>
                <Text style={estilos.subtitulo}>Selecciona el equipo para ver o registrar su historial.</Text>
                {equipos.map(equipo => (
                  <Pressable
                    key={equipo.id}
                    style={estilos.tarjeta}
                    onPress={() => abrirBitacora(equipo)}
                  >
                    <Text style={estilos.codigo}>{equipo.codigo}</Text>
                    <Text style={estilos.nombre}>{equipo.nombre}</Text>
                    <Text style={estilos.detalle}>{equipo.categoria} · {equipo.ubicacion}</Text>
                  </Pressable>
                ))}
                {equipos.length === 0 && <Text style={estilos.vacio}>No hay equipos registrados.</Text>}
              </>
            )}
            {mensaje && <MensajeTexto mensaje={mensaje} />}
          </ScrollView>
        )}

        {vista === 'auditoria' && (
          <FlatList
            data={auditoria}
            keyExtractor={item => String(item.id)}
            refreshing={cargandoAuditoria}
            onRefresh={() => void cargarAuditoria()}
            contentContainerStyle={estilos.contenidoLista}
            ListHeaderComponent={
              <View>
                <Text style={estilos.titulo}>Auditoría del sistema</Text>
                <Text style={estilos.subtitulo}>Movimientos de equipos y mantenimientos.</Text>
                {mensaje && <MensajeTexto mensaje={mensaje} />}
              </View>
            }
            ListEmptyComponent={
              <Text style={estilos.vacio}>
                {cargandoAuditoria ? 'Cargando auditoría…' : 'Todavía no hay movimientos registrados.'}
              </Text>
            }
            renderItem={({ item }) => (
              <View style={estilos.tarjeta}>
                <View style={estilos.cabeceraHistorial}>
                  <Text style={estilos.codigo}>{item.accion} · {item.entidad}</Text>
                  <Text style={estilos.detalle}>Equipo {item.equipo_id ?? '—'}</Text>
                </View>
                <Text style={estilos.detalle}>{new Date(item.fecha).toLocaleString()}</Text>
                <Text style={estilos.detalle}>
                  {JSON.stringify(item.detalle, null, 2)}
                </Text>
              </View>
            )}
          />
        )}

      </KeyboardAvoidingView>

      <Modal
        visible={menuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuVisible(false)}
      >
        <View style={estilos.fondoMenu}>
          <Pressable
            style={estilos.cerrarFondoMenu}
            onPress={() => setMenuVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="Cerrar menú"
          />
          <View style={estilos.menuLateral}>
            <View style={estilos.cabeceraMenu}>
              <View style={estilos.logoMenu}><Text style={estilos.logoTexto}>S</Text></View>
              <View>
                <Text style={estilos.tituloMenu}>SIET</Text>
                <Text style={estilos.subtituloMenu}>Inventario tecnológico</Text>
              </View>
              <Pressable
                style={estilos.cerrarMenu}
                onPress={() => setMenuVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Cerrar menú"
              >
                <Text style={estilos.cerrarMenuTexto}>×</Text>
              </Pressable>
            </View>
            <Text style={estilos.etiquetaMenu}>GESTIÓN DE EQUIPOS</Text>
            <OpcionMenu icono="⌂" texto="Panel principal" activo={vista === 'inicio'} onPress={() => navegar('inicio')} />
            <OpcionMenu icono="＋" texto="Registrar equipo" activo={vista === 'registro'} onPress={nuevo} />
            <OpcionMenu icono="▦" texto="Consultar inventario" activo={vista === 'inventario'} onPress={() => navegar('inventario')} />
            <OpcionMenu icono="↻" texto="Bitácora de mantenimiento" activo={vista === 'bitacora'} onPress={() => navegar('bitacora')} />
            <OpcionMenu icono="◷" texto="Auditoría" activo={vista === 'auditoria'} onPress={() => navegar('auditoria')} />
            <Text style={estilos.pieMenu}>Control y organización de tus equipos</Text>
          </View>
        </View>
      </Modal>

      <Modal
        visible={equipoSeleccionado !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEquipoSeleccionado(null)}
      >
        {equipoSeleccionado && (
          <View style={estilos.fondoDetalle}>
            <Pressable
              style={estilos.cerrarFondoDetalle}
              onPress={() => setEquipoSeleccionado(null)}
              accessibilityRole="button"
              accessibilityLabel="Cerrar detalles"
            />
            <View style={estilos.modalEquipo}>
              <ScrollView
                contentContainerStyle={estilos.contenidoModalEquipo}
                showsVerticalScrollIndicator={false}
              >
                <View style={estilos.cabeceraModalEquipo}>
                  <View style={estilos.iconoModalEquipo}>
                    <Text style={estilos.emojiModalEquipo} accessibilityElementsHidden>
                      {iconoCategoria(equipoSeleccionado.categoria)}
                    </Text>
                  </View>
                  <View style={estilos.datosModalEquipo}>
                    <Text style={estilos.codigo}>{equipoSeleccionado.codigo}</Text>
                    <Text style={estilos.nombreModalEquipo}>{equipoSeleccionado.nombre}</Text>
                    <Text style={[estilos.estado, estilosEstado(equipoSeleccionado.estado)]}>
                      {equipoSeleccionado.estado}
                    </Text>
                  </View>
                  <Pressable
                    style={estilos.cerrarDetalle}
                    onPress={() => setEquipoSeleccionado(null)}
                    accessibilityRole="button"
                    accessibilityLabel="Cerrar detalles del equipo"
                  >
                    <Text style={estilos.cerrarDetalleTexto}>×</Text>
                  </Pressable>
                </View>
                <View style={estilos.camposModalEquipo}>
                  <CampoDetalle etiqueta="Categoría" valor={equipoSeleccionado.categoria} />
                  <CampoDetalle etiqueta="Ubicación" valor={equipoSeleccionado.ubicacion} />
                  <CampoDetalle etiqueta="Responsable" valor={equipoSeleccionado.responsable || 'Sin asignar'} />
                  <CampoDetalle
                    etiqueta="Descripción / observaciones"
                    valor={equipoSeleccionado.observaciones || 'No hay descripción registrada.'}
                    ancho
                  />
                </View>
                <View style={estilos.accionesModalEquipo}>
                  <Pressable
                    style={estilos.botonEditar}
                    onPress={() => {
                      const equipo = equipoSeleccionado;
                      setEquipoSeleccionado(null);
                      editar(equipo);
                    }}
                  >
                    <Text style={estilos.textoEditar}>Editar equipo</Text>
                  </Pressable>
                  <Pressable
                    style={estilos.botonBitacora}
                    onPress={() => {
                      const equipo = equipoSeleccionado;
                      setEquipoSeleccionado(null);
                      abrirBitacora(equipo);
                    }}
                  >
                    <Text style={estilos.textoBitacora}>Bitácora</Text>
                  </Pressable>
                  <Pressable
                    style={estilos.botonEliminar}
                    onPress={() => {
                      const equipo = equipoSeleccionado;
                      setEquipoSeleccionado(null);
                      eliminar(equipo);
                    }}
                  >
                    <Text style={estilos.textoEliminar}>Eliminar equipo</Text>
                  </Pressable>
                </View>
              </ScrollView>
            </View>
          </View>
        )}
      </Modal>
    </SafeAreaView>
  );
}

function CampoEtiqueta({ etiqueta }: { etiqueta: string }) {
  return <Text style={estilos.etiqueta}>{etiqueta}</Text>;
}

function ErrorCampo({ texto }: { texto: string | null }) {
  if (!texto) return null;
  return <Text style={estilos.errorCampo} accessibilityLiveRegion="polite">{texto}</Text>;
}

function BotonOpcion({ texto, seleccionado, onPress }: { texto: string; seleccionado: boolean; onPress: () => void }) {
  return (
    <Pressable
      style={[estilos.opcion, seleccionado && estilos.opcionSeleccionada]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: seleccionado }}
    >
      <Text style={[estilos.textoOpcion, seleccionado && estilos.textoOpcionSeleccionada]}>{texto}</Text>
    </Pressable>
  );
}

function OpcionMenu({ icono, texto, activo, onPress }: { icono: string; texto: string; activo: boolean; onPress: () => void }) {
  return (
    <Pressable
      style={[estilos.opcionMenu, activo && estilos.opcionMenuActiva]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: activo }}
    >
      <Text style={[estilos.iconoOpcionMenu, activo && estilos.textoOpcionMenuActivo]}>{icono}</Text>
      <Text style={[estilos.textoOpcionMenu, activo && estilos.textoOpcionMenuActivo]}>{texto}</Text>
    </Pressable>
  );
}

function CampoDetalle({ etiqueta, valor, ancho = false }: { etiqueta: string; valor: string; ancho?: boolean }) {
  return (
    <View style={[estilos.campoDetalle, ancho && estilos.campoDetalleAncho]}>
      <Text style={estilos.etiquetaDetalle}>{etiqueta}</Text>
      <Text style={estilos.valorDetalle}>{valor}</Text>
    </View>
  );
}

function TarjetaEstadistica({ titulo, valor, color }: { titulo: string; valor: number; color: string }) {
  return (
    <View style={[estilos.tarjetaEstadistica, { borderTopColor: color }]}>
      <Text style={estilos.numero}>{valor}</Text>
      <Text style={estilos.tituloEstadistica}>{titulo}</Text>
    </View>
  );
}

function MensajeTexto({ mensaje }: { mensaje: Mensaje }) {
  if (!mensaje) return null;
  return (
    <Text style={[estilos.mensaje, mensaje.error ? estilos.mensajeError : estilos.mensajeExito]} accessibilityLiveRegion="polite">
      {mensaje.texto}
    </Text>
  );
}

function estilosEstado(estado: string) {
  if (estado === 'Disponible' || estado === 'Operativo') return { backgroundColor: '#DCFCE7', color: '#166534' };
  if (estado === 'Asignado') return { backgroundColor: '#EDE9FE', color: '#5B21B6' };
  if (estado === 'Fuera de servicio') return { backgroundColor: '#FEE2E2', color: '#991B1B' };
  return { backgroundColor: '#FEF3C7', color: '#92400E' };
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: '#F4F7FB' },
  encabezado: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  botonMenu: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#EFF4FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconoMenu: { color: '#1D4ED8', fontSize: 22, fontWeight: '700' },
  encabezadoTexto: { flex: 1, marginLeft: 13 },
  tituloEncabezado: { color: '#172033', fontSize: 16, fontWeight: '800', marginTop: 1 },
  espaciadorEncabezado: { width: 44 },
  contenidoScroll: { padding: 20, paddingBottom: 32 },
  contenidoLista: { padding: 20, paddingBottom: 32 },
  marca: { color: '#2563EB', fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  titulo: { color: '#172033', fontSize: 26, fontWeight: '800', marginBottom: 6 },
  subtitulo: { color: '#64748B', fontSize: 15, marginBottom: 14 },
  ayudaObligatorios: { color: '#64748B', fontSize: 12, marginBottom: 12 },
  resumenValidacion: {
    color: '#991B1B',
    backgroundColor: '#FEF2F2',
    borderRadius: 9,
    padding: 11,
    fontSize: 13,
    marginBottom: 12,
  },
  seccionFormulario: {
    padding: 16,
    marginBottom: 12,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  tituloSeccion: { color: '#172033', fontSize: 16, fontWeight: '800' },
  ayudaSeccion: { color: '#64748B', fontSize: 12, marginTop: 3 },
  etiqueta: { color: '#334155', fontSize: 15, fontWeight: '700', marginTop: 12, marginBottom: 6 },
  campo: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    color: '#172033',
    fontSize: 16,
  },
  campoError: { borderColor: '#DC2626', backgroundColor: '#FFFAFA' },
  errorCampo: { color: '#B91C1C', fontSize: 12, marginTop: 5 },
  area: { minHeight: 100, paddingTop: 12 },
  contador: { color: '#94A3B8', fontSize: 11, textAlign: 'right', marginTop: 5 },
  opciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcion: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  opcionSeleccionada: { borderColor: '#2563EB', backgroundColor: '#DBEAFE' },
  textoOpcion: { color: '#475569', fontWeight: '600' },
  textoOpcionSeleccionada: { color: '#1D4ED8' },
  filtros: { gap: 8, paddingVertical: 4, marginBottom: 8 },
  botonPrimario: {
    minHeight: 50,
    marginTop: 18,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonPresionado: { opacity: 0.7 },
  textoBoton: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  accionesFormulario: { flexDirection: 'row', gap: 10, marginTop: 4 },
  botonGuardar: { flex: 1, marginTop: 0 },
  botonCancelar: {
    flex: 1,
    minHeight: 50,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoCancelar: { color: '#334155', fontSize: 15, fontWeight: '700' },
  botonSecundario: {
    minHeight: 48,
    marginTop: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoSecundario: { color: '#334155', fontSize: 16, fontWeight: '700' },
  mensaje: { marginTop: 12, padding: 12, borderRadius: 8, fontSize: 15 },
  mensajeExito: { backgroundColor: '#DCFCE7', color: '#166534' },
  mensajeError: { backgroundColor: '#FEE2E2', color: '#991B1B' },
  estadisticas: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  tarjetaEstadistica: {
    width: '48%',
    minHeight: 92,
    borderRadius: 10,
    borderTopWidth: 4,
    backgroundColor: '#FFFFFF',
    padding: 14,
  },
  numero: { color: '#172033', fontSize: 26, fontWeight: '800' },
  tituloEstadistica: { color: '#64748B', fontSize: 13, marginTop: 4 },
  tarjeta: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 15,
    marginBottom: 10,
  },
  tarjetaPresionada: { opacity: 0.78 },
  accionesTarjeta: { flexDirection: 'row', gap: 8, marginTop: 12 },
  cabeceraTarjeta: { flexDirection: 'row', alignItems: 'center' },
  iconoEquipo: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#EFF4FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  emojiEquipo: { fontSize: 24 },
  datosTarjeta: { flex: 1, paddingRight: 8, minWidth: 0 },
  codigo: { color: '#2563EB', fontSize: 13, fontWeight: '800' },
  nombre: { color: '#172033', fontSize: 15, fontWeight: '800', marginTop: 2 },
  estado: { borderRadius: 12, paddingHorizontal: 9, paddingVertical: 5, overflow: 'hidden', fontSize: 12, fontWeight: '700' },
  detalle: { color: '#475569', fontSize: 14, marginTop: 5 },
  ayudaTarjeta: { color: '#94A3B8', fontSize: 11, marginTop: 11 },
  acciones: { flexDirection: 'row', gap: 8, marginTop: 12 },
  botonEditar: { flex: 1, minHeight: 44, borderRadius: 8, backgroundColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center' },
  textoEditar: { color: '#1D4ED8', fontWeight: '800' },
  botonBitacora: { flex: 1, minHeight: 44, borderRadius: 8, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center' },
  textoBitacora: { color: '#92400E', fontWeight: '800' },
  botonEliminar: { flex: 1, minHeight: 44, borderRadius: 8, backgroundColor: '#FEE2E2', alignItems: 'center', justifyContent: 'center' },
  textoEliminar: { color: '#991B1B', fontWeight: '800' },
  vacio: { color: '#64748B', textAlign: 'center', marginTop: 20, fontStyle: 'italic' },
  cabeceraHistorial: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 },

  fondoMenu: {
    flex: 1,
    flexDirection: 'row-reverse',
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
  },
  cerrarFondoMenu: { flex: 1 },
  menuLateral: {
    width: '84%',
    maxWidth: 340,
    paddingTop: 56,
    paddingHorizontal: 20,
    paddingBottom: 24,
    backgroundColor: '#FFFFFF',
  },
  cabeceraMenu: { flexDirection: 'row', alignItems: 'center', marginBottom: 34 },
  logoMenu: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#315DE0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  logoTexto: { color: '#FFFFFF', fontSize: 23, fontWeight: '800' },
  tituloMenu: { color: '#172033', fontSize: 18, fontWeight: '800' },
  subtituloMenu: { color: '#64748B', fontSize: 11 },
  cerrarMenu: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 'auto',
  },
  cerrarMenuTexto: { color: '#475569', fontSize: 25, lineHeight: 28 },
  etiquetaMenu: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 10,
    marginLeft: 4,
  },
  opcionMenu: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderRadius: 11,
    marginBottom: 6,
  },
  opcionMenuActiva: { backgroundColor: '#EFF4FF' },
  iconoOpcionMenu: {
    width: 30,
    color: '#64748B',
    fontSize: 21,
    fontWeight: '700',
  },
  textoOpcionMenu: { color: '#475569', fontSize: 14, fontWeight: '600' },
  textoOpcionMenuActivo: { color: '#2453CC' },
  pieMenu: { marginTop: 'auto', paddingTop: 20, color: '#94A3B8', fontSize: 12 },

  fondoDetalle: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
  },
  cerrarFondoDetalle: { ...StyleSheet.absoluteFill },
  modalEquipo: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '86%',
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  contenidoModalEquipo: { padding: 20 },
  cabeceraModalEquipo: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 22 },
  iconoModalEquipo: {
    width: 54,
    height: 54,
    borderRadius: 15,
    backgroundColor: '#EFF4FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  emojiModalEquipo: { fontSize: 27 },
  datosModalEquipo: { flex: 1, gap: 5 },
  nombreModalEquipo: { color: '#172033', fontSize: 18, fontWeight: '800' },
  cerrarDetalle: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cerrarDetalleTexto: { color: '#475569', fontSize: 24, lineHeight: 27 },
  camposModalEquipo: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  campoDetalle: {
    width: '48%',
    minHeight: 68,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    marginBottom: 10,
  },
  campoDetalleAncho: { width: '100%' },
  etiquetaDetalle: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 5,
  },
  valorDetalle: { color: '#26384E', fontSize: 14, lineHeight: 20 },
  accionesModalEquipo: { gap: 8, marginTop: 8 },
});
