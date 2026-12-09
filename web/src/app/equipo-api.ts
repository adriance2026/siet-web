// Servicio de comunicación con la API REST de SIET.

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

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

@Injectable({
    providedIn: 'root'
})
export class EquipoApi {
    private readonly http = inject(HttpClient);

    private readonly url = '/api/equipos';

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
}