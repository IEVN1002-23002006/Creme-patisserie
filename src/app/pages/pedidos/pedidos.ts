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
type EstadoPedido =
  | 'Pendiente'
  | 'En preparación'
  | 'Entregado';
type EstadoPago =
  | 'Pendiente'
  | 'Anticipo 50%'
  | 'Pago parcial'
  | 'Liquidado'
  | 'Por revisar';
interface Pedido {
  id: number;
  cliente: string;
  telefono?: string;
  correo?: string;
  pastel: string;
  fechaEntrega: string;
  horarioEntrega?: string;
  modalidad: string;
  direccion?: string;
  dedicatoria?: string;
  metodoPago?: string;
  total: number;
  estado: EstadoPedido;
  // DESGLOSE DEL PEDIDO
  subtotal?: number | null;
  porcentajeDescuento?: number | null;
  descuento?: number | null;
  costoEnvio?: number | null;
// ANTICIPOS Y LIQUIDACIÓN
  anticipoRequerido?: number;
  montoPagado?: number | null;
  saldoPendiente?: number | null;
  estadoPago?: EstadoPago;
  folioVenta?: string | null;
  folioTicket?: string | null;
  puedeRegistrarPago?: boolean;
}
interface IngredienteFaltante {
  ingrediente: string;
  unidad: string;
  requerido: number;
  disponible: number;
  faltante: number;
}
interface ProductoCatalogo {
  id: string;
  id_num: number;
  nombre: string;
  precio: number;
  activo?: number | boolean;
}
interface ItemPedido {
  id_num: number;
  nombre: string;
  precio: number;
  cantidad: number;
}
@Component({
  selector: 'app-pedidos',
  standalone: true,
  imports: [FormsModule, DecimalPipe],
  templateUrl: './pedidos.html',
  styleUrl: './pedidos.css'
})
export class Pedidos implements OnInit {
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private apiUrl = `${API_URL}/pedidos`;
private productosUrl = `${API_URL}/productos`;
  pedidos: Pedido[] = [];
  busqueda = '';
  filtroEstado = 'Todos';
  mostrarFormulario = false;
  detalle: Pedido | null = null;
  cargando = false;
  error = '';
  mensajeExito = '';
  actualizandoEstado = false;
  guardandoPedido = false;
  registrandoPago = false;
  // ALERTAS DE INVENTARIO
  mostrarAlertaStock = false;
  faltantes: IngredienteFaltante[] = [];
  pedidoConFaltantes: number | null = null;
  estados: EstadoPedido[] = [
    'Pendiente',
    'En preparación',
    'Entregado'
  ];
  productos: ProductoCatalogo[] = [];
  itemsPedido: ItemPedido[] = [];
  productoSeleccionado: number | null = null;
  cantidadSeleccionada = 1;
  cargandoProductos = false;
  get pasteles(): string[] {
    return this.productos.map(p => p.nombre);
  }
  formulario = {
    cliente: '',
    telefono: '',
    correo: '',
    pastel: '',
    fechaEntrega: '',
    horarioEntrega: '14:00 - 16:00',
    modalidad: 'Recolección',
    direccion: '',
    dedicatoria: '',
    metodoPago: 'Transferencia',
    tipoPago: 'pendiente' as 'pendiente' | 'anticipo' | 'completo',
    total: 0,
    estado: 'Pendiente' as EstadoPedido
  };
  ngOnInit(): void {
    this.cargarPedidos();
    this.cargarProductos();
  }
  cargarPedidos(limpiarError = true): void {
  this.cargando = true;
  if (limpiarError) {
    this.error = '';
  }
  this.http.get<Pedido[]>(this.apiUrl).subscribe({
    next: (data) => {
      this.pedidos = data.map(p => ({
        ...p,
        cliente: p.cliente || '',
        pastel: p.pastel || '',
        total: Number(p.total || 0),
        anticipoRequerido: Number(p.anticipoRequerido ?? 0),
        montoPagado: p.montoPagado == null
          ? null
          : Number(p.montoPagado),
        saldoPendiente: p.saldoPendiente == null
          ? null
          : Number(p.saldoPendiente),
        estadoPago: p.estadoPago || 'Por revisar',
        puedeRegistrarPago: p.puedeRegistrarPago === true
      }));
      if (this.detalle) {
        const actualizado = this.pedidos.find(
          p => p.id === this.detalle!.id
        );
        if (actualizado) {
          this.detalle = actualizado;
        }
      }
      this.cargando = false;
      this.cdr.detectChanges();
    },
    error: (err) => {
      console.error('Error al cargar pedidos:', err);
      this.error = 'No se pudieron cargar los pedidos.';
      this.cargando = false;
      this.cdr.detectChanges();
    }
  });
}


