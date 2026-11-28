import {
  Component,
  OnInit,
  inject,
  ChangeDetectorRef
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { TiendaService, Cliente } from '../../services/tienda';

interface Registro {
  id: number;
  valores: string[];
}

@Component({
  selector: 'app-clientes',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './clientes.html',
  styleUrl: './clientes.css'
})
export class Clientes implements OnInit {

  private tienda = inject(TiendaService);
  private cdr = inject(ChangeDetectorRef);

  busqueda = '';
  mostrarFormulario = false;
  editandoId: number | null = null;

  cargando = false;
  guardando = false;

  error = '';
  mensajeExito = '';

  columnas = [
    'Código',
    'Nombre',
    'Teléfono',
    'Correo',
    'Último pedido',
    'Estado'
  ];

  registros: Registro[] = [];

  formulario: string[] = this.columnas.map(() => '');

  ngOnInit(): void {
    this.cargarClientes();
  }

  // CONSULTAR CLIENTES

  cargarClientes(): void {

    this.cargando = true;
    this.error = '';

    this.tienda.listarClientes().subscribe({

      next: (data) => {

        this.registros = data.map(
          c => this.convertirRegistro(c)
        );

        this.cargando = false;
        this.cdr.detectChanges();

      },

      error: (err) => {

        console.error('Error cargando clientes:', err);

        this.error = 'No se pudieron cargar los clientes.';
        this.cargando = false;

        this.cdr.detectChanges();

      }

    });

  }

  // CONVERTIR REGISTROS

  convertirRegistro(cliente: Cliente): Registro {

    return {
      id: cliente.id,
      valores: [
        String(cliente.codigo ?? ''),
        String(cliente.nombre ?? ''),
        String(cliente.telefono ?? ''),
        String(cliente.correo ?? ''),
        this.formatearFecha(cliente.ultimo_pedido),
        String(cliente.estado || 'Activo')
      ]
    };

  }

  // FORMATEAR FECHA

  private formatearFecha(valor: unknown): string {

    if (!valor) return '';

    const texto = String(valor);

    if (/^\d{4}-\d{2}-\d{2}/.test(texto)) {
      return texto.substring(0, 10);
    }

    const fecha = new Date(texto);

    return Number.isNaN(fecha.getTime())
      ? ''
      : fecha.toISOString().substring(0, 10);

  }

  // NORMALIZAR TEXTO

  private normalizar(valor: unknown): string {

    return String(valor ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

  }

  // FILTRAR CLIENTES

  get filtrados(): Registro[] {

    const termino = this.normalizar(this.busqueda);

    if (!termino) return this.registros;

    return this.registros.filter(r =>
      this.normalizar(r.id).includes(termino) ||
      r.valores.some(v =>
        this.normalizar(v).includes(termino)
      )
    );

  }

  // CLIENTES ACTIVOS

  get clientesActivos(): number {

    return this.registros.filter(
      r => this.normalizar(r.valores[5]) === 'activo'
    ).length;

  }

  // NUEVO CLIENTE

  nuevo(): void {

    if (this.guardando) return;

    this.error = '';
    this.mensajeExito = '';
    this.editandoId = null;

    this.formulario = this.columnas.map(() => '');
    this.formulario[5] = 'Activo';

    this.mostrarFormulario = true;

    this.cdr.detectChanges();

  }

  // EDITAR CLIENTE

  editar(registro: Registro): void {

    if (this.guardando) return;

    this.error = '';
    this.mensajeExito = '';

    this.editandoId = registro.id;
    this.formulario = [...registro.valores];

    this.mostrarFormulario = true;

    this.cdr.detectChanges();

  }

  // CERRAR FORMULARIO

  cerrarFormulario(): void {

    if (this.guardando) return;

    this.mostrarFormulario = false;
    this.editandoId = null;
    this.error = '';

    this.formulario = this.columnas.map(() => '');

    this.cdr.detectChanges();

  }

  // GUARDAR CLIENTE

  guardar(): void {

    if (this.guardando) return;

    this.error = '';
    this.mensajeExito = '';

    const valores = this.formulario.map(
      v => String(v ?? '').trim()
    );

    if (!valores[1]) {

      this.error = 'Ingresa el nombre del cliente.';
      this.cdr.detectChanges();
      return;

    }

    const correoValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (valores[3] && !correoValido.test(valores[3])) {

      this.error = 'Ingresa un correo electrónico válido.';
      this.cdr.detectChanges();
      return;

    }

    const cliente: Partial<Cliente> = {

      codigo: valores[0],
      nombre: valores[1],
      telefono: valores[2],
      correo: valores[3],
      ultimo_pedido: valores[4],
      estado: valores[5] || 'Activo'

    };

    const esEdicion = this.editandoId !== null;

    this.guardando = true;
    this.cdr.detectChanges();

    const peticion = this.editandoId !== null

      ? this.tienda.actualizarCliente(
          this.editandoId,
          cliente
        )

      : this.tienda.crearCliente(cliente);

    peticion.subscribe({

      next: () => {

        this.guardando = false;
        this.mostrarFormulario = false;
        this.editandoId = null;
        this.busqueda = '';
        this.error = '';

        this.formulario = this.columnas.map(() => '');

        this.mensajeExito = esEdicion
          ? 'Cliente actualizado correctamente.'
          : 'Cliente registrado correctamente.';

        this.cdr.detectChanges();

        this.cargarClientes();

      },

      error: (err) => {

        this.guardando = false;

        console.error('Error guardando cliente:', err);

        this.error =
          err.error?.error ||
          'No se pudo guardar el cliente.';

        this.cdr.detectChanges();

      }

    });

  }

  // ELIMINAR CLIENTE

  eliminar(id: number): void {

    if (this.guardando) return;

    if (!confirm('¿Eliminar este cliente?')) {
      return;
    }

    this.error = '';
    this.mensajeExito = '';

    this.tienda.eliminarCliente(id).subscribe({

      next: () => {

        this.mensajeExito =
          'Cliente eliminado correctamente.';

        this.cdr.detectChanges();

        this.cargarClientes();

      },

      error: (err) => {

        console.error('Error eliminando cliente:', err);

        this.error =
          err.error?.error ||
          'No se pudo eliminar el cliente.';

        this.cdr.detectChanges();

      }

    });

  }

}
