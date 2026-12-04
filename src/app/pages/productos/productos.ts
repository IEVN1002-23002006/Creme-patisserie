import { API_URL } from '../../config/api.config';
import {
  Component,
  OnInit,
  inject,
  ChangeDetectorRef
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { TiendaService } from '../../services/tienda';

interface Producto {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string;
  precio: number;
  imagen: string;
  activo: boolean;
  tiene_receta: boolean;
  total_ingredientes: number;
}

interface ProductoAPI {
  id: string;
  id_num: number;
  nombre: string;
  descripcion: string;
  precio: number;
  imagen: string;
  codigo?: string;
  activo?: number | boolean;
  tiene_receta?: boolean;
  total_ingredientes?: number;
}

@Component({
  selector: 'app-productos',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './productos.html',
  styleUrl: './productos.css'
})
export class Productos implements OnInit {

  private http = inject(HttpClient);
  private tienda = inject(TiendaService);
  private cdr = inject(ChangeDetectorRef);

  private apiUrl = `${API_URL}/productos`;
  private adminUrl = `${API_URL}/admin/productos`;

  busqueda = '';
  filtroEstado = 'Todos';

  mostrarFormulario = false;
  editandoId: number | null = null;

  cargando = false;
  guardando = false;
  actualizandoEstado = false;

  error = '';
  mensajeExito = '';

  formulario = {
    nombre: '',
    descripcion: '',
    precio: 0,
    imagen: ''
  };

  productos: Producto[] = [];

  ngOnInit(): void {
    this.cargarProductos();
  }

  // CONSULTAR PRODUCTOS ADMINISTRATIVOS

  cargarProductos(): void {

    this.cargando = true;
    this.error = '';

    this.http.get<ProductoAPI[]>(this.adminUrl).subscribe({

      next: (data) => {

        this.productos = data.map(p => ({
          id: Number(p.id_num),
          codigo: String(p.codigo ?? ''),
          nombre: String(p.nombre ?? ''),
          descripcion: String(p.descripcion ?? ''),
          precio: Number(p.precio ?? 0),
          imagen: String(p.imagen ?? ''),
          activo: Number(p.activo) === 1,
          tiene_receta: p.tiene_receta === true,
          total_ingredientes: Number(p.total_ingredientes ?? 0)
        }));

        this.cargando = false;
        this.cdr.detectChanges();

      },

      error: (err) => {

        console.error('Error al cargar productos:', err);

        this.error = err.error?.error ||
          'No se pudieron cargar los productos.';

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

  // FILTRAR PRODUCTOS

  get productosFiltrados(): Producto[] {

    const texto = this.normalizar(this.busqueda);

    return this.productos.filter(producto => {

      const coincideEstado =
        this.filtroEstado === 'Todos' ||
        (this.filtroEstado === 'Activos' && producto.activo) ||
        (this.filtroEstado === 'Inactivos' && !producto.activo) ||
        (this.filtroEstado === 'Sin receta' && !producto.tiene_receta);

      const coincideBusqueda =
        !texto ||
        this.normalizar(producto.id).includes(texto) ||
        this.normalizar(producto.codigo).includes(texto) ||
        this.normalizar(producto.nombre).includes(texto) ||
        this.normalizar(producto.descripcion).includes(texto) ||
        this.normalizar(producto.precio).includes(texto);

      return coincideEstado && coincideBusqueda;

    });

  }

  // INDICADORES

  get totalProductos(): number {
    return this.productos.length;
  }

  get productosActivos(): number {
    return this.productos.filter(p => p.activo).length;
  }

  get productosInactivos(): number {
    return this.productos.filter(p => !p.activo).length;
  }

  get productosSinReceta(): number {
    return this.productos.filter(p => !p.tiene_receta).length;
  }

  // NUEVO PRODUCTO

  nuevoProducto(): void {

    if (this.guardando || this.actualizandoEstado) return;

    this.error = '';
    this.mensajeExito = '';
    this.editandoId = null;

    this.formulario = {
      nombre: '',
      descripcion: '',
      precio: 0,
      imagen: ''
    };

    this.mostrarFormulario = true;

  }

  // EDITAR PRODUCTO

  editarProducto(producto: Producto): void {

    if (this.guardando || this.actualizandoEstado) return;

    this.error = '';
    this.mensajeExito = '';
    this.editandoId = producto.id;

    this.formulario = {
      nombre: producto.nombre,
      descripcion: producto.descripcion,
      precio: producto.precio,
      imagen: producto.imagen
    };

    this.mostrarFormulario = true;

  }

  cancelarFormulario(): void {

    if (this.guardando) return;

    this.mostrarFormulario = false;
    this.editandoId = null;
    this.error = '';

  }

  // GUARDAR PRODUCTO

  guardarProducto(): void {

    if (this.guardando || this.actualizandoEstado) return;

    this.error = '';
    this.mensajeExito = '';

    const nombre = String(
      this.formulario.nombre ?? ''
    ).trim();

    const precio = Number(this.formulario.precio);

    if (!nombre) {
      this.error = 'Ingresa el nombre del producto.';
      return;
    }

    if (!Number.isFinite(precio) || precio <= 0) {
      this.error = 'Ingresa un precio válido mayor a cero.';
      return;
    }

    const datos = {
      nombre,
      descripcion: String(
        this.formulario.descripcion ?? ''
      ).trim(),
      precio,
      imagen: String(
        this.formulario.imagen ?? ''
      ).trim()
    };

    const esNuevo = this.editandoId === null;

    this.guardando = true;

    const peticion = esNuevo

      ? this.http.post<{ mensaje?: string }>(
          this.apiUrl,
          datos
        )

      : this.http.put<{ mensaje?: string }>(
          `${this.apiUrl}/${this.editandoId}`,
          datos
        );

    peticion.subscribe({

      next: (respuesta) => {

        this.guardando = false;

        this.mensajeExito = respuesta.mensaje ||
          (esNuevo
            ? 'Producto registrado. Agrega su receta antes de activarlo.'
            : 'Producto actualizado correctamente.');

        this.actualizarDatos();

      },

      error: (err) => {

        this.guardando = false;

        this.error = err.error?.error ||
          'No se pudo guardar el producto.';

        this.cdr.detectChanges();

      }

    });

  }

  // ACTIVAR O DESACTIVAR PRODUCTO

  cambiarEstadoProducto(producto: Producto): void {

    if (
      this.actualizandoEstado ||
      this.guardando ||
      this.cargando ||
      this.mostrarFormulario
    ) return;

    this.error = '';
    this.mensajeExito = '';

    const nuevoEstado = !producto.activo;

    if (nuevoEstado && !producto.tiene_receta) {

      this.error =
        'Debes registrar la receta del pastel antes de activarlo.';

      return;

    }

    const accion = nuevoEstado ? 'activar' : 'desactivar';

    if (!confirm(`¿Deseas ${accion} ${producto.nombre}?`)) {
      return;
    }

    this.actualizandoEstado = true;

    const datos = {
      nombre: producto.nombre,
      descripcion: producto.descripcion,
      precio: producto.precio,
      imagen: producto.imagen,
      activo: nuevoEstado ? 1 : 0
    };

    this.http.put<{ mensaje: string }>(
      `${this.apiUrl}/${producto.id}`,
      datos
    ).subscribe({

      next: () => {

        this.actualizandoEstado = false;

        this.mensajeExito = nuevoEstado
          ? 'Producto activado correctamente.'
          : 'Producto desactivado correctamente.';

        this.actualizarDatos();

      },

      error: (err) => {

        this.actualizandoEstado = false;

        this.error = err.error?.error ||
          'No se pudo cambiar el estado del producto.';

        this.cdr.detectChanges();

      }

    });

  }

  // ELIMINAR PRODUCTO

  eliminarProducto(id: number): void {

    if (
      this.guardando ||
      this.actualizandoEstado ||
      this.cargando ||
      this.mostrarFormulario
    ) return;

    const producto = this.productos.find(p => p.id === id);

    if (!producto) return;

    if (producto.activo || producto.tiene_receta) {

      this.error =
        'No puedes eliminar un producto activo o con receta. Puedes desactivarlo.';

      return;

    }

    if (!confirm('¿Deseas eliminar este producto?')) {
      return;
    }

    this.error = '';
    this.mensajeExito = '';
    this.guardando = true;

    this.http.delete(
      `${this.apiUrl}/${id}`
    ).subscribe({

      next: () => {

        this.guardando = false;
        this.mensajeExito = 'Producto eliminado correctamente.';

        this.actualizarDatos();

      },

      error: (err) => {

        this.guardando = false;

        this.error = err.error?.error ||
          'No se pudo eliminar el producto.';

        this.cdr.detectChanges();

      }

    });

  }

  // ACTUALIZAR ADMINISTRADOR Y TIENDA

  private actualizarDatos(): void {

    this.mostrarFormulario = false;
    this.editandoId = null;
    this.busqueda = '';
    this.filtroEstado = 'Todos';

    this.formulario = {
      nombre: '',
      descripcion: '',
      precio: 0,
      imagen: ''
    };

    this.cargarProductos();
    this.tienda.cargarProductos();

    this.cdr.detectChanges();

  }

}
