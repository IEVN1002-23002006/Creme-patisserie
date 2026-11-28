
import {
  Component,
  OnInit,
  ChangeDetectorRef
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import {
  TiendaService,
  Stock as StockItem,
  Ingrediente,
  ReposicionStock
} from '../../services/tienda';

interface Registro {
  id: number;
  valores: string[];
}

@Component({
  selector: 'app-stock',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './stock.html',
  styleUrl: './stock.css'
})
export class Stock implements OnInit {

  busqueda = '';
  mostrarFormulario = false;
  editandoId: number | null = null;

  cargando = false;
  error = '';
  // REPOSICIÓN DE INGREDIENTES

  mostrarReposicion = false;
  guardandoReposicion = false;
  cargandoIngredientes = false;

  ingredientes: Ingrediente[] = [];

  ingredienteSeleccionado: number | null = null;
  cantidadReposicion: number | null = null;
  motivoReposicion = 'Compra de ingredientes';

  errorReposicion = '';
  mensajeExito = '';

  columnas = [
    'Código',
    'Ingrediente',
    'Existencia',
    'Mínimo',
    'Unidad',
    'Estado'
  ];

  registros: Registro[] = [];

  formulario: string[] = this.columnas.map(() => '');

  constructor(
    private tiendaService: TiendaService,
    private cdr: ChangeDetectorRef
  ) {}

  // CARGA INICIAL

  ngOnInit(): void {
    this.cargarStock();
  }

  // CONSULTAR INVENTARIO DESDE MYSQL

  cargarStock(): void {

    this.cargando = true;
    this.error = '';

    this.tiendaService.listarStock().subscribe({

      next: (data) => {

        this.registros = data.map((item: StockItem) => ({

          id: item.id,

          valores: [
            String(item.codigo ?? ''),
            String(item.ingrediente ?? ''),
            String(item.existencia ?? ''),
            String(item.minimo ?? ''),
            String(item.unidad ?? ''),
            String(item.estado ?? '')
          ]

        }));

        this.cargando = false;

        console.log(
          'Registros de stock cargados:',
          this.registros.length
        );

        this.cdr.detectChanges();

      },

      error: (err) => {

        console.error('Error al cargar stock:', err);

        this.error = 'No se pudieron cargar los registros de stock.';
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

  // FILTRAR INVENTARIO

  get filtrados(): Registro[] {

    const termino = this.normalizar(this.busqueda);

    // Mostrar todos los registros si no hay búsqueda.

    if (!termino) {
      return this.registros;
    }

    // Ocultar los registros que no coincidan.

    return this.registros.filter(r =>

      this.normalizar(r.id).includes(termino) ||

      r.valores.some(v =>
        this.normalizar(v).includes(termino)
      )

    );

  }

  // NUEVO REGISTRO

// NUEVO REGISTRO

nuevo(): void {

  if (this.mostrarReposicion) return;

  this.error = '';
  this.editandoId = null;

  this.formulario = this.columnas.map(() => '');

  this.mostrarFormulario = true;

  this.cdr.detectChanges();

  document.getElementById('formulario-stock')
    ?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });

}

// EDITAR REGISTRO

editar(registro: Registro): void {

  if (this.mostrarReposicion) return;

  this.error = '';
  this.editandoId = registro.id;

  this.formulario = [...registro.valores];

  this.mostrarFormulario = true;

  this.cdr.detectChanges();

  document.getElementById('formulario-stock')
    ?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });

}

// CANCELAR REGISTRO

cancelar(): void {

  this.mostrarFormulario = false;
  this.editandoId = null;
  this.error = '';

  this.formulario = this.columnas.map(() => '');

  this.cdr.detectChanges();

}
  // GUARDAR REGISTRO

  guardar(): void {

    this.error = '';

    const valores = this.formulario.map(
      v => String(v ?? '').trim()
    );

    // VALIDAR CAMPOS OBLIGATORIOS

    if (
      !valores[0] ||
      !valores[1] ||
      !valores[4]
    ) {

      alert('Completa el código, ingrediente y unidad.');
      return;

    }

    const existencia = Number(valores[2]);
    const minimo = Number(valores[3]);

    // VALIDAR CANTIDADES

    if (
      valores[2] === '' ||
      valores[3] === '' ||
      !Number.isFinite(existencia) ||
      !Number.isFinite(minimo) ||
      existencia < 0 ||
      minimo < 0
    ) {

      alert('Ingresa cantidades válidas y no negativas.');
      return;

    }

    const stock: Partial<StockItem> = {

      codigo: valores[0],
      ingrediente: valores[1],
      existencia,
      minimo,
      unidad: valores[4]

    };

    const peticion = this.editandoId !== null

      ? this.tiendaService.actualizarStock(
          this.editandoId,
          stock
        )

      : this.tiendaService.crearStock(stock);

    peticion.subscribe({

      next: () => {

        this.mostrarFormulario = false;
        this.editandoId = null;
        this.busqueda = '';

        this.formulario = this.columnas.map(() => '');

        this.cargarStock();

      },

      error: (err) => {

        console.error('Error al guardar stock:', err);

        this.error =
          err.error?.error ||
          'No se pudo guardar el registro de stock.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

  // ABRIR FORMULARIO DE REPOSICIÓN

abrirReposicion(): void {

  if (this.guardandoReposicion) return;

  this.mostrarFormulario = false;
  this.mostrarReposicion = true;

  this.ingredienteSeleccionado = null;
  this.cantidadReposicion = null;
  this.motivoReposicion = 'Compra de ingredientes';

  this.errorReposicion = '';
  this.mensajeExito = '';

  this.ingredientes = [];
  this.cargandoIngredientes = true;

  this.tiendaService.listarIngredientes().subscribe({

    next: (data) => {

      this.ingredientes = data;
      this.cargandoIngredientes = false;
      this.cdr.detectChanges();

    },

    error: () => {

      this.errorReposicion =
        'No se pudieron cargar los ingredientes.';

      this.cargandoIngredientes = false;
      this.cdr.detectChanges();

    }

  });

}

// CONSULTAR INGREDIENTE SELECCIONADO

get ingredienteActual(): Ingrediente | undefined {

  return this.ingredientes.find(
    i => i.id === this.ingredienteSeleccionado
  );

}

// CERRAR FORMULARIO

cerrarReposicion(): void {

  if (this.guardandoReposicion) return;

  this.mostrarReposicion = false;
  this.ingredienteSeleccionado = null;
  this.cantidadReposicion = null;
  this.motivoReposicion = 'Compra de ingredientes';
  this.errorReposicion = '';

  this.cdr.detectChanges();

}

// REGISTRAR COMPRA DE INGREDIENTES

guardarReposicion(): void {

  if (this.guardandoReposicion) return;

  this.errorReposicion = '';
  this.mensajeExito = '';

  const cantidad = Number(this.cantidadReposicion);

  if (!this.ingredienteSeleccionado || !this.ingredienteActual) {

    this.errorReposicion = 'Selecciona un ingrediente.';
    this.cdr.detectChanges();
    return;

  }

  if (!Number.isFinite(cantidad) || cantidad <= 0) {

    this.errorReposicion = 'Ingresa una cantidad mayor a cero.';
    this.cdr.detectChanges();
    return;

  }

  const datos: ReposicionStock = {
    ingrediente_id: this.ingredienteSeleccionado,
    cantidad: cantidad,
    motivo: this.motivoReposicion.trim()
      || 'Compra de ingredientes'
  };

  this.guardandoReposicion = true;
  this.cdr.detectChanges();

  this.tiendaService.reponerStock(datos).subscribe({

    next: (respuesta) => {

      this.guardandoReposicion = false;

      this.cerrarReposicion();

      this.mensajeExito =
        `Compra registrada: ${respuesta.cantidad_agregada} ` +
        `${respuesta.unidad} de ${respuesta.ingrediente}. ` +
        `Nueva existencia: ${respuesta.existencia_nueva} ` +
        `${respuesta.unidad}.`;

      this.busqueda = '';

      this.cdr.detectChanges();

      this.cargarStock();

    },

    error: (err) => {

      this.guardandoReposicion = false;

      this.errorReposicion =
        err.error?.error ||
        'No se pudo registrar la compra.';

      this.cdr.detectChanges();

    }

  });

}
  // ELIMINAR REGISTRO

  eliminar(id: number): void {

    if (!confirm('¿Eliminar este registro de stock?')) {
      return;
    }

    this.error = '';

    this.tiendaService.eliminarStock(id).subscribe({

      next: () => {

        this.cargarStock();

      },

      error: (err) => {

        console.error('Error al eliminar stock:', err);

        this.error =
          err.error?.error ||
          'No se pudo eliminar el registro.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

}
