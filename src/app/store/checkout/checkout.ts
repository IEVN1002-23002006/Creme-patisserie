import { Component, signal, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TiendaService } from '../../services/tienda';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [FormsModule, RouterLink, DecimalPipe],
  templateUrl: './checkout.html',
  styleUrl: './checkout.css'
})
export class Checkout implements OnInit {
  tienda = inject(TiendaService);

  paso = signal(1);
  pedidoConfirmado = signal(false);
  cargando = signal(false);
  pedidoGuardado = signal<any>(null);

  nombreCliente = '';
  telefonoCliente = '';
  correoCliente = '';

  fechaEntrega = '';
  horarioEntrega = '11:00 - 13:00';

  direccion = '';
  dedicatoria = '';

  tipoEntrega = signal<'tienda' | 'domicilio'>('tienda');
  metodoPago = signal<'transferencia' | 'tarjeta'>('transferencia');

  fechaMinima = (() => {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() + 3);

    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');

    return `${anio}-${mes}-${dia}`;
  })();

  ngOnInit(): void {
    const user = this.tienda.usuarioActual();
    if (user) {
      if (user.nombre) this.nombreCliente = user.nombre;
      if (user.telefono) this.telefonoCliente = user.telefono;
      if (user.correo) this.correoCliente = user.correo;
    }
  }

  // COSTO DE ENVÍO

   get costoEnvio(): number {
     return this.tipoEntrega() === 'domicilio' ? 80 : 0;
   }

   // TOTAL CON DESCUENTO

   get totalPedido(): number {
     return Math.round(
       (this.tienda.subtotalConDescuento() + this.costoEnvio) * 100
     ) / 100;
   }

   // ANTICIPO DEL 50%

   get anticipo(): number {
     return Math.round(this.totalPedido * 50) / 100;
   }

   // SALDO PENDIENTE

   get saldoPendiente(): number {
     return Math.round(
       (this.totalPedido - this.anticipo) * 100
     ) / 100;
   }

  confirmarPedido(): void {
    if (!this.nombreCliente.trim()) {
      alert('Por favor indica tu nombre completo para registrar el pedido.');
      this.paso.set(5);
      return;
    }

    if (!this.fechaEntrega) {
      alert('Por favor selecciona la fecha de entrega deseada.');
      this.paso.set(2);
      return;
    }

    const items = this.tienda.carrito().map(i => ({
      id_num: i.pastel.id_num,
      nombre: i.pastel.nombre,
      precio: i.pastel.precio,
      cantidad: i.cantidad
    }));

    if (items.length === 0) {
      alert('Tu carrito está vacío. Agrega pasteles antes de confirmar.');
      return;
    }

    const total = this.totalPedido;

    const payload = {
      cliente: this.nombreCliente.trim(),
      telefono: this.telefonoCliente.trim(),
      correo: this.correoCliente.trim() || this.tienda.usuarioActual()?.correo || '',
      fechaEntrega: this.fechaEntrega,
      horarioEntrega: this.horarioEntrega,
      modalidad: this.tipoEntrega(),
      direccion: this.direccion.trim(),
      dedicatoria: this.dedicatoria.trim(),
      metodoPago: this.metodoPago(),
      total,
      items
    };

    this.cargando.set(true);

    this.tienda.crearPedidoDesdeCheckout(payload).subscribe({
      next: (res) => {
        this.cargando.set(false);
        this.pedidoGuardado.set(res);
        this.pedidoConfirmado.set(true);
        this.tienda.limpiarCarrito();
      },
      error: (err) => {
        this.cargando.set(false);
        alert('No se pudo guardar el pedido: ' + (err.error?.detalle || err.error?.error || err.message));
      }
    });
  }
}
