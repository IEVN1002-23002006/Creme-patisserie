
import {
  Component,
  OnInit,
  ChangeDetectorRef
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { TiendaService, Entrega } from '../../services/tienda';

interface Registro {
  id: number;
  valores: string[];
}

@Component({
  selector: 'app-entregas',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './entregas.html',
  styleUrl: './entregas.css'
})
export class Entregas implements OnInit {

  busqueda = '';
  mostrarFormulario = false;
  editandoId: number | null = null;

  cargando = false;
  error = '';

  columnas = [
    'Pedido',
    'Cliente',
    'Modalidad',
    'Fecha',
    'Dirección / punto',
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
    this.cargarEntregas();
  }

  // CONSULTAR ENTREGAS DESDE MYSQL

  cargarEntregas(): void {

    this.cargando = true;
    this.error = '';

    this.tiendaService.listarEntregas().subscribe({

      next: (data) => {

        this.registros = data.map((item: Entrega) => ({

          id: item.id,

          valores: [
            String(item.pedido ?? ''),
            String(item.cliente ?? ''),
            String(item.modalidad ?? ''),
            String(item.fecha ?? ''),
            String(item.direccion ?? ''),
            String(item.estado ?? '')
          ]

        }));

        this.cargando = false;

        console.log('Entregas cargadas:', this.registros.length);

        this.cdr.detectChanges();

      },

      error: (err) => {

        console.error('Error al cargar entregas:', err);

        this.error = 'No se pudieron cargar las entregas.';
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

  // FILTRAR ENTREGAS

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

  // NUEVA ENTREGA

  nuevo(): void {

  this.error = '';
  this.editandoId = null;

  this.formulario = [
    '',
    '',
    '',
    '',
    '',
    'Programada'
  ];

  this.mostrarFormulario = true;

  this.cdr.detectChanges();

  document.getElementById('formulario-entrega')
    ?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });

}

  // EDITAR ENTREGA

  editar(registro: Registro): void {

  this.error = '';
  this.editandoId = registro.id;

  this.formulario = [...registro.valores];

  this.mostrarFormulario = true;

  this.cdr.detectChanges();

  document.getElementById('formulario-entrega')
    ?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });

}

  // GUARDAR ENTREGA

  guardar(): void {

    this.error = '';

    const valores = this.formulario.map(
      v => String(v ?? '').trim()
    );

    if (
      !valores[0] ||
      !valores[1] ||
      !valores[2] ||
      !valores[3]
    ) {

      alert('Completa el pedido, cliente, modalidad y fecha.');
      return;

    }

    const entrega: Partial<Entrega> = {

      pedido: valores[0],
      cliente: valores[1],
      modalidad: valores[2],
      fecha: valores[3],
      direccion: valores[4],
      estado: valores[5] || 'Programada'

    };

    const peticion = this.editandoId !== null

      ? this.tiendaService.actualizarEntrega(
          this.editandoId,
          entrega
        )

      : this.tiendaService.crearEntrega(entrega);

    peticion.subscribe({

      next: () => {

        this.mostrarFormulario = false;
        this.editandoId = null;
        this.busqueda = '';

        this.cargarEntregas();

      },

      error: (err) => {

        console.error('Error al guardar entrega:', err);

        this.error =
          err.error?.error || 'No se pudo guardar la entrega.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

  // ELIMINAR ENTREGA

  eliminar(id: number): void {

    if (!confirm('¿Eliminar esta entrega?')) {
      return;
    }

    this.error = '';

    this.tiendaService.eliminarEntrega(id).subscribe({

      next: () => {

        this.cargarEntregas();

      },

      error: (err) => {

        console.error('Error al eliminar entrega:', err);

        this.error = 'No se pudo eliminar la entrega.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

}
