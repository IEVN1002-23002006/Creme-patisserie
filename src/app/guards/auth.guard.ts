import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { TiendaService } from '../services/tienda';

export const authGuard: CanActivateFn = (route, state) => {
  const tienda = inject(TiendaService);
  const router = inject(Router);

  if (tienda.usuarioLogueado()) {
    return true;
  }

  return router.createUrlTree(['/login'], {
    queryParams: {
      returnUrl: state.url,
      mensaje: 'Debes iniciar sesión para continuar.'
    }
  });
};  