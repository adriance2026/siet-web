// Servicio de comunicación con la API REST de SIET.

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

declare global {
    interface Window {
        SIET_CONFIG?: {
            apiBaseUrl?: string;
        };
    }
}

const API_BASE_URL =
    window.SIET_CONFIG?.apiBaseUrl?.trim().replace(/\/+$/, '') ?? '';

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

export interface InformeEquipo {
    equipo: Equipo;
    mantenimientos: Mantenimiento[];
}

export interface Mantenimiento {
    id: number;
    equipo_id: number;
    fecha: string;
    tipo: string;
    descripcion: string;
    tecnico: string;
    resultado: string;
}

export interface Auditoria {
    id: number;
    accion: 'CREAR' | 'ACTUALIZAR' | 'ELIMINAR';
    entidad: 'EQUIPO' | 'MANTENIMIENTO';
    entidad_id: number | null;
    equipo_id: number | null;
    usuario_id: number | null;
    usuario: string | null;
    detalle: unknown;
    fecha: string;
    ip: string | null;
}

export interface Usuario {
    id: number;
    username: string;
    nombre: string;
    rol: 'ADMIN' | 'USUARIO';
    activo: boolean;
    fecha_creacion: string;
}

export interface NuevoUsuario {
    username: string;
    nombre: string;
    password: string;
}

@Injectable({
    providedIn: 'root'
})
export class EquipoApi {
    private readonly http = inject(HttpClient);

    private readonly url = `${API_BASE_URL}/api/equipos`;
    private readonly authUrl = `${API_BASE_URL}/api/auth`;
    private readonly opciones = { withCredentials: true };

    iniciarSesion(credenciales: { username: string; password: string }) {
        return this.http.post<Usuario>(
            `${this.authUrl}/login`,
            credenciales,
            this.opciones
        );
    }

    sesionActual() {
        return this.http.get<Usuario>(`${this.authUrl}/me`, this.opciones);
    }

    cerrarSesion() {
        return this.http.post<void>(`${this.authUrl}/logout`, {}, this.opciones);
    }

    listarUsuarios() {
        return this.http.get<Usuario[]>(`${this.authUrl}/usuarios`, this.opciones);
    }

    crearUsuario(usuario: NuevoUsuario) {
        return this.http.post<Usuario>(`${this.authUrl}/usuarios`, usuario, this.opciones);
    }

    listar() {
        return this.http.get<Equipo[]>(this.url, this.opciones);
    }

    informePublico(id: number) {
        return this.http.get<InformeEquipo>(`${API_BASE_URL}/api/public/informes/${id}`);
    }

    obtener(id: number) {
        return this.http.get<Equipo>(`${this.url}/${id}`, this.opciones);
    }

    agregar(equipo: NuevoEquipo) {
        return this.http.post<Equipo>(this.url, equipo, this.opciones);
    }

    actualizar(id: number, equipo: NuevoEquipo) {
        return this.http.put<Equipo>(
            `${this.url}/${id}`,
            equipo,
            this.opciones
        );
    }

    eliminar(id: number) {
        return this.http.delete<void>(`${this.url}/${id}`, this.opciones);
    }

    listarMantenimientos(equipoId: number) {
        return this.http.get<Mantenimiento[]>(
            `${this.url}/${equipoId}/mantenimientos`,
            this.opciones
        );
    }

    agregarMantenimiento(equipoId: number, mantenimiento: NuevoMantenimiento) {
        return this.http.post<Mantenimiento>(
            `${this.url}/${equipoId}/mantenimientos`,
            mantenimiento,
            this.opciones
        );
    }

    listarAuditoria() {
        return this.http.get<Auditoria[]>(`${API_BASE_URL}/api/auditoria`, this.opciones);
    }
}
