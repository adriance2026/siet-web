// Pantallas de SIET. Requiere el servicio equipo-api.ts.
import { Component, ElementRef, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { MessageService } from 'primeng/api';
import { Toast } from 'primeng/toast';
import { Auditoria, Equipo, EquipoApi, Mantenimiento, Usuario } from './equipo-api';

type Vista = 'inicio' | 'registro' | 'inventario' | 'bitacora' | 'auditoria' | 'informe' | 'usuarios';

// Validar el texto después de quitar espacios externos, como hace la API.
function textoValido(minimo: number, maximo: number, obligatorio = false, multilinea = false): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const texto = String(control.value ?? '').trim();
    if (!texto) return obligatorio ? { texto: true } : null;
    const controles = multilinea
      ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/
      : /[\u0000-\u001F\u007F]/;
    return texto.length < minimo || texto.length > maximo || controles.test(texto)
      ? { texto: true } : null;
  };
}



@Component({
  selector: 'app-root',
  imports: [ReactiveFormsModule, Toast],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit {

  @ViewChild('dialogoEliminar', { static: true })
  private dialogoEliminar!: ElementRef<HTMLDialogElement>;
  protected readonly equipoPorEliminar = signal<Equipo | null>(null);
  protected readonly errorEliminacion = signal('');
  private elementoAnterior: HTMLElement | null = null;

  private readonly api = inject(EquipoApi);
  private readonly fb = inject(FormBuilder);
  private readonly messageService = inject(MessageService);

  protected readonly vista = signal<Vista>('inicio');
  protected readonly equipos = signal<Equipo[]>([]);
  protected readonly cargando = signal(false);
  protected readonly guardando = signal(false);
  protected readonly eliminando = signal(false);
  protected readonly ocupado = computed(() => this.cargando() || this.guardando() || this.eliminando());
  protected readonly mensaje = signal('');
  protected readonly esError = signal(false);
  protected readonly falloCarga = signal(false);
  protected readonly idEdicion = signal<number | null>(null);
  protected readonly equipoBitacora = signal<Equipo | null>(null);
  protected readonly mantenimientos = signal<Mantenimiento[]>([]);
  protected readonly mantenimientoExpandido = signal<number | null>(null);
  protected readonly cargandoBitacora = signal(false);
  protected readonly guardandoBitacora = signal(false);
  protected readonly auditoria = signal<Auditoria[]>([]);
  protected readonly cargandoAuditoria = signal(false);
  protected readonly usuario = signal<Usuario | null>(null);
  protected readonly comprobandoSesion = signal(true);
  protected readonly iniciandoSesion = signal(false);
  protected readonly errorAutenticacion = signal('');
  protected readonly usuarios = signal<Usuario[]>([]);
  protected readonly cargandoUsuarios = signal(false);
  protected readonly guardandoUsuario = signal(false);
  protected readonly temaOscuro = signal(false);
  protected readonly equipoInforme = signal<Equipo | null>(null);
  protected readonly mantenimientosInforme = signal<Mantenimiento[]>([]);
  protected readonly codigoBarras = signal('');
  protected readonly codigoQr = signal('');
  protected readonly cargandoInforme = signal(false);
  protected readonly modoEtiqueta = signal(false);
  protected readonly consulta = signal('');
  protected readonly filtroEstado = signal('');
  protected readonly categorias = ['Computadora', 'Impresora', 'Proyector', 'Router', 'Otro'];
  protected readonly estados = ['Disponible', 'Asignado', 'Mantenimiento'];

  protected readonly formulario = this.fb.nonNullable.group({
    codigo: ['', [textoValido(2, 30, true), (control: AbstractControl) => {
      const valor = String(control.value ?? '').trim();
      return !valor || /^[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)*$/.test(valor)
        ? null : { formato: true };
    }]],
    nombre: ['', textoValido(2, 100, true)],
    categoria: ['', [Validators.required, Validators.pattern(/^(Computadora|Impresora|Proyector|Router|Otro)$/)]],
    estado: ['', [Validators.required, Validators.pattern(/^(Disponible|Asignado|Mantenimiento)$/)]],
    ubicacion: ['', textoValido(2, 100, true)],
    responsable: ['', textoValido(2, 100)],
    observaciones: ['', textoValido(1, 1000, false, true)]
  });

  protected readonly formularioMantenimiento = this.fb.nonNullable.group({
    fecha: ['', [Validators.required]],
    tipo: ['', [Validators.required, Validators.pattern(/^(Preventivo|Correctivo|Diagnóstico|Actualización)$/)]],
    descripcion: ['', textoValido(5, 1000, true, true)],
    tecnico: ['', textoValido(2, 100, true)],
    resultado: ['', [Validators.required, Validators.pattern(/^(Operativo|Pendiente|Fuera de servicio)$/)]]
  });

  protected readonly formularioLogin = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(50),
      Validators.pattern(/^[A-Za-z0-9._-]+$/)]],
    password: ['', [Validators.required]]
  });

  protected readonly formularioUsuario = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(50),
      Validators.pattern(/^[A-Za-z0-9._-]+$/)]],
    nombre: ['', textoValido(2, 100, true)],
    password: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(128)]]
  });

  protected readonly resumen = computed(() => [
    { titulo: 'Total de equipos', valor: this.equipos().length, clase: 'azul' },
    { titulo: 'Disponibles', valor: this.equipos().filter(e => e.estado === 'Disponible').length, clase: 'verde' },
    { titulo: 'Asignados', valor: this.equipos().filter(e => e.estado === 'Asignado').length, clase: 'violeta' },
    { titulo: 'En mantenimiento', valor: this.equipos().filter(e => e.estado === 'Mantenimiento').length, clase: 'ambar' }
  ]);

  protected readonly distribucion = computed(() => this.categorias.map(nombre => ({
    nombre,
    cantidad: this.equipos().filter(e => e.categoria === nombre).length
  })));

  protected readonly filtrados = computed(() => {
    const texto = this.consulta().trim().toLocaleLowerCase('es');
    return this.equipos().filter(e =>
      (!texto || `${e.codigo} ${e.nombre} ${e.categoria} ${e.ubicacion}`.toLocaleLowerCase('es').includes(texto)) &&
      (!this.filtroEstado() || e.estado === this.filtroEstado())
    );
  });

  ngOnInit(): void {
    const guardado = localStorage.getItem('siet-tema');
    this.temaOscuro.set(guardado === 'oscuro');
    document.documentElement.dataset['tema'] = this.temaOscuro() ? 'oscuro' : 'claro';
    const idInforme = new URLSearchParams(window.location.search).get('informe');
    if (idInforme !== null) {
      this.vista.set('informe');
      void this.cargarInformeCompartido(idInforme).finally(() => {
        this.comprobandoSesion.set(false);
      });
      return;
    }
    void this.restaurarSesion();
  }

  private async restaurarSesion(): Promise<void> {
    try {
      this.usuario.set(await firstValueFrom(this.api.sesionActual()));
      await this.abrirVistaInicial();
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.usuario.set(null);
      } else {
        this.errorAutenticacion.set(this.descripcionError(error));
      }
    } finally {
      this.comprobandoSesion.set(false);
    }
  }

  private async abrirVistaInicial(): Promise<void> {
    const idInforme = new URLSearchParams(window.location.search).get('informe');
    if (idInforme !== null) {
      this.vista.set('informe');
      await this.cargarInformeCompartido(idInforme);
    } else {
      await this.cargar();
    }
  }

  protected async ingresar(): Promise<void> {
    this.formularioLogin.markAllAsTouched();
    if (this.formularioLogin.invalid || this.iniciandoSesion()) return;
    this.iniciandoSesion.set(true);
    this.errorAutenticacion.set('');
    try {
      this.usuario.set(await firstValueFrom(
        this.api.iniciarSesion(this.formularioLogin.getRawValue())
      ));
      this.formularioLogin.reset();
      await this.abrirVistaInicial();
    } catch (error) {
      this.errorAutenticacion.set(this.descripcionError(error));
    } finally {
      this.iniciandoSesion.set(false);
    }
  }

  protected async salir(): Promise<void> {
    try {
      await firstValueFrom(this.api.cerrarSesion());
      this.usuario.set(null);
      this.equipos.set([]);
      this.vista.set('inicio');
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.usuario.set(null);
      } else {
        this.mostrar(this.descripcionError(error), true);
      }
    }
  }

  protected cambiarTema(): void {
    const oscuro = !this.temaOscuro();
    this.temaOscuro.set(oscuro);
    document.documentElement.dataset['tema'] = oscuro ? 'oscuro' : 'claro';
    localStorage.setItem('siet-tema', oscuro ? 'oscuro' : 'claro');
  }

  protected cambiarVista(vista: Vista): void {
    if (this.ocupado()) return;
    if (vista === 'usuarios' && this.usuario()?.rol !== 'ADMIN') return;
    this.vista.set(vista);
    if (vista === 'auditoria') void this.cargarAuditoria();
    if (vista === 'usuarios') void this.cargarUsuarios();
  }

  protected async cargarUsuarios(): Promise<void> {
    if (this.cargandoUsuarios()) return;
    this.cargandoUsuarios.set(true);
    try {
      this.usuarios.set(await firstValueFrom(this.api.listarUsuarios()));
    } catch (error) {
      this.mostrar(this.descripcionError(error), true);
    } finally {
      this.cargandoUsuarios.set(false);
    }
  }

  protected async crearUsuario(): Promise<void> {
    this.formularioUsuario.markAllAsTouched();
    if (this.formularioUsuario.invalid || this.guardandoUsuario()) return;
    const datos = this.formularioUsuario.getRawValue();
    datos.username = datos.username.trim().toLowerCase();
    datos.nombre = datos.nombre.trim();
    this.guardandoUsuario.set(true);
    try {
      await firstValueFrom(this.api.crearUsuario(datos));
      this.formularioUsuario.reset();
      this.mostrar('Usuario creado correctamente.');
      await this.cargarUsuarios();
    } catch (error) {
      this.mostrar(this.descripcionError(error), true);
    } finally {
      this.guardandoUsuario.set(false);
    }
  }

  protected async cargarAuditoria(): Promise<void> {
    if (this.cargandoAuditoria()) return;
    this.cargandoAuditoria.set(true);
    try {
      this.auditoria.set(await firstValueFrom(this.api.listarAuditoria()));
    } catch (error) {
      this.mostrar(this.descripcionError(error), true);
    } finally {
      this.cargandoAuditoria.set(false);
    }
  }

  protected descripcionAuditoria(registro: Auditoria): string {
    if (typeof registro.detalle === 'string') return registro.detalle;
    try {
      return JSON.stringify(registro.detalle, null, 2);
    } catch {
      return 'Movimiento registrado.';
    }
  }

  protected nuevo(): void {
    if (this.ocupado()) return;
    this.limpiar();
    this.ocultarMensaje();
    this.vista.set('registro');
  }

  protected limpiar(): void {
    this.formulario.reset();
    this.idEdicion.set(null);
  }

  protected invalido(campo: keyof typeof this.formulario.controls): boolean {
    const control = this.formulario.controls[campo];
    return control.invalid && control.touched;
  }

  protected async cargar(): Promise<void> {
    if (this.cargando()) return;
    this.cargando.set(true);
    try {
      this.equipos.set(await firstValueFrom(this.api.listar()));
      this.falloCarga.set(false);
    } catch (error) {
      this.falloCarga.set(true);
      console.error('SIET: consulta del inventario', error);
      this.mostrar('No se pudo actualizar el inventario. Verifica que la API esté en ejecución y pulsa Actualizar.', true);
    } finally {
      this.cargando.set(false);
    }
  }

  protected async guardar(): Promise<void> {
    if (this.ocupado()) return;
    this.formulario.markAllAsTouched();
    if (this.formulario.invalid) {
      this.mostrar('Revisa los campos señalados antes de guardar.', true);
      setTimeout(() => document.querySelector<HTMLElement>('#formulario-equipo [aria-invalid="true"]')?.focus(), 0);
      return;
    }
    const datos = this.formulario.getRawValue();
    for (const campo of Object.keys(datos) as (keyof typeof datos)[]) datos[campo] = datos[campo].trim();
    const id = this.idEdicion();
    this.guardando.set(true);
    this.ocultarMensaje();
    try {
      if (id === null) await firstValueFrom(this.api.agregar(datos));
      else await firstValueFrom(this.api.actualizar(id, datos));
      this.limpiar();
      this.consulta.set('');
      this.filtroEstado.set('');
      this.vista.set('inventario');
      await this.cargar();
      this.mostrar(this.falloCarga()
        ? 'El equipo se guardó, pero no se pudo actualizar la lista. Pulsa Actualizar para reintentar.'
        : id === null ? 'Equipo registrado correctamente.' : 'Equipo actualizado correctamente.', this.falloCarga());
    } catch (error) {
      this.mostrar(this.descripcionError(error), true);
    } finally {
      this.guardando.set(false);
    }
  }

  protected editar(equipo: Equipo): void {
    if (this.ocupado()) return;
    this.limpiar();
    this.formulario.setValue({
      codigo: equipo.codigo, nombre: equipo.nombre, categoria: equipo.categoria,
      estado: equipo.estado, ubicacion: equipo.ubicacion,
      responsable: equipo.responsable ?? '', observaciones: equipo.observaciones ?? ''
    });
    this.idEdicion.set(equipo.id);
    this.ocultarMensaje();
    this.vista.set('registro');
  }

  protected readonly tiposMantenimiento = ['Preventivo', 'Correctivo', 'Diagnóstico', 'Actualización'];
  protected readonly resultadosMantenimiento = ['Operativo', 'Pendiente', 'Fuera de servicio'];

  protected abrirBitacora(equipo: Equipo): void {
    if (this.ocupado()) return;
    this.equipoBitacora.set(equipo);
    this.mantenimientoExpandido.set(null);
    this.formularioMantenimiento.reset({
      fecha: new Date().toISOString().slice(0, 10),
      tipo: 'Preventivo',
      descripcion: '',
      tecnico: '',
      resultado: 'Operativo'
    });
    this.vista.set('bitacora');
    void this.cargarBitacora();
  }

  protected alternarDetalleMantenimiento(id: number): void {
    this.mantenimientoExpandido.update(actual => actual === id ? null : id);
  }

  protected async abrirInforme(equipo: Equipo): Promise<void> {
    if (this.cargandoInforme()) return;
    this.cargandoInforme.set(true);
    try {
      const mantenimientos = await firstValueFrom(this.api.listarMantenimientos(equipo.id));
      await this.prepararInforme(equipo, mantenimientos);
    } catch (error) {
      this.mostrar(this.descripcionError(error), true);
    } finally {
      this.cargandoInforme.set(false);
    }
  }

  protected volverDelInforme(): void {
    const url = new URL(window.location.href);
    url.searchParams.delete('informe');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    this.vista.set('inventario');
    if (!this.equipos().length) void this.cargar();
  }

  protected imprimirInforme(): void {
    window.print();
  }

  protected imprimirEtiqueta(): void {
    window.addEventListener('afterprint', () => {
      this.modoEtiqueta.set(false);
    }, { once: true });
    this.modoEtiqueta.set(true);
    setTimeout(() => window.print(), 0);
  }

  protected descargarQr(): void {
    const equipo = this.equipoInforme();
    const qr = this.codigoQr();
    if (!equipo || !qr) return;
    const enlace = document.createElement('a');
    enlace.href = qr;
    enlace.download = `informe-${equipo.codigo}-qr.png`;
    enlace.click();
  }

  private async cargarInformeCompartido(idTexto: string): Promise<void> {
    if (!/^[1-9]\d*$/.test(idTexto)) {
      this.mostrar('El enlace del informe no contiene un identificador de equipo válido.', true);
      return;
    }
    this.cargandoInforme.set(true);
    try {
      const id = Number(idTexto);
      const informe = await firstValueFrom(this.api.informePublico(id));
      await this.prepararInforme(informe.equipo, informe.mantenimientos);
    } catch (error) {
      this.mostrar(this.descripcionError(error), true);
    } finally {
      this.cargandoInforme.set(false);
    }
  }

  private async prepararInforme(equipo: Equipo, mantenimientos: Mantenimiento[]): Promise<void> {
    const [{ default: QRCode }, { default: JsBarcode }] = await Promise.all([
      import('qrcode'),
      import('jsbarcode')
    ]);
    const url = new URL(window.location.href);
    url.searchParams.set('informe', String(equipo.id));
    const qr = await QRCode.toDataURL(url.toString(), {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 320
    });
    const canvas = document.createElement('canvas');
    JsBarcode(canvas, equipo.codigo, {
      format: 'CODE128',
      displayValue: false,
      height: 56,
      width: 2,
      margin: 2
    });

    this.equipoInforme.set(equipo);
    this.mantenimientosInforme.set(mantenimientos);
    this.codigoBarras.set(canvas.toDataURL('image/png'));
    this.codigoQr.set(qr);
    this.vista.set('informe');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }

  protected async cargarBitacora(): Promise<void> {
    const equipo = this.equipoBitacora();
    if (!equipo || this.cargandoBitacora()) return;
    this.cargandoBitacora.set(true);
    try {
      this.mantenimientos.set(
        await firstValueFrom(this.api.listarMantenimientos(equipo.id))
      );
    } catch (error) {
      this.mostrar(this.descripcionError(error), true);
    } finally {
      this.cargandoBitacora.set(false);
    }
  }

  protected async guardarMantenimiento(): Promise<void> {
    const equipo = this.equipoBitacora();
    if (!equipo || this.guardandoBitacora()) return;
    this.formularioMantenimiento.markAllAsTouched();
    if (this.formularioMantenimiento.invalid) {
      this.mostrar('Revisa los campos de la bitácora antes de guardar.', true);
      return;
    }

    const datos = this.formularioMantenimiento.getRawValue();
    for (const campo of Object.keys(datos) as (keyof typeof datos)[]) {
      datos[campo] = datos[campo].trim();
    }

    this.guardandoBitacora.set(true);
    try {
      await firstValueFrom(this.api.agregarMantenimiento(equipo.id, datos));
      this.formularioMantenimiento.reset({
        fecha: new Date().toISOString().slice(0, 10),
        tipo: 'Preventivo',
        descripcion: '',
        tecnico: '',
        resultado: 'Operativo'
      });
      await this.cargarBitacora();
      this.mostrar('Mantenimiento registrado en la bitácora.');
    } catch (error) {
      this.mostrar(this.descripcionError(error), true);
    } finally {
      this.guardandoBitacora.set(false);
    }
  }

  // protected async eliminar(equipo: Equipo): Promise<void> {
  //   if (this.ocupado() || !window.confirm(`¿Eliminar el equipo ${equipo.codigo} (${equipo.nombre})?`)) return;
  //   this.eliminando.set(true);
  //   try {
  //     await firstValueFrom(this.api.eliminar(equipo.id));
  //     // Retirar inmediatamente el registro confirmado por el servidor.
  //     this.equipos.update(lista => lista.filter(e => e.id !== equipo.id));
  //     if (this.idEdicion() === equipo.id) this.limpiar();
  //     this.mostrar('Equipo eliminado correctamente.');
  //   } catch (error) {
  //     this.mostrar(this.descripcionError(error), true);
  //   } finally {
  //     this.eliminando.set(false);
  //   }
  // }

  private mostrar(texto: string, error = false): void {
    if (error) {
      this.esError.set(true);
      this.mensaje.set(texto);
      return;
    }

    this.ocultarMensaje();
    this.showSuccess(texto);
  }

  private ocultarMensaje(): void {
    this.mensaje.set('');
    this.esError.set(false);
  }

  private showSuccess(texto: string): void {
    this.messageService.add({
      severity: 'success',
      summary: 'Operación completada',
      detail: texto,
      life: 3000
    });
  }

  private descripcionError(error: unknown): string {
    console.error('SIET:', error);
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return 'No se pudo conectar con la API. Comprueba que esté funcionando en el puerto 3000.';
      const errores: unknown = error.error?.errores;
      if (Array.isArray(errores) && errores.every(e => typeof e === 'string')) return errores.join(' ');
    }
    return 'No se pudo completar la operación. Inténtalo nuevamente.';
  }

  protected eliminar(equipo: Equipo): void {
    if (this.ocupado()) return;

    this.elementoAnterior =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    this.equipoPorEliminar.set(equipo);
    this.errorEliminacion.set('');

    this.dialogoEliminar.nativeElement.showModal();
  }

  // Cancelar mediante el botón o la tecla Escape.
  protected cancelarEliminar(evento?: Event): void {
    evento?.preventDefault();
    // Evitar cerrar mientras se procesa la eliminación.
    if (this.eliminando()) return;
    this.dialogoEliminar.nativeElement.close();
  }

  // Limpiar la selección y devolver el foco.
  protected alCerrarEliminar(): void {
    this.equipoPorEliminar.set(null);
    this.errorEliminacion.set('');
    const elemento = this.elementoAnterior;
    this.elementoAnterior = null;
    requestAnimationFrame(() => {
      if (elemento?.isConnected) {
        elemento.focus();
      } else {
        // Si el equipo fue eliminado, su botón ya no existe.
        document.querySelector<HTMLInputElement>('#buscar')?.focus();
      }
    });
  }

  // Ejecutar la eliminación después de confirmar.
  protected async confirmarEliminar(): Promise<void> {
    const equipo = this.equipoPorEliminar();
    if (!equipo || this.ocupado()) return;
    this.eliminando.set(true);
    this.errorEliminacion.set('');
    try {
      await firstValueFrom(this.api.eliminar(equipo.id));
      this.equipos.update(lista =>
        lista.filter(item => item.id !== equipo.id)
      );
      if (this.idEdicion() === equipo.id) {
        this.limpiar();
      }
      this.mostrar('Equipo eliminado correctamente.');
      this.dialogoEliminar.nativeElement.close();
    } catch (error) {
      // Mantener el modal abierto y mostrar el error dentro de él.
      this.errorEliminacion.set(this.descripcionError(error));
    } finally {
      this.eliminando.set(false);
    }
  }
}
