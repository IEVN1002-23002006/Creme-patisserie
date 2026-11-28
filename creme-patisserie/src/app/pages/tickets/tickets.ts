
import {
  Component,
  OnInit,
  ChangeDetectorRef
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import {
  TiendaService,
  RegistroModulo,
  Ticket
} from '../../services/tienda';

@Component({
  selector: 'app-tickets',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './tickets.html',
  styleUrl: './tickets.css'
})
export class Tickets implements OnInit {

  busqueda = '';
  mostrarFormulario = false;
  editandoId: number | null = null;

  cargando = false;
  error = '';

  columnas = [
    'Folio',
    'Venta',
    'Cliente',
    'Fecha',
    'Importe',
    'Estado'
  ];

  registros: RegistroModulo[] = [];

  formulario: string[] = this.columnas.map(() => '');

  constructor(
    private tiendaService: TiendaService,
    private cdr: ChangeDetectorRef
  ) {}

  // CARGA INICIAL

  ngOnInit(): void {
    this.cargarTickets();
  }

  // CONSULTAR TICKETS DESDE MYSQL

  cargarTickets(): void {

    this.cargando = true;
    this.error = '';

    this.tiendaService.listarTickets().subscribe({

      next: (datos) => {

        this.registros = datos.map(ticket => ({

          id: ticket.id,

          valores: [
            String(ticket.folio ?? ''),
            String(ticket.venta ?? ''),
            String(ticket.cliente ?? ''),
            String(ticket.fecha ?? ''),
            String(ticket.importe ?? ''),
            String(ticket.estado ?? '')
          ]

        }));

        this.cargando = false;

        console.log(
          'Tickets cargados:',
          this.registros.length
        );

        this.cdr.detectChanges();

      },

      error: (err) => {

        console.error('Error al cargar tickets:', err);

        this.error = 'No se pudieron cargar los tickets.';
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

  // FILTRAR TICKETS

  get filtrados(): RegistroModulo[] {

    const termino = this.normalizar(this.busqueda);

    // Mostrar todos los tickets si no hay búsqueda.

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

  // NUEVO TICKET

  nuevo(): void {

    this.error = '';
    this.editandoId = null;

    this.formulario = this.columnas.map(() => '');

    this.mostrarFormulario = true;

  }

  // EDITAR TICKET

  editar(registro: RegistroModulo): void {

    this.error = '';
    this.editandoId = registro.id;

    this.formulario = registro.valores.map(
      v => String(v ?? '')
    );

    this.mostrarFormulario = true;

  }

  // GUARDAR TICKET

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

      alert('Completa todos los campos del ticket.');
      return;

    }

    const importe = Number(valores[4]);

    // VALIDAR IMPORTE

    if (
      !Number.isFinite(importe) ||
      importe <= 0
    ) {

      alert('Ingresa un importe válido mayor a cero.');
      return;

    }

    const ticket: Partial<Ticket> = {

      folio: valores[0],
      venta: valores[1],
      cliente: valores[2],
      fecha: valores[3],
      importe,
      estado: valores[5]

    };

    const peticion = this.editandoId !== null

      ? this.tiendaService.actualizarTicket(
          this.editandoId,
          ticket
        )

      : this.tiendaService.crearTicket(ticket);

    peticion.subscribe({

      next: () => {

        this.mostrarFormulario = false;
        this.editandoId = null;
        this.busqueda = '';

        this.formulario = this.columnas.map(() => '');

        this.cargarTickets();

      },

      error: (err) => {

        console.error('Error al guardar ticket:', err);

        this.error =
          err.error?.error ||
          'No se pudo guardar el ticket.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

  // ELIMINAR TICKET

  eliminar(id: number): void {

    if (!confirm('¿Eliminar este ticket?')) {
      return;
    }

    this.error = '';

    this.tiendaService.eliminarTicket(id).subscribe({

      next: () => {

        this.cargarTickets();

      },

      error: (err) => {

        console.error('Error al eliminar ticket:', err);

        this.error =
          err.error?.error ||
          'No se pudo eliminar el ticket.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

}
