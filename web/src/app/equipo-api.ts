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
    detalle: unknown;
    fecha: string;
}

@Injectable({
    providedIn: 'root'
})
export class EquipoApi {
    private readonly http = inject(HttpClient);

    private readonly url = `${API_BASE_URL}/api/equipos`;

    listar() {
        return this.http.get<Equipo[]>(this.url);
    }

    obtener(id: number) {
        return this.http.get<Equipo>(`${this.url}/${id}`);
    }

    agregar(equipo: NuevoEquipo) {
        return this.http.post<Equipo>(this.url, equipo);
    }

    actualizar(id: number, equipo: NuevoEquipo) {
        return this.http.put<Equipo>(
            `${this.url}/${id}`,
            equipo
        );
    }

    eliminar(id: number) {
        return this.http.delete<void>(`${this.url}/${id}`);
    }

    listarMantenimientos(equipoId: number) {
        return this.http.get<Mantenimiento[]>(
            `${this.url}/${equipoId}/mantenimientos`
        );
    }

    agregarMantenimiento(equipoId: number, mantenimiento: NuevoMantenimiento) {
        return this.http.post<Mantenimiento>(
            `${this.url}/${equipoId}/mantenimientos`,
            mantenimiento
        );
    }

    listarAuditoria() {
        return this.http.get<Auditoria[]>(`${API_BASE_URL}/api/auditoria`);
    }
}
