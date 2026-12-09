const URL_API =
  process.env.EXPO_PUBLIC_API_URL ??
  'http://192.168.100.5:3000/api/equipos';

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

export class ErrorApi extends Error {
  errores: string[];

  constructor(errores: string[]) {
    super(errores.join('\n'));
    this.errores = errores;
  }
}

async function solicitar<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const respuesta = await fetch(URL_API + ruta, {
    ...opciones,
    headers: { 'Content-Type': 'application/json', ...(opciones.headers ?? {}) },
  });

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
};
