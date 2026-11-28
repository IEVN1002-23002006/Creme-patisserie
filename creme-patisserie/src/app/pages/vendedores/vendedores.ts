
import {
  Component,
  OnInit,
  ChangeDetectorRef
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { TiendaService, Vendedor } from '../../services/tienda';

interface Registro {
  id: number;
  valores: string[];
}

@Component({
  selector: 'app-vendedores',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './vendedores.html',
  styleUrl: './vendedores.css'
})
export class Vendedores implements OnInit {

  busqueda = '';
  mostrarFormulario = false;
  editandoId: number | null = null;

  cargando = false;
  error = '';

  columnas = [
    'Código',
    'Nombre',
    'Teléfono',
    'Correo',
    'Zona',
    'Comisión (%)',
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
    this.cargarVendedores();
  }

  // CONSULTAR VENDEDORES DESDE MYSQL

  cargarVendedores(): void {

    this.cargando = true;
    this.error = '';

    this.tiendaService.listarVendedores().subscribe({

      next: (data) => {

        this.registros = data.map((item: Vendedor) => ({

          id: item.id,

          valores: [
            String(item.codigo ?? ''),
            String(item.vendedor ?? ''),
            String(item.telefono ?? ''),
            String(item.correo ?? ''),
            String(item.zona ?? ''),
            String(item.comision ?? ''),
            String(item.estado ?? '')
          ]

        }));

        this.cargando = false;

        console.log(
          'Vendedores cargados:',
          this.registros.length
        );

        this.cdr.detectChanges();

      },

      error: (err) => {

        console.error('Error al cargar vendedores:', err);

        this.error = 'No se pudieron cargar los vendedores.';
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

  // FILTRAR VENDEDORES

  get filtrados(): Registro[] {

    const termino = this.normalizar(this.busqueda);

    // Mostrar todos los vendedores si no hay búsqueda.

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

  // NUEVO VENDEDOR

  nuevo(): void {

  this.error = '';
  this.editandoId = null;

  this.formulario = [
    '',
    '',
    '',
    '',
    '',
    '0',
    'Activo'
  ];

  this.mostrarFormulario = true;

  this.cdr.detectChanges();

  document.getElementById('formulario-vendedor')
    ?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });

}

  // EDITAR VENDEDOR

  editar(registro: Registro): void {

  this.error = '';
  this.editandoId = registro.id;

  this.formulario = [...registro.valores];

  this.mostrarFormulario = true;

  this.cdr.detectChanges();

  document.getElementById('formulario-vendedor')
    ?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });

}

cancelar(): void {
  this.mostrarFormulario = false;
  this.editandoId = null;
  this.error = '';

  this.formulario = [
    '',
    '',
    '',
    '',
    '',
    'Programada'
  ];

  this.cdr.detectChanges();
}
  // GUARDAR VENDEDOR

  guardar(): void {

    this.error = '';

    const valores = this.formulario.map(
      v => String(v ?? '').trim()
    );

    // VALIDAR CAMPOS OBLIGATORIOS

    if (!valores[0] || !valores[1]) {

      alert('Completa el código y nombre del vendedor.');
      return;

    }

    // VALIDAR CORREO ELECTRÓNICO

    const correoValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (
      valores[3] &&
      !correoValido.test(valores[3])
    ) {

      alert('Ingresa un correo electrónico válido.');
      return;

    }

    const comision = Number(valores[5]);

    // VALIDAR COMISIÓN

    if (
      valores[5] === '' ||
      !Number.isFinite(comision) ||
      comision < 0 ||
      comision > 100
    ) {

      alert('Ingresa una comisión válida entre 0 y 100%.');
      return;

    }

    const vendedor: Partial<Vendedor> = {

      codigo: valores[0],
      vendedor: valores[1],
      telefono: valores[2],
      correo: valores[3],
      zona: valores[4],
      comision,
      estado: valores[6] || 'Activo'

    };

    const peticion = this.editandoId !== null

      ? this.tiendaService.actualizarVendedor(
          this.editandoId,
          vendedor
        )

      : this.tiendaService.crearVendedor(
          vendedor
        );

    peticion.subscribe({

      next: () => {

        this.mostrarFormulario = false;
        this.editandoId = null;
        this.busqueda = '';

        this.formulario = [
          '',
          '',
          '',
          '',
          '',
          '0',
          'Activo'
        ];

        this.cargarVendedores();

      },

      error: (err) => {

        console.error('Error al guardar vendedor:', err);

        this.error =
          err.error?.error ||
          'No se pudo guardar el vendedor.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

  // ELIMINAR VENDEDOR

  eliminar(id: number): void {

    if (!confirm('¿Eliminar este vendedor?')) {
      return;
    }

    this.error = '';

    this.tiendaService.eliminarVendedor(id).subscribe({

      next: () => {

        this.cargarVendedores();

      },

      error: (err) => {

        console.error('Error al eliminar vendedor:', err);

        this.error =
          err.error?.error ||
          'No se pudo eliminar el vendedor.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

}
