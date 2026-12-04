import {
  Component,
  OnInit,
  ChangeDetectorRef
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { TiendaService, Proveedor } from '../../services/tienda';

interface Registro {
  id: number;
  valores: string[];
}

@Component({
  selector: 'app-proveedores',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './proveedores.html',
  styleUrl: './proveedores.css'
})
export class Proveedores implements OnInit {

  busqueda = '';
  mostrarFormulario = false;
  editandoId: number | null = null;

  cargando = false;
  guardando = false;
  eliminando = false;

  error = '';
  mensajeExito = '';

  columnas = [
    'Código',
    'Proveedor',
    'Contacto',
    'Teléfono',
    'Producto',
    'Estado'
  ];

  registros: Registro[] = [];

  formulario: string[] = [
    '', '', '', '', '', 'Activo'
  ];

  constructor(
    private tiendaService: TiendaService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.cargarProveedores();
  }

  // CONSULTAR PROVEEDORES

  cargarProveedores(): void {

    this.cargando = true;
    this.error = '';

    this.tiendaService.listarProveedores().subscribe({

      next: (data) => {

        this.registros = data.map((item: Proveedor) => ({
          id: item.id,
          valores: [
            String(item.codigo ?? ''),
            String(item.proveedor ?? ''),
            String(item.contacto ?? ''),
            String(item.telefono ?? ''),
            String(item.producto ?? ''),
            String(item.estado ?? '')
          ]
        }));

        this.cargando = false;
        this.cdr.detectChanges();

      },

      error: (err) => {

        console.error('Error al cargar proveedores:', err);

        this.error = 'No se pudieron cargar los proveedores.';
        this.cargando = false;
        this.cdr.detectChanges();

      }

    });

  }

  // NORMALIZAR TEXTO

  private normalizar(valor: unknown): string {

    return String(valor ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

  }

  // BUSCADOR

  get filtrados(): Registro[] {

    const termino = this.normalizar(this.busqueda);

    if (!termino) {
      return this.registros;
    }

    return this.registros.filter(r =>
      this.normalizar(r.id).includes(termino) ||
      r.valores.some(v =>
        this.normalizar(v).includes(termino)
      )
    );

  }

  // NUEVO PROVEEDOR

  nuevo(): void {

    if (this.guardando || this.eliminando) return;

    this.error = '';
    this.mensajeExito = '';
    this.editandoId = null;

    this.formulario = [
      '', '', '', '', '', 'Activo'
    ];

    this.mostrarFormulario = true;

    this.cdr.detectChanges();

  }

  // EDITAR PROVEEDOR

  editar(registro: Registro): void {

    if (this.guardando || this.eliminando) return;

    this.error = '';
    this.mensajeExito = '';
    this.editandoId = registro.id;

    this.formulario = [...registro.valores];

    this.mostrarFormulario = true;

    this.cdr.detectChanges();

  }

  // CERRAR FORMULARIO

  cancelar(): void {

    if (this.guardando) return;

    this.mostrarFormulario = false;
    this.editandoId = null;
    this.error = '';

    this.formulario = [
      '', '', '', '', '', 'Activo'
    ];

    this.cdr.detectChanges();

  }

  // GUARDAR PROVEEDOR

  guardar(): void {

    if (this.guardando) return;

    this.error = '';
    this.mensajeExito = '';

    const valores = this.formulario.map(
      v => String(v ?? '').trim()
    );

    if (!valores[0] || !valores[1] || !valores[2]) {

      this.error = 'Completa el código, proveedor y contacto.';
      this.cdr.detectChanges();
      return;

    }

    const codigoDuplicado = this.registros.some(r =>
      r.id !== this.editandoId &&
      this.normalizar(r.valores[0]) ===
      this.normalizar(valores[0])
    );

    if (codigoDuplicado) {

      this.error = 'Ya existe un proveedor con ese código.';
      this.cdr.detectChanges();
      return;

    }

    const proveedor: Partial<Proveedor> = {

      codigo: valores[0],
      proveedor: valores[1],
      contacto: valores[2],
      telefono: valores[3],
      producto: valores[4],
      estado: valores[5] || 'Activo'

    };

    const esEdicion = this.editandoId !== null;

    this.guardando = true;

    const peticion = this.editandoId !== null
      ? this.tiendaService.actualizarProveedor(
          this.editandoId,
          proveedor
        )
      : this.tiendaService.crearProveedor(proveedor);

    peticion.subscribe({

  next: () => {

    this.guardando = false;
    this.mostrarFormulario = false;
    this.editandoId = null;
    this.busqueda = '';
    this.error = '';

    this.formulario = this.columnas.map(() => '');

    this.cdr.detectChanges();

    this.cargarProveedores();

  },

  error: (err) => {

    this.guardando = false;

    console.error('Error al guardar proveedor:', err);

    this.error =
      err.error?.error ||
      'No se pudo guardar el proveedor.';

    this.cdr.detectChanges();

    alert(this.error);

  }

});

  }

  // ELIMINAR PROVEEDOR

  eliminar(id: number): void {

    if (this.eliminando || this.guardando) return;

    if (!confirm('¿Eliminar este proveedor?')) return;

    this.error = '';
    this.mensajeExito = '';
    this.eliminando = true;

    this.tiendaService.eliminarProveedor(id).subscribe({

      next: () => {

        this.eliminando = false;

        if (this.editandoId === id) {
          this.cancelar();
        }

        this.mensajeExito =
          'Proveedor eliminado correctamente.';

        this.cargarProveedores();
        this.cdr.detectChanges();

      },

      error: (err) => {

        console.error('Error al eliminar proveedor:', err);

        this.eliminando = false;

        this.error =
          err.error?.error ||
          'No se pudo eliminar el proveedor.';

        this.cdr.detectChanges();

      }

    });

  }

}
