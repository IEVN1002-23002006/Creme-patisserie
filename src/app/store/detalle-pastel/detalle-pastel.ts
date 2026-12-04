import { Component, inject, signal, computed } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TiendaService } from '../../services/tienda';

@Component({
  selector: 'app-detalle-pastel',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './detalle-pastel.html'
})
export class DetallePastel {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  tienda = inject(TiendaService);

  cantidad = signal(1);
  pastel = computed(() => {
    const id = this.route.snapshot.paramMap.get('id');
    return this.tienda.pasteles.find(p => p.id === id) ?? this.tienda.pasteles[0];
  });

  cambiarCantidad(delta: number) {
    this.cantidad.update(c => Math.max(1, c + delta));
  }

  agregarYContinuar() {
    const ok = this.tienda.agregarAlCarrito(this.pastel(), this.cantidad());
    if (ok) {
      this.router.navigate(['/carrito']);
    }
  }
}