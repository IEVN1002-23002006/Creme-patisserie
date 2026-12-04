import { API_URL } from '../config/api.config';
import { Injectable, signal, computed, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';

export interface Pastel {
  id: string;
  id_num?: number;
  codigo: string;
  nombre: string;
  descripcion: string;
  precio: number;
  imagen: string;
  notas: string;
}

export interface ItemCarrito {
  pastel: Pastel;
  cantidad: number;
}

export interface Cliente {
  id: number;
  codigo: string;
  nombre: string;
  telefono: string;
  correo: string;
  ultimo_pedido: string;
  estado: string;
}

export interface Ingrediente {
  id: number;
  codigo: string;
  ingrediente: string;
  categoria: string;
  unidad: string;
  cantidad: number;
  costo_unitario: number;
}

export interface Ticket {
  id: number;
  folio: string;
  venta: string;
  cliente: string;
  fecha: string;
  importe: number;
  estado: string;
}


export interface Usuario {
  id: number;
  nombre: string;
  correo: string;
  telefono: string;
  rol: string;
  token?: string;
}

export interface Venta {
  id: number;
  folio: string;
  cliente: string;
  producto: string;
  fecha: string;
  total: number;
  metodo_pago: string;
}

export interface AlertaStock {
  ingrediente_id: number;
  ingrediente: string;
  unidad: string;
  requerido: number;
  disponible: number;
  faltante: number;
  mensaje: string;
}

export interface ReposicionStock {
  ingrediente_id: number;
  cantidad: number;
  motivo?: string;
}

export interface RespuestaReposicion {
  mensaje: string;
  ingrediente: string;
  unidad: string;
  cantidad_agregada: number;
  existencia_anterior: number;
  existencia_nueva: number;
}

export interface Stock {
  id: number;
  codigo: string;
  ingrediente: string;
  existencia: number;
  minimo: number;
  unidad: string;
  estado: string;
}

export interface Proveedor {
  id: number;
  codigo: string;
  proveedor: string;
  contacto: string;
  telefono: string;
  producto: string;
  estado: string;
}

export interface Entrega {
  id: number;
  pedido: string;
  cliente: string;
  modalidad: string;
  fecha: string;
  direccion: string;
  estado: string;
}


export interface Vendedor {
  id: number;
  codigo: string;
  vendedor: string;
  telefono: string;
  correo: string;
  zona: string;
  comision: number;
  estado: string;
}


export interface Mayoreo {
  id: number;
  codigo: string;
  tipo_cliente: string;
  compra_minima: number;
  descuento: number;
  vigencia: string;
  estado: string;
}


export interface RegistroModulo {
  id: number;
  valores: string[];
}

@Injectable({ providedIn: 'root' })
export class TiendaService {
  private http = inject(HttpClient);
  private router = inject(Router);

  readonly apiUrl = API_URL;

  pastelesSignal = signal<Pastel[]>([]);

  get pasteles(): Pastel[] {
    return this.pastelesSignal();
  }

  private obtenerUsuarioAlmacenado(): Usuario | null {
    if (typeof window !== 'undefined' && window.localStorage) {
      const u = localStorage.getItem('creme_usuario');
      if (u) {
        try {
          return JSON.parse(u);
        } catch {
          return null;
        }
      }
    }
    return null;
  }

  private obtenerCarritoAlmacenado(): ItemCarrito[] {
    if (typeof window !== 'undefined' && window.localStorage) {
      const c = localStorage.getItem('creme_carrito');
      if (c) {
        try {
          return JSON.parse(c);
        } catch {
          return [];
        }
      }
    }
    return [];
  }

  private guardarCarrito(items: ItemCarrito[]) {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem('creme_carrito', JSON.stringify(items));
    }
  }

  usuarioActual = signal<Usuario | null>(this.obtenerUsuarioAlmacenado());
  usuarioLogueado = computed(() => this.usuarioActual() !== null);
  carrito = signal<ItemCarrito[]>(this.usuarioActual() ? this.obtenerCarritoAlmacenado() : []);

  constructor() {

  queueMicrotask(() => {
    this.cargarProductos();
  });

}

  cargarProductos() {
    this.http.get<Pastel[]>(`${this.apiUrl}/productos`).subscribe({
      next: (data) => {
        this.pastelesSignal.set(data);
      },
      error: (err) =>
        console.error('Error cargando productos desde Flask:', err)
    });
  }

  totalItems = computed(() =>
    this.carrito().reduce((acc, item) => acc + item.cantidad, 0)
  );

  // SUBTOTAL DEL CARRITO

subtotal = computed(() =>
  this.carrito().reduce(
    (acc, item) =>
      acc + Number(item.pastel.precio) * item.cantidad,
    0
  )
);

// PORCENTAJE DE DESCUENTO

porcentajeDescuento = computed(() => {
  const cantidad = this.totalItems();

  if (cantidad >= 5) return 10;
  if (cantidad >= 3) return 5;

  return 0;
});

// IMPORTE DEL DESCUENTO

descuento = computed(() =>
  Math.round(
    this.subtotal() * this.porcentajeDescuento()
  ) / 100
);

// SUBTOTAL CON DESCUENTO

subtotalConDescuento = computed(() =>
  Math.round(
    (this.subtotal() - this.descuento()) * 100
  ) / 100
);

// MENSAJE PROMOCIONAL

mensajeDescuento = computed(() => {
  const cantidad = this.totalItems();

  if (cantidad === 0) return '';

  if (cantidad >= 5) {
    return '¡Disfruta un 10% de descuento en tus pasteles!';
  }

  if (cantidad >= 3) {
    return `¡Ya tienes un 5% de descuento! Agrega ${
      5 - cantidad
    } pastel(es) más y obtén un 10%.`;
  }

  return `Agrega ${
    3 - cantidad
  } pastel(es) más y obtén un 5% de descuento.`;
});

  login(correo: string, password: string): Observable<Usuario> {
    return this.http.post<Usuario>(`${this.apiUrl}/auth/login`, { correo, password }).pipe(
      tap((usuario) => {
        this.establecerUsuario(usuario);
      })
    );
  }

  registro(datos: { nombre: string; correo: string; password: string; telefono: string }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/auth/registro`, datos).pipe(
      tap((usuario) => {
        this.establecerUsuario(usuario);
      })
    );
  }

  establecerUsuario(usuario: Usuario) {
    this.usuarioActual.set(usuario);
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem('creme_usuario', JSON.stringify(usuario));
    }
    this.carrito.set(this.obtenerCarritoAlmacenado());
  }

  cerrarSesion() {
    this.usuarioActual.set(null);
    this.carrito.set([]);
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.removeItem('creme_usuario');
      localStorage.removeItem('creme_carrito');
    }
    this.router.navigate(['/login']);
  }

  agregarAlCarrito(pastel: Pastel, cantidad = 1): boolean {
    if (!this.usuarioLogueado()) {
      this.router.navigate(['/login'], {
        queryParams: {
          returnUrl: '/catalogo',
          mensaje: 'Debes iniciar sesión para agregar pasteles al carrito y realizar tu compra.'
        }
      });
      return false;
    }

    this.carrito.update(items => {
      const existe = items.find(i => i.pastel.id === pastel.id);
      let nuevos: ItemCarrito[];

      if (existe) {
        nuevos = items.map(i =>
          i.pastel.id === pastel.id
            ? { ...i, cantidad: i.cantidad + cantidad }
            : i
        );
      } else {
        nuevos = [...items, { pastel, cantidad }];
      }

      this.guardarCarrito(nuevos);
      return nuevos;
    });
    return true;
  }

  actualizarCantidad(id: string, delta: number) {
    if (!this.usuarioLogueado()) {
      return;
    }
    this.carrito.update(items => {
      const nuevos = items
        .map(i =>
          i.pastel.id === id
            ? { ...i, cantidad: i.cantidad + delta }
            : i
        )
        .filter(i => i.cantidad > 0);
      this.guardarCarrito(nuevos);
      return nuevos;
    });
  }

  eliminarDelCarrito(id: string) {
    if (!this.usuarioLogueado()) {
      return;
    }
    this.carrito.update(items => {
      const nuevos = items.filter(i => i.pastel.id !== id);
      this.guardarCarrito(nuevos);
      return nuevos;
    });
  }

  limpiarCarrito() {
    this.carrito.set([]);
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.removeItem('creme_carrito');
    }
  }

  crearPedidoDesdeCheckout(payload: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/pedidos`, payload);
  }

  listarPedidos(cliente?: string, telefono?: string): Observable<any[]> {
    let url = `${this.apiUrl}/pedidos`;
    const params: string[] = [];
    if (cliente) params.push(`cliente=${encodeURIComponent(cliente)}`);
    if (telefono) params.push(`telefono=${encodeURIComponent(telefono)}`);
    if (params.length > 0) url += `?${params.join('&')}`;
    return this.http.get<any[]>(url);
  }
  registrarPagoPedido(
    pedidoId: number,
    tipo: 'anticipo' | 'liquidacion' | 'abono',
    metodoPago?: string,
    monto?: number
  ): Observable<any> {
    return this.http.post(`${this.apiUrl}/pedidos/${pedidoId}/pagos`, {
      tipo,
      metodoPago,
      monto
    });
  }

  // CLIENTES

  listarClientes(): Observable<Cliente[]> {
    return this.http.get<Cliente[]>(`${this.apiUrl}/clientes`);
  }

  crearCliente(cliente: Partial<Cliente>): Observable<any> {
    return this.http.post(`${this.apiUrl}/clientes`, cliente);
  }

  actualizarCliente(id: number, cliente: Partial<Cliente>): Observable<any> {
    return this.http.put(`${this.apiUrl}/clientes/${id}`, cliente);
  }

  eliminarCliente(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/clientes/${id}`);
  }


// INGREDIENTES
listarIngredientes(): Observable<Ingrediente[]> {
  return this.http.get<Ingrediente[]>(`${this.apiUrl}/ingredientes`);
}

crearIngrediente(ingrediente: Partial<Ingrediente>): Observable<any> {
  return this.http.post(`${this.apiUrl}/ingredientes`, ingrediente);
}

actualizarIngrediente(id: number, ingrediente: Partial<Ingrediente>): Observable<any> {
  return this.http.put(`${this.apiUrl}/ingredientes/${id}`, ingrediente);
}

eliminarIngrediente(id: number): Observable<any> {
  return this.http.delete(`${this.apiUrl}/ingredientes/${id}`);
}


  // TICKETS

  listarTickets(): Observable<Ticket[]> {
    return this.http.get<Ticket[]>(`${this.apiUrl}/tickets`);
  }

  crearTicket(ticket: Partial<Ticket>): Observable<any> {
    return this.http.post(`${this.apiUrl}/tickets`, ticket);
  }

  actualizarTicket(id: number, ticket: Partial<Ticket>): Observable<any> {
    return this.http.put(`${this.apiUrl}/tickets/${id}`, ticket);
  }

  eliminarTicket(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/tickets/${id}`);
  }


  // USUARIOS

  listarUsuarios(): Observable<Usuario[]> {
    return this.http.get<Usuario[]>(`${this.apiUrl}/usuarios`);
  }

  crearUsuario(usuario: Partial<Usuario> & { password?: string }): Observable<any> {
    return this.http.post(`${this.apiUrl}/usuarios`, usuario);
  }

  actualizarUsuario(id: number, usuario: Partial<Usuario> & { password?: string }): Observable<any> {
    return this.http.put(`${this.apiUrl}/usuarios/${id}`, usuario);
  }

  eliminarUsuario(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/usuarios/${id}`);
  }

  //ventas
listarVentas(): Observable<Venta[]> {
  return this.http.get<Venta[]>(`${this.apiUrl}/ventas`);
}

crearVenta(venta: Partial<Venta>): Observable<any> {
  return this.http.post(`${this.apiUrl}/ventas`, venta);
}

actualizarVenta(id: number, venta: Partial<Venta>): Observable<any> {
  return this.http.put(`${this.apiUrl}/ventas/${id}`, venta);
}

eliminarVenta(id: number): Observable<any> {
  return this.http.delete(`${this.apiUrl}/ventas/${id}`);
}

  // MODULOS GENERICOS (OTROS APARTADOS)

  listarModulo(modulo: string): Observable<RegistroModulo[]> {
    return this.http.get<RegistroModulo[]>(`${this.apiUrl}/modulos/${modulo}`);
  }

  crearModulo(modulo: string, valores: string[]): Observable<RegistroModulo> {
    return this.http.post<RegistroModulo>(
      `${this.apiUrl}/modulos/${modulo}`,
      { valores }
    );
  }


  // STOCK

  // ALERTAS DE INVENTARIO

listarAlertasStock(): Observable<AlertaStock[]> {
  return this.http.get<AlertaStock[]>(
    `${this.apiUrl}/alertas-stock`
  );
}

// REPOSICIÓN DE INGREDIENTES

reponerStock(
  datos: ReposicionStock
): Observable<RespuestaReposicion> {
  return this.http.post<RespuestaReposicion>(
    `${this.apiUrl}/stock/reposicion`,
    datos
  );
}

  listarStock(): Observable<Stock[]> {
    return this.http.get<Stock[]>(`${this.apiUrl}/stock`);
  }

  crearStock(stock: Partial<Stock>): Observable<any> {
    return this.http.post(`${this.apiUrl}/stock`, stock);
  }

  actualizarStock(id: number, stock: Partial<Stock>): Observable<any> {
    return this.http.put(`${this.apiUrl}/stock/${id}`, stock);
  }

  eliminarStock(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/stock/${id}`);
  }


  // PROVEEDORES
  listarProveedores(): Observable<Proveedor[]> {
    return this.http.get<Proveedor[]>(`${this.apiUrl}/proveedores`);
  }

  crearProveedor(proveedor: Partial<Proveedor>): Observable<any> {
    return this.http.post(`${this.apiUrl}/proveedores`, proveedor);
  }

  actualizarProveedor(id: number, proveedor: Partial<Proveedor>): Observable<any> {
    return this.http.put(`${this.apiUrl}/proveedores/${id}`, proveedor);
  }

  eliminarProveedor(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/proveedores/${id}`);
  }


  // ENTREGAS
  listarEntregas(): Observable<Entrega[]> {
    return this.http.get<Entrega[]>(`${this.apiUrl}/entregas`);
  }

  crearEntrega(entrega: Partial<Entrega>): Observable<any> {
    return this.http.post(`${this.apiUrl}/entregas`, entrega);
  }

  actualizarEntrega(id: number, entrega: Partial<Entrega>): Observable<any> {
    return this.http.put(`${this.apiUrl}/entregas/${id}`, entrega);
  }

  eliminarEntrega(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/entregas/${id}`);
  }


  // VENDEDORES
  listarVendedores(): Observable<Vendedor[]> {
    return this.http.get<Vendedor[]>(`${this.apiUrl}/vendedores`);
  }

  crearVendedor(vendedor: Partial<Vendedor>): Observable<any> {
    return this.http.post(`${this.apiUrl}/vendedores`, vendedor);
  }

  actualizarVendedor(id: number, vendedor: Partial<Vendedor>): Observable<any> {
    return this.http.put(`${this.apiUrl}/vendedores/${id}`, vendedor);
  }

  eliminarVendedor(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/vendedores/${id}`);
  }

  //mayoreo

listarMayoreo(): Observable<Mayoreo[]> {
  return this.http.get<Mayoreo[]>(`${this.apiUrl}/mayoreo`);
}

crearMayoreo(mayoreo: Partial<Mayoreo>): Observable<any> {
  return this.http.post(`${this.apiUrl}/mayoreo`, mayoreo);
}

actualizarMayoreo(id: number, mayoreo: Partial<Mayoreo>): Observable<any> {
  return this.http.put(`${this.apiUrl}/mayoreo/${id}`, mayoreo);
}

eliminarMayoreo(id: number): Observable<any> {
  return this.http.delete(`${this.apiUrl}/mayoreo/${id}`);
}


  actualizarModulo(
    modulo: string,
    id: number,
    valores: string[]
  ): Observable<RegistroModulo> {
    return this.http.put<RegistroModulo>(
      `${this.apiUrl}/modulos/${modulo}/${id}`,
      { valores }
    );
  }

  eliminarModulo(modulo: string, id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/modulos/${modulo}/${id}`);
  }
}
