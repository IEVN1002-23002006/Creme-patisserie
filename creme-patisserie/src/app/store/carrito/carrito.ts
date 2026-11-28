import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { TiendaService } from '../../services/tienda';

@Component({
  selector: 'app-carrito',
  standalone: true,
  imports: [RouterLink, DecimalPipe],
  templateUrl: './carrito.html'
})
export class Carrito {
  tienda = inject(TiendaService);
}
