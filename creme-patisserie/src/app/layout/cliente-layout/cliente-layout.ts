import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TiendaService } from '../../services/tienda';

@Component({
  selector: 'app-cliente-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './cliente-layout.html'
})
export class ClienteLayout {
  tienda = inject(TiendaService);
  private router = inject(Router);
  enNosotros = signal(false);

  esInicioActivo(): boolean {
    return this.router.url === '/' && !this.enNosotros();
  }

  irAInicio() {
    this.enNosotros.set(false);
    if (this.router.url === '/') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      this.router.navigate(['/']).then(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  }

  irANosotros() {
    this.enNosotros.set(true);

    const bajarASeccion = () => {
      const seccion = document.getElementById('nosotros');
      if (seccion) {
        seccion.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };

    if (this.router.url !== '/') {
      this.router.navigate(['/']).then(() => {
        setTimeout(bajarASeccion, 120);
      });
    } else {
      bajarASeccion();
    }
  }
}