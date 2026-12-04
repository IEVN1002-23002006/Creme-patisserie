import { API_URL } from '../../config/api.config';
import {
  Component,
  OnInit,
  inject,
  ChangeDetectorRef
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';

interface IngredienteReceta {
  receta_id: number;
  ingrediente_id: number;
  ingrediente: string;
  unidad: string;
  cantidad: number;
  costo_unitario: number;
  costo: number;
}

interface Receta {
  producto_id: number;
  codigo: string;
  pastel: string;
  imagen: string;
  activo: number | boolean;
  ingredientes: IngredienteReceta[];
  total_ingredientes: number;
  costo_produccion: number;
  tiene_receta: boolean;
}

interface IngredienteCatalogo {
  id: number;
  ingrediente: string;
  unidad: string;
  costo_unitario: number;
}

interface IngredienteEdicion {
  ingrediente_id: number;
  cantidad: number;
}

@Component({
  selector: 'app-recetas',
  standalone: true,
  imports: [FormsModule, DecimalPipe],
  templateUrl: './recetas.html',
  styleUrl: './recetas.css'
})
export class Recetas implements OnInit {

  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);

  private apiUrl = `${API_URL}/recetas`;
  private ingredientesUrl = `${API_URL}/ingredientes`;

  recetas: Receta[] = [];

  busqueda = '';
  cargando = false;
  error = '';
  mensajeExito = '';

  detalle: Receta | null = null;

  ingredientes: IngredienteCatalogo[] = [];

  mostrarFormulario = false;
  guardandoReceta = false;
  cargandoIngredientes = false;

  recetaSeleccionada: Receta | null = null;
  ingredientesEdicion: IngredienteEdicion[] = [];

  ingredienteSeleccionado: number | null = null;
  cantidadSeleccionada: number | null = null;

  errorFormulario = '';

  ngOnInit(): void {
    this.cargarRecetas();
  }

  cargarRecetas(): void {
    this.cargando = true;
    this.error = '';

    this.http.get<Receta[]>(this.apiUrl).subscribe({

      next: (data) => {
        this.recetas = data;
        this.cargando = false;
        this.cdr.detectChanges();
      },

      error: (err) => {
        console.error('Error al cargar recetas:', err);

        this.error = err.error?.error ||
          'No se pudieron cargar las recetas.';

        this.cargando = false;
        this.cdr.detectChanges();
      }

    });
  }

  private normalizar(valor: unknown): string {
    return String(valor ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  get recetasFiltradas(): Receta[] {

    const texto = this.normalizar(this.busqueda);

    return this.recetas.filter(r =>
      this.normalizar(r.pastel).includes(texto) ||
      this.normalizar(r.codigo).includes(texto)
    );
  }

  get totalProductos(): number {
    return this.recetas.length;
  }

  get totalRecetas(): number {
    return this.recetas.filter(r => r.tiene_receta).length;
  }

  get productosSinReceta(): number {
    return this.recetas.filter(r => !r.tiene_receta).length;
  }

  verDetalle(receta: Receta): void {
    this.detalle = receta;
    this.cdr.detectChanges();
  }

  cerrarDetalle(): void {
    this.detalle = null;
    this.cdr.detectChanges();
  }

  cargarIngredientes(): void {

  this.cargandoIngredientes = true;

  this.http.get<IngredienteCatalogo[]>(
    this.ingredientesUrl
  ).subscribe({

    next: (data) => {
      this.ingredientes = data.map(i => ({
        ...i,
        id: Number(i.id),
        costo_unitario: Number(i.costo_unitario || 0)
      }));

      this.cargandoIngredientes = false;
      this.cdr.detectChanges();
    },

    error: () => {
      this.errorFormulario =
        'No se pudieron cargar los ingredientes.';

      this.cargandoIngredientes = false;
      this.cdr.detectChanges();
    }

  });
}

editarReceta(receta: Receta): void {

  this.detalle = null;
  this.errorFormulario = '';
  this.mensajeExito = '';

  this.recetaSeleccionada = receta;

  this.ingredientesEdicion = receta.ingredientes.map(i => ({
    ingrediente_id: i.ingrediente_id,
    cantidad: Number(i.cantidad)
  }));

  this.ingredienteSeleccionado = null;
  this.cantidadSeleccionada = null;

  this.mostrarFormulario = true;

  this.cargarIngredientes();
}

get ingredienteActual(): IngredienteCatalogo | undefined {

  return this.ingredientes.find(
    i => i.id === this.ingredienteSeleccionado
  );
}

obtenerIngrediente(id: number): IngredienteCatalogo | undefined {

  return this.ingredientes.find(i => i.id === id);
}

get ingredientesDisponibles(): IngredienteCatalogo[] {

  return this.ingredientes.filter(i =>
    !this.ingredientesEdicion.some(
      item => item.ingrediente_id === i.id
    )
  );
}

private cantidadValida(cantidad: number): boolean {

  return Number.isFinite(cantidad) &&
    cantidad > 0 &&
    cantidad <= 99999999.9999 &&
    Number(cantidad.toFixed(4)) === cantidad;
}

agregarIngrediente(): void {

  if (this.guardandoReceta) return;

  this.errorFormulario = '';

  const ingrediente = this.ingredienteActual;
  const cantidad = Number(this.cantidadSeleccionada);

  if (!ingrediente) {
    this.errorFormulario = 'Selecciona un ingrediente.';
    return;
  }

  if (!this.cantidadValida(cantidad)) {
    this.errorFormulario =
      'Ingresa una cantidad positiva con máximo 4 decimales.';
    return;
  }

  const existe = this.ingredientesEdicion.some(
    i => i.ingrediente_id === ingrediente.id
  );

  if (existe) {
    this.errorFormulario =
      'Este ingrediente ya está registrado.';
    return;
  }

  this.ingredientesEdicion.push({
    ingrediente_id: ingrediente.id,
    cantidad
  });

  this.ingredienteSeleccionado = null;
  this.cantidadSeleccionada = null;

  this.cdr.detectChanges();
}

eliminarIngrediente(id: number): void {

  if (this.guardandoReceta) return;

  this.ingredientesEdicion =
    this.ingredientesEdicion.filter(
      i => i.ingrediente_id !== id
    );
}

get costoRecetaEdicion(): number {

  return this.ingredientesEdicion.reduce((total, item) => {

    const ingrediente = this.obtenerIngrediente(
      item.ingrediente_id
    );

    return total +
      Number(item.cantidad || 0) *
      Number(ingrediente?.costo_unitario || 0);

  }, 0);
}

cerrarFormulario(): void {

  if (this.guardandoReceta) return;

  this.mostrarFormulario = false;
  this.recetaSeleccionada = null;
  this.ingredientesEdicion = [];
  this.ingredienteSeleccionado = null;
  this.cantidadSeleccionada = null;
  this.errorFormulario = '';

  this.cdr.detectChanges();
}

guardarReceta(): void {

  if (
    this.guardandoReceta ||
    this.cargandoIngredientes ||
    !this.recetaSeleccionada
  ) return;

  this.errorFormulario = '';

  if (this.ingredientesEdicion.length === 0) {
    this.errorFormulario =
      'Agrega al menos un ingrediente.';
    return;
  }

  const cantidadesInvalidas =
    this.ingredientesEdicion.some(
      i => !this.cantidadValida(Number(i.cantidad))
    );

  if (cantidadesInvalidas) {
    this.errorFormulario =
      'Revisa las cantidades de los ingredientes.';
    return;
  }

  const datos = {
    ingredientes: this.ingredientesEdicion.map(i => ({
      ingrediente_id: i.ingrediente_id,
      cantidad: Number(i.cantidad)
    }))
  };

  this.guardandoReceta = true;

  this.http.put<{ mensaje: string }>(
    `${this.apiUrl}/${this.recetaSeleccionada.producto_id}`,
    datos
  ).subscribe({

    next: (respuesta) => {

      this.guardandoReceta = false;

      this.cerrarFormulario();

      this.mensajeExito =
        respuesta.mensaje ||
        'Receta guardada correctamente.';

      this.cargarRecetas();
      this.cdr.detectChanges();
    },

    error: (err) => {

      this.guardandoReceta = false;

      this.errorFormulario =
        err.error?.error ||
        'No se pudo guardar la receta.';

      this.cdr.detectChanges();
    }

  });
  }
}
