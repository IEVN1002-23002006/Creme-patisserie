
import {
  Component,
  OnInit,
  ChangeDetectorRef
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { TiendaService, Venta } from '../../services/tienda';

interface Registro {
  id: number;
  valores: string[];
}

@Component({
  selector: 'app-ventas',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './ventas.html',
  styleUrl: './ventas.css'
})
export class Ventas implements OnInit {

  busqueda = '';
  mostrarFormulario = false;
  editandoId: number | null = null;

  cargando = false;
  error = '';

  columnas = [
    'Folio',
    'Cliente',
    'Producto',
    'Fecha',
    'Total',
    'Método de pago'
  ];

  registros: Registro[] = [];

  formulario: string[] = this.columnas.map(() => '');

  constructor(
    private tiendaService: TiendaService,
    private cdr: ChangeDetectorRef
  ) {}

  // CARGA INICIAL

  ngOnInit(): void {
    this.cargarVentas();
  }

  // CONSULTAR VENTAS DESDE MYSQL

  cargarVentas(): void {

    this.cargando = true;
    this.error = '';

    this.tiendaService.listarVentas().subscribe({

      next: (datos) => {

        this.registros = datos.map(venta => ({

          id: venta.id,

          valores: [
            String(venta.folio ?? ''),
            String(venta.cliente ?? ''),
            String(venta.producto ?? ''),
            String(venta.fecha ?? ''),
            String(venta.total ?? ''),
            String(venta.metodo_pago ?? '')
          ]

        }));

        this.cargando = false;

        console.log(
          'Ventas cargadas:',
          this.registros.length
        );

        this.cdr.detectChanges();

      },

      error: (err) => {

        console.error('Error al cargar ventas:', err);

        this.error = 'No se pudieron cargar las ventas.';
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

  // FILTRAR VENTAS

  get filtrados(): Registro[] {

    const termino = this.normalizar(this.busqueda);

    // Mostrar todas las ventas si no hay búsqueda.

    if (!termino) {
      return this.registros;
    }

    // Ocultar las ventas que no coincidan.

    return this.registros.filter(r =>

      this.normalizar(r.id).includes(termino) ||

      r.valores.some(v =>
        this.normalizar(v).includes(termino)
      )

    );

  }

  // NUEVA VENTA

  nuevo(): void {

    this.error = '';
    this.editandoId = null;

    this.formulario = this.columnas.map(() => '');

    this.mostrarFormulario = true;

  }

  // EDITAR VENTA

  editar(registro: Registro): void {

  this.error = '';
  this.editandoId = registro.id;

  this.formulario = [...registro.valores];

  // Adaptar fecha al input datetime-local

  if (this.formulario[3]) {

    this.formulario[3] = this.formulario[3]
      .replace(' ', 'T')
      .slice(0, 16);

  }

  this.mostrarFormulario = true;

  // Actualizar la vista de Angular

  this.cdr.detectChanges();

  // Desplazar la pantalla hacia el formulario

  document.getElementById('formulario-venta')
    ?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });

}

  // GUARDAR VENTA

  guardar(): void {

    this.error = '';

    const valores = this.formulario.map(
      v => String(v ?? '').trim()
    );

    // VALIDAR CAMPOS OBLIGATORIOS

    if (
      !valores[0] ||
      !valores[1] ||
      !valores[2] ||
      !valores[3] ||
      !valores[4] ||
      !valores[5]
    ) {

      alert('Completa todos los campos de la venta.');
      return;

    }

    const total = Number(valores[4]);

    // VALIDAR TOTAL DE LA VENTA

    if (
      !Number.isFinite(total) ||
      total <= 0
    ) {

      alert('Ingresa un total válido mayor a cero.');
      return;

    }

    // VALIDAR FECHA

    if (Number.isNaN(new Date(valores[3]).getTime())) {

      alert('Ingresa una fecha válida.');
      return;

    }

    // FORMATEAR FECHA PARA MYSQL

    const fecha = valores[3]
      .replace('T', ' ')
      .slice(0, 16) + ':00';

    const venta: Partial<Venta> = {

      folio: valores[0],
      cliente: valores[1],
      producto: valores[2],
      fecha,
      total,
      metodo_pago: valores[5]

    };

    const peticion = this.editandoId !== null

      ? this.tiendaService.actualizarVenta(
          this.editandoId,
          venta
        )

      : this.tiendaService.crearVenta(venta);

    peticion.subscribe({

      next: () => {

        this.mostrarFormulario = false;
        this.editandoId = null;
        this.busqueda = '';

        this.formulario = this.columnas.map(() => '');

        this.cargarVentas();

      },

      error: (err) => {

        console.error('Error al guardar venta:', err);

        this.error =
          err.error?.error ||
          'No se pudo guardar la venta.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

  // ELIMINAR VENTA

  eliminar(id: number): void {

    if (!confirm('¿Eliminar esta venta?')) {
      return;
    }

    this.error = '';

    this.tiendaService.eliminarVenta(id).subscribe({

      next: () => {

        this.cargarVentas();

      },

      error: (err) => {

        console.error('Error al eliminar venta:', err);

        this.error =
          err.error?.error ||
          'No se pudo eliminar la venta.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

}
