
import {
  Component,
  OnInit,
  ChangeDetectorRef
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { CurrencyPipe } from '@angular/common';
import { TiendaService, Ingrediente } from '../../services/tienda';

@Component({
  selector: 'app-ingredientes',
  standalone: true,
  imports: [FormsModule, CurrencyPipe],
  templateUrl: './ingredientes.html',
  styleUrl: './ingredientes.css'
})
export class Ingredientes implements OnInit {

  busqueda = '';
  mostrarFormulario = false;
  editandoId: number | null = null;

  cargando = false;
  error = '';

  columnas = [
    'Código',
    'Ingrediente',
    'Categoría',
    'Unidad',
    'Cantidad',
    'Costo unitario'
  ];

  registros: Ingrediente[] = [];

  formulario: Partial<Ingrediente> = this.formularioVacio();

  constructor(
    private tiendaService: TiendaService,
    private cdr: ChangeDetectorRef
  ) {}

  // CARGA INICIAL

  ngOnInit(): void {
    this.cargarIngredientes();
  }

  // FORMULARIO VACÍO

  formularioVacio(): Partial<Ingrediente> {

    return {
      codigo: '',
      ingrediente: '',
      categoria: '',
      unidad: '',
      cantidad: 0,
      costo_unitario: 0
    };

  }

  // CONSULTAR INGREDIENTES DESDE MYSQL

  cargarIngredientes(): void {

    this.cargando = true;
    this.error = '';

    this.tiendaService.listarIngredientes().subscribe({

      next: (datos) => {

        this.registros = datos.map(item => ({
          ...item,
          codigo: String(item.codigo ?? ''),
          ingrediente: String(item.ingrediente ?? ''),
          categoria: String(item.categoria ?? ''),
          unidad: String(item.unidad ?? ''),
          cantidad: Number(item.cantidad ?? 0),
          costo_unitario: Number(item.costo_unitario ?? 0)
        }));

        this.cargando = false;

        console.log(
          'Ingredientes cargados:',
          this.registros.length
        );

        this.cdr.detectChanges();

      },

      error: (err) => {

        console.error('Error al cargar ingredientes:', err);

        this.error = 'No se pudieron cargar los ingredientes.';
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

  // FILTRAR INGREDIENTES

  get filtrados(): Ingrediente[] {

    const termino = this.normalizar(this.busqueda);

    // Mostrar todos los ingredientes al entrar.

    if (!termino) {
      return this.registros;
    }

    // Ocultar los registros que no coincidan.

    return this.registros.filter(r =>

      Object.values(r).some(v =>
        this.normalizar(v).includes(termino)
      )

    );

  }

  // NUEVO INGREDIENTE

  // NUEVO INGREDIENTE

nuevo(): void {

  this.error = '';
  this.editandoId = null;

  this.formulario = this.formularioVacio();
  this.mostrarFormulario = true;

  this.cdr.detectChanges();

  document.getElementById('formulario-ingrediente')
    ?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });

}

// EDITAR INGREDIENTE

editar(registro: Ingrediente): void {

  this.error = '';
  this.editandoId = registro.id;

  this.formulario = { ...registro };
  this.mostrarFormulario = true;

  this.cdr.detectChanges();

  document.getElementById('formulario-ingrediente')
    ?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });

}

// CANCELAR FORMULARIO

cancelar(): void {

  this.mostrarFormulario = false;
  this.editandoId = null;
  this.error = '';

  this.formulario = this.formularioVacio();

  this.cdr.detectChanges();

}

  // GUARDAR INGREDIENTE

  guardar(): void {

    this.error = '';

    if (
      !this.formulario.codigo?.trim() ||
      !this.formulario.ingrediente?.trim()
    ) {

      alert('Completa el código y el nombre del ingrediente.');
      return;

    }

    const cantidad = Number(this.formulario.cantidad ?? 0);
    const costo = Number(this.formulario.costo_unitario ?? 0);

    if (
      !Number.isFinite(cantidad) ||
      !Number.isFinite(costo) ||
      cantidad < 0 ||
      costo < 0
    ) {

      alert('La cantidad y el costo deben ser números válidos y no negativos.');
      return;

    }

    const ingrediente: Partial<Ingrediente> = {

      ...this.formulario,

      codigo: this.formulario.codigo.trim(),
      ingrediente: this.formulario.ingrediente.trim(),
      categoria: this.formulario.categoria?.trim() || '',
      unidad: this.formulario.unidad?.trim() || '',
      cantidad: cantidad,
      costo_unitario: costo

    };

    const peticion = this.editandoId !== null

      ? this.tiendaService.actualizarIngrediente(
          this.editandoId,
          ingrediente
        )

      : this.tiendaService.crearIngrediente(
          ingrediente
        );

    peticion.subscribe({

      next: () => {

        this.cancelar();
        this.busqueda = '';

        this.cdr.detectChanges();

        this.cargarIngredientes();

      },

      error: (err) => {

        console.error('Error al guardar ingrediente:', err);

        this.error =
          err.error?.error || 'No se pudo guardar el ingrediente.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

  // ELIMINAR INGREDIENTE

  eliminar(id: number): void {

    if (!confirm('¿Eliminar este ingrediente?')) {
      return;
    }

    this.error = '';

    this.tiendaService.eliminarIngrediente(id).subscribe({

      next: () => {

        this.cargarIngredientes();

      },

      error: (err) => {

        console.error('Error al eliminar ingrediente:', err);

        this.error =
          err.error?.error || 'No se pudo eliminar el ingrediente.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

}
