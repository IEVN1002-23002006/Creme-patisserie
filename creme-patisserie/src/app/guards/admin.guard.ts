import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { TiendaService } from '../services/tienda';

export const adminGuard: CanActivateFn = () => {
  const tienda = inject(TiendaService);
  const router = inject(Router);
  const usuario = tienda.usuarioActual();

  if (!usuario) {
    return router.createUrlTree(['/login'], {
      queryParams: {
        returnUrl: '/admin',
        mensaje: 'Inicia sesión como administrador para acceder al panel.'
      }
    });
  }

  if (String(usuario.rol).trim().toLowerCase() !== 'admin') {
    return router.createUrlTree(['/']);
  }

  return true;
};