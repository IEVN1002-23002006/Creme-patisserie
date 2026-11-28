import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TiendaService } from '../../services/tienda';

@Component({
  selector: 'app-inicio',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './inicio.html'
})
export class Inicio {
  tienda = inject(TiendaService);
}