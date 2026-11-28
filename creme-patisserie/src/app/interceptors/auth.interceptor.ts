import {
  HttpInterceptorFn,
  HttpErrorResponse
} from '@angular/common/http';

import { inject, Injector } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { TiendaService } from '../services/tienda';

export const authInterceptor: HttpInterceptorFn = (req, next) => {

  const injector = inject(Injector);
  const apiUrl = 'http://127.0.0.1:5000/api';

  // INTERCEPTAR ÚNICAMENTE PETICIONES DE NUESTRA API

  if (
    req.url !== apiUrl &&
    !req.url.startsWith(`${apiUrl}/`)
  ) {
    return next(req);
  }

  // OBTENER TOKEN SIN INICIALIZAR TIENDASERVICE

  let token: string | null = null;

  if (typeof window !== 'undefined') {

    try {

      const usuarioGuardado =
        localStorage.getItem('creme_usuario');

      if (usuarioGuardado) {

        const usuario = JSON.parse(usuarioGuardado);

        token = usuario?.token || null;

      }

    } catch {

      token = null;

    }

  }

  // AGREGAR TOKEN A LA PETICIÓN

  const authReq = token

    ? req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`
        }
      })

    : req;

  // CONTROLAR ERRORES DE AUTENTICACIÓN

  return next(authReq).pipe(

    catchError((error: HttpErrorResponse) => {

      if (
        error.status === 401 &&
        token &&
        !req.url.includes('/auth/login') &&
        !req.url.includes('/auth/registro')
      ) {

        queueMicrotask(() => {

          const tienda = injector.get(TiendaService);

          if (tienda.usuarioActual()?.token === token) {
            tienda.cerrarSesion();
          }

        });

      }

      return throwError(() => error);

    })

  );

};
