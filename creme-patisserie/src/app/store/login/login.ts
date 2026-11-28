
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TiendaService, Usuario } from '../../services/tienda';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './login.html'
})
export class Login implements OnInit {

  private router = inject(Router);
  private route = inject(ActivatedRoute);
  tienda = inject(TiendaService);

  nombre = '';
  correo = '';
  password = '';
  telefono = '';

  modoRegistro = signal(false);
  cargando = signal(false);
  errorMensaje = signal<string | null>(null);
  exitoMensaje = signal<string | null>(null);
  infoMensaje = signal<string | null>(null);

  private returnUrl = '/carrito';

  ngOnInit(): void {

    const msg = this.route.snapshot.queryParamMap.get('mensaje');

    if (msg) {
      this.infoMensaje.set(msg);
    }

    const ret = this.route.snapshot.queryParamMap.get('returnUrl');

    if (ret && ret.startsWith('/') && !ret.startsWith('//')) {
      this.returnUrl = ret;
    }

    // Permitir iniciar sesión con otra cuenta.
    // No redirigir automáticamente al carrito.

  }

  cambiarModo(registro: boolean): void {

    this.modoRegistro.set(registro);
    this.errorMensaje.set(null);
    this.exitoMensaje.set(null);

  }

  // REDIRECCIÓN SEGÚN EL ROL
  private redirigirUsuario(usuario: Usuario): void {

    const rol = String(usuario.rol).trim().toLowerCase();

    console.log('Rol recibido:', rol);

    if (rol === 'admin') {

      this.router.navigate(['/admin']);

    } else if (rol === 'cliente') {

      const destino = this.returnUrl.startsWith('/admin')
        ? '/carrito'
        : this.returnUrl;

      this.router.navigateByUrl(destino);

    } else {

      this.errorMensaje.set('El usuario tiene un rol no reconocido.');

    }

  }

  onSubmit(): void {

    if (this.cargando()) return;

    this.errorMensaje.set(null);
    this.exitoMensaje.set(null);

    // REGISTRO DE CLIENTES
    if (this.modoRegistro()) {

      if (
        !this.nombre.trim() ||
        !this.correo.trim() ||
        !this.password.trim()
      ) {
        this.errorMensaje.set(
          'Por favor completa todos los campos requeridos.'
        );
        return;
      }

      this.cargando.set(true);

      this.tienda.registro({
        nombre: this.nombre.trim(),
        correo: this.correo.trim(),
        password: this.password,
        telefono: this.telefono.trim()
      }).subscribe({

        next: (usuario: Usuario) => {

          this.cargando.set(false);

          this.exitoMensaje.set(
            '¡Registro exitoso! Iniciando sesión...'
          );

          setTimeout(() => {
            this.redirigirUsuario(usuario);
          }, 600);

        },

        error: (err) => {

          this.cargando.set(false);

          this.errorMensaje.set(
            err.error?.error ||
            'No se pudo registrar la cuenta.'
          );

        }

      });

    } else {

      // INICIO DE SESIÓN
      if (!this.correo.trim() || !this.password.trim()) {

        this.errorMensaje.set(
          'Por favor ingresa tu correo y contraseña.'
        );

        return;

      }

      this.cargando.set(true);

      this.tienda.login(
        this.correo.trim(),
        this.password
      ).subscribe({

        next: (usuario: Usuario) => {

          this.cargando.set(false);

          this.tienda.establecerUsuario(usuario);

          this.redirigirUsuario(usuario);

        },

        error: (err) => {

          this.cargando.set(false);

          this.errorMensaje.set(
            err.error?.error ||
            'Correo o contraseña incorrectos.'
          );

        }

      });

    }

  }

}