  cargarProductos(): void {
    this.cargandoProductos = true;
    this.http.get<ProductoCatalogo[]>(this.productosUrl).subscribe({
      next: (data) => {
        this.productos = data
          .map(p => ({
            ...p,
            id_num: Number(p.id_num),
            precio: Number(p.precio)
          }))
          .filter(p =>
            Number.isInteger(p.id_num) &&
            p.id_num > 0 &&
            Number.isFinite(p.precio) &&
            p.precio >= 0 &&
            p.activo !== 0 &&
            p.activo !== false
          );
        this.cargandoProductos = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar productos:', err);
        this.error = 'No se pudo cargar el catálogo de pasteles.';
        this.cargandoProductos = false;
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
  get pedidosFiltrados(): Pedido[] {
    const texto = this.normalizar(this.busqueda);
    return this.pedidos.filter(p => {
      const coincideEstado =
        this.filtroEstado === 'Todos' ||
        this.normalizar(p.estado) === this.normalizar(this.filtroEstado);
      if (!texto) {
        return coincideEstado;
      }
      const coincideBusqueda =
        this.normalizar(p.id).includes(texto) ||
        this.normalizar('#' + p.id).includes(texto) ||
        this.normalizar(p.cliente).includes(texto) ||
        this.normalizar(p.telefono).includes(texto) ||
        this.normalizar(p.pastel).includes(texto) ||
        this.normalizar(p.fechaEntrega).includes(texto) ||
        this.normalizar(p.modalidad).includes(texto) ||
        this.normalizar(p.estado).includes(texto) ||
        this.normalizar(p.estadoPago).includes(texto) ||
        this.normalizar(p.total).includes(texto);
      return coincideEstado && coincideBusqueda;
    });
  }
  get pendientes(): number {
    return this.pedidos.filter(p => p.estado === 'Pendiente').length;
  }
  get enPreparacion(): number {
    return this.pedidos.filter(p => p.estado === 'En preparación').length;
  }
  get entregados(): number {
    return this.pedidos.filter(p => p.estado === 'Entregado').length;
  }
  get productoActual(): ProductoCatalogo | undefined {
    return this.productos.find(p => p.id_num === this.productoSeleccionado);
  }
  get subtotalPedido(): number {
    const subtotal = this.itemsPedido.reduce(
      (total, item) => total + item.precio * item.cantidad,
      0
    );
    return Math.round(subtotal * 100) / 100;
  }
  get costoEnvio(): number {
    return this.formulario.modalidad === 'Domicilio' ? 80 : 0;
  }
  get cantidadTotalPasteles(): number {
    return this.itemsPedido.reduce((total, item) => total + item.cantidad, 0);
  }
  get porcentajeDescuento(): number {
    if (this.cantidadTotalPasteles >= 5) return 10;
    if (this.cantidadTotalPasteles >= 3) return 5;
    return 0;
  }
  get descuentoPedido(): number {
    return Math.round(this.subtotalPedido * this.porcentajeDescuento) / 100;
  }
  get totalPedido(): number {
    return Math.round(
      (this.subtotalPedido - this.descuentoPedido + this.costoEnvio) * 100
    ) / 100;
  }
  get anticipoPedido(): number {
    return Math.round(this.totalPedido * 50) / 100;
  }
  get saldoPendiente(): number {
    return Math.round((this.totalPedido - this.anticipoPedido) * 100) / 100;
  }
  actualizarTotal(): void {
    this.formulario.total = this.totalPedido;
    this.cdr.detectChanges();
  }
  get fechaMinimaEntrega(): string {
    const fecha = new Date(Date.now() + 72 * 60 * 60 * 1000);
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
  }
  nuevoPedido(): void {
    if (this.guardandoPedido) return;
    this.error = '';
    this.mensajeExito = '';
    this.itemsPedido = [];
    this.productoSeleccionado = null;
    this.cantidadSeleccionada = 1;
    this.formulario = {
      cliente: '',
      telefono: '',
      correo: '',
      pastel: '',
      fechaEntrega: '',
      horarioEntrega: '14:00 - 16:00',
      modalidad: 'Recolección',
      direccion: '',
      dedicatoria: '',
      metodoPago: 'Transferencia',
      tipoPago: 'pendiente',
      total: 0,
      estado: 'Pendiente'
    };
    this.mostrarFormulario = true;
    if (this.productos.length === 0 && !this.cargandoProductos) {
      this.cargarProductos();
    }
    this.cdr.detectChanges();
  }
  agregarProducto(): void {
    this.error = '';
    if (this.guardandoPedido) return;
    const producto = this.productoActual;
    const cantidad = Number(this.cantidadSeleccionada);
    if (!producto) {
      this.error = 'Selecciona un pastel.';
      this.cdr.detectChanges();
      return;
    }
    if (!Number.isInteger(cantidad) || cantidad <= 0) {
      this.error = 'Ingresa una cantidad válida.';
      this.cdr.detectChanges();
      return;
    }
    const existente = this.itemsPedido.find(item => item.id_num === producto.id_num);
    if (existente) {
      existente.cantidad += cantidad;
    } else {
      this.itemsPedido.push({
        id_num: producto.id_num,
        nombre: producto.nombre,
        precio: producto.precio,
        cantidad
      });
    }
    this.productoSeleccionado = null;
    this.cantidadSeleccionada = 1;
    this.actualizarTotal();
  }
  aumentarCantidad(item: ItemPedido): void {
    if (this.guardandoPedido) return;
    item.cantidad++;
    this.actualizarTotal();
  }
  disminuirCantidad(item: ItemPedido): void {
    if (this.guardandoPedido) return;
    if (item.cantidad > 1) {
      item.cantidad--;
    } else {
      this.eliminarProducto(item.id_num);
      return;
    }
    this.actualizarTotal();
  }
  eliminarProducto(id: number): void {
    if (this.guardandoPedido) return;
    this.itemsPedido = this.itemsPedido.filter(item => item.id_num !== id);
    this.actualizarTotal();
  }
  cambiarModalidad(): void {
    if (this.formulario.modalidad === 'Recolección') {
      this.formulario.direccion = '';
    }
    this.actualizarTotal();
  }
  cancelarFormulario(): void {
    if (this.guardandoPedido) return;
    this.mostrarFormulario = false;
    this.itemsPedido = [];
    this.productoSeleccionado = null;
    this.cantidadSeleccionada = 1;
    this.error = '';
    this.cdr.detectChanges();
  }
  guardarPedido(): void {
    if (this.guardandoPedido) return;
    this.error = '';
    this.mensajeExito = '';
    if (!this.formulario.cliente.trim()) {
      this.error = 'Ingresa el nombre del cliente.';
      this.cdr.detectChanges();
      return;
    }
    if (!this.formulario.fechaEntrega) {
      this.error = 'Selecciona la fecha de entrega.';
      this.cdr.detectChanges();
      return;
    }
    if (this.formulario.fechaEntrega < this.fechaMinimaEntrega) {
      this.error = 'Los pedidos deben realizarse con 72 horas de anticipación.';
      this.cdr.detectChanges();
      return;
    }
    if (this.itemsPedido.length === 0) {
      this.error = 'Agrega al menos un pastel al pedido.';
      this.cdr.detectChanges();
      return;
    }
    if (this.itemsPedido.some(item => !Number.isInteger(item.cantidad) || item.cantidad <= 0)) {
      this.error = 'Revisa las cantidades de los productos.';
      this.cdr.detectChanges();
      return;
    }
    if (this.formulario.modalidad === 'Domicilio' && !this.formulario.direccion.trim()) {
      this.error = 'Ingresa la dirección de entrega.';
      this.cdr.detectChanges();
      return;
    }
    this.guardandoPedido = true;
    const datosPedido = {
      cliente: this.formulario.cliente.trim(),
      telefono: this.formulario.telefono.trim(),
      correo: this.formulario.correo.trim(),
      fechaEntrega: this.formulario.fechaEntrega,
      horarioEntrega: this.formulario.horarioEntrega,
      modalidad: this.formulario.modalidad,
      direccion: this.formulario.direccion.trim(),
      dedicatoria: this.formulario.dedicatoria.trim(),
      metodoPago: this.formulario.metodoPago,
      items: this.itemsPedido.map(item => ({
        id_num: item.id_num,
        nombre: item.nombre,
        precio: item.precio,
        cantidad: item.cantidad
      })),
      total: this.totalPedido,
      estado: 'Pendiente'
    };
    this.http.post<Pedido>(this.apiUrl, datosPedido).subscribe({
      next: () => {
        this.guardandoPedido = false;
        this.mostrarFormulario = false;
        this.itemsPedido = [];
        this.productoSeleccionado = null;
        this.cantidadSeleccionada = 1;
        this.busqueda = '';
        this.filtroEstado = 'Todos';
        this.mensajeExito = 'Pedido registrado correctamente.';
        this.cargarPedidos();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al guardar pedido:', err);
        this.guardandoPedido = false;
        this.error = err.error?.error || 'No se pudo guardar el pedido.';
        this.cdr.detectChanges();
      }
    });
  }
  // REGISTRAR ANTICIPO DEL 50% O LIQUIDACIÓN
  registrarPago(
  pedido: Pedido,
  tipo: 'anticipo' | 'liquidacion'
): void {
  if (this.registrandoPago || this.cargando) return;
  if (!pedido.puedeRegistrarPago) {
    this.error = 'Este pedido no admite nuevos pagos.';
    return;
  }
  if (tipo === 'anticipo' && pedido.montoPagado !== 0) {
    this.error = 'Este pedido ya tiene un pago registrado.';
    return;
  }
  const monto = tipo === 'anticipo'
    ? pedido.anticipoRequerido
    : pedido.saldoPendiente;
  if (monto == null || !Number.isFinite(monto) || monto <= 0) {
    this.error = 'El importe del pago no es válido.';
    return;
  }
  const confirmado = window.confirm(
    `¿Confirmas haber recibido $${monto.toFixed(2)} MXN?`
  );
  if (!confirmado) return;
  this.error = '';
  this.mensajeExito = '';
  this.registrandoPago = true;
  this.http.post<any>(
    `${this.apiUrl}/${pedido.id}/pagos`,
    {
      tipo,
      metodoPago: pedido.metodoPago
    }
  ).subscribe({
    next: (resp) => {
      pedido.montoPagado = resp.montoPagado;
      pedido.saldoPendiente = resp.saldoPendiente;
      pedido.estadoPago = resp.estadoPago;
      pedido.folioVenta = resp.folioVenta;
      pedido.puedeRegistrarPago = resp.saldoPendiente > 0;
      this.registrandoPago = false;
      this.mensajeExito = resp.ventaRegistrada
        ? 'Pedido liquidado. Venta registrada correctamente.'
        : 'Anticipo registrado correctamente.';
      this.cargarPedidos(false);
      this.cdr.detectChanges();
    },
    error: (err) => {
      console.error('Error al registrar pago:', err);
      this.registrandoPago = false;
      this.error =
        err.error?.detalle ||
        err.error?.error ||
        'No se pudo registrar el pago.';
      this.cdr.detectChanges();
    }
  });
}
  estadosPermitidos(pedido: Pedido): EstadoPedido[] {
    switch (pedido.estado) {
      case 'Pendiente':
        return ['Pendiente', 'En preparación'];
      case 'En preparación':
        return ['En preparación', 'Entregado'];
      case 'Entregado':
        return ['Entregado'];
      default:
        return [pedido.estado];
    }
  }
  cambiarEstado(pedido: Pedido, estado: EstadoPedido): void {
  if (this.actualizandoEstado || this.cargando) return;
  if (pedido.estado === estado) return;

  this.error = '';
  this.mensajeExito = '';
  this.faltantes = [];
  this.mostrarAlertaStock = false;
  this.pedidoConFaltantes = null;

  this.actualizandoEstado = true;

  this.http.patch<{
    mensaje: string;
    estado: EstadoPedido;
  }>(
    `${this.apiUrl}/${pedido.id}/estado`,
    { estado }
  ).subscribe({

    next: (respuesta) => {
      pedido.estado = respuesta.estado;

      this.actualizandoEstado = false;
      this.mensajeExito =
        respuesta.mensaje || 'Estado actualizado correctamente.';

      this.cargarPedidos(false);
      this.cdr.detectChanges();
    },

    error: (err) => {
      console.error('Error al cambiar estado:', err);
      console.log('Respuesta del backend:', err.error);

      this.actualizandoEstado = false;

      const respuesta = err.error;

      if (
        Array.isArray(respuesta?.faltantes) &&
        respuesta.faltantes.length > 0
      ) {
        this.faltantes = respuesta.faltantes;
        this.pedidoConFaltantes = pedido.id;
        this.mostrarAlertaStock = true;

      } else {
        this.error =
          respuesta?.error ||
          respuesta?.mensaje ||
          respuesta?.detalle ||
          'No se pudo cambiar el estado del pedido.';
      }

      this.cargarPedidos(false);
      this.cdr.detectChanges();
    }
  });
}
  cerrarAlertaStock(): void {
    this.mostrarAlertaStock = false;
    this.faltantes = [];
    this.pedidoConFaltantes = null;
    this.cdr.detectChanges();
  }
  verDetalle(pedido: Pedido): void {
    this.detalle = pedido;
    this.cdr.detectChanges();
  }
  cerrarDetalle(): void {
    this.detalle = null;
    this.cdr.detectChanges();
  }
}
