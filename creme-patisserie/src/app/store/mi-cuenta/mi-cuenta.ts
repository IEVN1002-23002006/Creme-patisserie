import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TiendaService } from '../../services/tienda';

@Component({
  selector: 'app-mi-cuenta',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './mi-cuenta.html'
})
export class MiCuenta implements OnInit {
  tienda = inject(TiendaService);

  pestana = signal<'activos' | 'historial' | 'perfil'>('activos');
  pedidosUsuario = signal<any[]>([]);
  cargandoPedidos = signal(false);

  pedidosActivos = computed(() =>
    this.pedidosUsuario().filter(p => p.estado !== 'Entregado')
  );

  pedidosHistorial = computed(() =>
    this.pedidosUsuario().filter(p => p.estado === 'Entregado')
  );

  ngOnInit(): void {
    this.cargarMisPedidos();
  }

  cargarMisPedidos(): void {
    const user = this.tienda.usuarioActual();
    if (!user) return;

    this.cargandoPedidos.set(true);
    this.tienda.listarPedidos(user.nombre, user.telefono).subscribe({
      next: (datos) => {
        this.pedidosUsuario.set(datos);
        this.cargandoPedidos.set(false);
      },
      error: (err) => {
        console.error('Error al cargar pedidos del usuario:', err);
        this.cargandoPedidos.set(false);
      }
    });
  }

  cerrarSesion(): void {
    this.tienda.cerrarSesion();
  }
}
