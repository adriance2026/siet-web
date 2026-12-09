import Constants from 'expo-constants';
import { Platform } from 'react-native';

const URL_API =
  process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '') ||
  urlApiDelServidorExpo();

function urlApiDelServidorExpo(): string {
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    try {
      const host = new URL(`http://${hostUri}`).hostname;
      if (host && host !== 'localhost' && host !== '127.0.0.1') {
        return `http://${host}:3000/api/equipos`;
      }
    } catch {
      // Si Expo no proporciona una dirección válida, se usa el host local apropiado.
    }
  }

  const hostLocal = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
  return `http://${hostLocal}:3000/api/equipos`;
}

export interface NuevoEquipo {
  codigo: string;
  nombre: string;
  categoria: string;
  estado: string;
  ubicacion: string;
  responsable: string;
  observaciones: string;
}

export interface Equipo {
  id: number;
  codigo: string;
  nombre: string;
  categoria: string;
  estado: string;
  ubicacion: string;
  responsable: string | null;
  observaciones: string | null;
}

export interface NuevoMantenimiento {
  fecha: string;
  tipo: string;
  descripcion: string;
  tecnico: string;
  resultado: string;
}

export interface Mantenimiento extends NuevoMantenimiento {
  id: number;
  equipo_id: number;
}

export interface Auditoria {
  id: number;
  accion: 'CREAR' | 'ACTUALIZAR' | 'ELIMINAR';
  entidad: 'EQUIPO' | 'MANTENIMIENTO';
  entidad_id: number | null;
  equipo_id: number | null;
  detalle: Record<string, unknown>;
  fecha: string;
}

export class ErrorApi extends Error {
  errores: string[];

  constructor(errores: string[]) {
    super(errores.join('\n'));
    this.errores = errores;
  }
}

async function solicitar<T>(
  ruta: string,
  opciones: RequestInit = {},
  baseUrl = URL_API,
): Promise<T> {
  let respuesta: Response;
  try {
    respuesta = await fetch(baseUrl + ruta, {
      ...opciones,
      headers: { 'Content-Type': 'application/json', ...(opciones.headers ?? {}) },
    });
  } catch {
    throw new ErrorApi([
      `No se pudo conectar con la API en ${baseUrl}. Verifica que el servidor esté activo y que el dispositivo esté en la misma red. Si es necesario, configura EXPO_PUBLIC_API_URL.`,
    ]);
  }

  if (respuesta.status === 204) return undefined as T;

  let cuerpo: { errores?: string[] };
  try {
    cuerpo = await respuesta.json();
  } catch {
    cuerpo = { errores: ['La respuesta del servidor no es válida.'] };
  }

  if (!respuesta.ok) {
    throw new ErrorApi(
      Array.isArray(cuerpo.errores) && cuerpo.errores.length
        ? cuerpo.errores
        : ['Error inesperado del servidor.'],
    );
  }

  return cuerpo as T;
}

export const equipoApi = {
  listar: () => solicitar<Equipo[]>(''),
  agregar: (equipo: NuevoEquipo) =>
    solicitar<Equipo>('', { method: 'POST', body: JSON.stringify(equipo) }),
  actualizar: (id: number, equipo: NuevoEquipo) =>
    solicitar<Equipo>(`/${id}`, { method: 'PUT', body: JSON.stringify(equipo) }),
  eliminar: (id: number) =>
    solicitar<void>(`/${id}`, { method: 'DELETE' }),
  listarMantenimientos: (equipoId: number) =>
    solicitar<Mantenimiento[]>(`/${equipoId}/mantenimientos`),
  agregarMantenimiento: (equipoId: number, mantenimiento: NuevoMantenimiento) =>
    solicitar<Mantenimiento>(`/${equipoId}/mantenimientos`, {
      method: 'POST',
      body: JSON.stringify(mantenimiento),
    }),
  listarAuditoria: () =>
    solicitar<Auditoria[]>(
      '',
      {},
      URL_API.replace(/\/equipos\/?$/, '/auditoria'),
    ),
};
