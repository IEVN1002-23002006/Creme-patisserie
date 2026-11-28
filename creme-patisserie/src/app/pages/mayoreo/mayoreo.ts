
import {
  Component,
  OnInit,
  ChangeDetectorRef
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { TiendaService, Mayoreo as MayoreoItem } from '../../services/tienda';

interface Registro {
  id: number;
  valores: string[];
}

@Component({
  selector: 'app-mayoreo',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './mayoreo.html',
  styleUrl: './mayoreo.css'
})
export class Mayoreo implements OnInit {

  busqueda = '';
  mostrarFormulario = false;
  editandoId: number | null = null;

  cargando = false;
  error = '';

  columnas = [
    'Código',
    'Tipo de cliente',
    'Compra mínima',
    'Descuento (%)',
    'Vigencia',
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
    this.cargarMayoreo();
  }

  // CONSULTAR REGISTROS DESDE MYSQL

  cargarMayoreo(): void {

    this.cargando = true;
    this.error = '';

    this.tiendaService.listarMayoreo().subscribe({

      next: (datos: MayoreoItem[]) => {

        this.registros = datos.map(item => ({

          id: item.id,

          valores: [
            String(item.codigo ?? ''),
            String(item.tipo_cliente ?? ''),
            String(item.compra_minima ?? ''),
            String(item.descuento ?? ''),
            String(item.vigencia ?? ''),
            String(item.estado ?? '')
          ]

        }));

        this.cargando = false;

        console.log(
          'Registros de mayoreo cargados:',
          this.registros.length
        );

        this.cdr.detectChanges();

      },

      error: (err) => {

        console.error('Error al cargar mayoreo:', err);

        this.error = 'No se pudieron cargar los registros de mayoreo.';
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

  // FILTRAR REGISTROS

  get filtrados(): Registro[] {

    const termino = this.normalizar(this.busqueda);

    // Mostrar todos los registros cuando el buscador está vacío.

    if (!termino) {
      return this.registros;
    }

    // Ocultar los registros que no coincidan.

    return this.registros.filter(registro =>

      this.normalizar(registro.id).includes(termino) ||

      registro.valores.some(valor =>
        this.normalizar(valor).includes(termino)
      )

    );

  }

  // NUEVO REGISTRO

  nuevo(): void {

    this.error = '';
    this.editandoId = null;

    this.formulario = this.columnas.map(() => '');

    this.formulario[5] = 'Activo';

    this.mostrarFormulario = true;

  }

  // EDITAR REGISTRO

  editar(registro: Registro): void {

    this.error = '';
    this.editandoId = registro.id;

    this.formulario = [...registro.valores];

    this.mostrarFormulario = true;

  }

  // GUARDAR REGISTRO

  guardar(): void {

    this.error = '';

    const valores = this.formulario.map(
      valor => String(valor ?? '').trim()
    );

    if (
      !valores[0] ||
      !valores[1] ||
      !valores[2] ||
      !valores[3] ||
      !valores[4]
    ) {

      alert('Completa todos los campos obligatorios.');
      return;

    }

    const compraMinima = Number(valores[2]);
    const descuento = Number(valores[3]);

    // VALIDAR COMPRA MÍNIMA Y DESCUENTO

    if (
      !Number.isFinite(compraMinima) ||
      compraMinima < 1 ||
      !Number.isFinite(descuento) ||
      descuento < 0 ||
      descuento > 100
    ) {

      alert(
        'Verifica la compra mínima y el descuento. El descuento debe estar entre 0 y 100%.'
      );

      return;

    }

    const datos: Partial<MayoreoItem> = {

      codigo: valores[0],
      tipo_cliente: valores[1],
      compra_minima: compraMinima,
      descuento: descuento,
      vigencia: valores[4],
      estado: valores[5] || 'Activo'

    };

    const esEdicion = this.editandoId !== null;

    const peticion = this.editandoId !== null

      ? this.tiendaService.actualizarMayoreo(
          this.editandoId,
          datos
        )

      : this.tiendaService.crearMayoreo(datos);

    peticion.subscribe({

      next: () => {

        this.mostrarFormulario = false;
        this.editandoId = null;
        this.busqueda = '';

        this.formulario = this.columnas.map(() => '');

        this.cargarMayoreo();

        alert(
          esEdicion
            ? 'Registro actualizado correctamente.'
            : 'Registro creado correctamente.'
        );

      },

      error: (err) => {

        console.error('Error al guardar mayoreo:', err);

        this.error =
          err.error?.error ||
          'No se pudo guardar el registro. Verifica los datos y que el código no esté repetido.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

  // ELIMINAR REGISTRO

  eliminar(id: number): void {

    if (!confirm('¿Seguro que deseas eliminar este registro?')) {
      return;
    }

    this.error = '';

    this.tiendaService.eliminarMayoreo(id).subscribe({

      next: () => {

        this.cargarMayoreo();

        alert('Registro eliminado correctamente.');

      },

      error: (err) => {

        console.error('Error al eliminar mayoreo:', err);

        this.error =
          err.error?.error ||
          'No se pudo eliminar el registro.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

}
