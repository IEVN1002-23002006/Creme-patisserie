import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Pastel, TiendaService } from '../../services/tienda';

@Component({
  selector: 'app-catalogo',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './catalogo.html'
})
export class Catalogo {
  tienda = inject(TiendaService);
  agregadoReciente = signal<string | null>(null);

  agregar(pastel: Pastel) {
    const ok = this.tienda.agregarAlCarrito(pastel);
    if (ok) {
      this.agregadoReciente.set(pastel.id);
      setTimeout(() => this.agregadoReciente.set(null), 1500);
    }
  }
}