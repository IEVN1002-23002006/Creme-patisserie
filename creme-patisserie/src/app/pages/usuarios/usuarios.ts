import {
  Component,
  OnInit,
  ChangeDetectorRef
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { TiendaService } from '../../services/tienda';

interface Registro {
  id: number;
  valores: string[];
}

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './usuarios.html',
  styleUrl: './usuarios.css'
})
export class Usuarios implements OnInit {

  busqueda = '';
  mostrarFormulario = false;
  editandoId: number | null = null;

  cargando = false;
  guardando = false;
  error = '';

  columnas = [
    'Código',
    'Nombre',
    'Correo',
    'Rol',
    'Teléfono'
  ];

  camposFormulario = [
    'Nombre',
    'Correo',
    'Contraseña',
    'Teléfono',
    'Rol'
  ];

  registros: Registro[] = [];

  formulario: string[] = [
    '',
    '',
    '',
    '',
    'cliente'
  ];

  constructor(
    private tiendaService: TiendaService,
    private cdr: ChangeDetectorRef
  ) {}

  // CARGA INICIAL

  ngOnInit(): void {
    this.cargarUsuarios();
  }

  // CONSULTAR USUARIOS

  cargarUsuarios(): void {

    this.cargando = true;
    this.error = '';

    this.tiendaService.listarUsuarios().subscribe({

      next: (datos) => {

        this.registros = datos.map(usuario => ({

          id: usuario.id,

          valores: [
            `US-${String(usuario.id).padStart(2, '0')}`,
            String(usuario.nombre ?? ''),
            String(usuario.correo ?? ''),
            usuario.rol === 'admin'
              ? 'Administrador'
              : 'Cliente',
            String(usuario.telefono ?? '')
          ]

        }));

        this.cargando = false;

        this.cdr.detectChanges();

      },

      error: (err) => {

        console.error('Error al cargar usuarios:', err);

        this.error = 'No se pudieron cargar los usuarios.';
        this.cargando = false;

        this.cdr.detectChanges();

      }

    });

  }

  // NORMALIZAR TEXTO

  private normalizar(valor: unknown): string {

    return String(valor ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

  }

  // FILTRAR USUARIOS

  get filtrados(): Registro[] {

    const termino = this.normalizar(this.busqueda);

    if (!termino) {
      return this.registros;
    }

    return this.registros.filter(r =>

      this.normalizar(r.id).includes(termino) ||

      r.valores.some(v =>
        this.normalizar(v).includes(termino)
      )

    );

  }

  // NUEVO USUARIO

  nuevo(): void {

    if (this.guardando) return;

    this.error = '';
    this.editandoId = null;

    this.formulario = [
      '',
      '',
      '',
      '',
      'cliente'
    ];

    this.mostrarFormulario = true;

    this.cdr.detectChanges();

    document.getElementById('formulario-usuario')
      ?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });

  }

  // EDITAR USUARIO

  editar(registro: Registro): void {

    if (this.guardando) return;

    this.error = '';
    this.editandoId = registro.id;

    this.formulario = [
      registro.valores[1],
      registro.valores[2],
      '',
      registro.valores[4],
      registro.valores[3] === 'Administrador'
        ? 'admin'
        : 'cliente'
    ];

    this.mostrarFormulario = true;

    this.cdr.detectChanges();

    document.getElementById('formulario-usuario')
      ?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });

  }

  // CANCELAR FORMULARIO

  cancelar(): void {

    if (this.guardando) return;

    this.mostrarFormulario = false;
    this.editandoId = null;
    this.error = '';

    this.formulario = [
      '',
      '',
      '',
      '',
      'cliente'
    ];

    this.cdr.detectChanges();

  }

  // GUARDAR USUARIO

  guardar(): void {

    if (this.guardando) return;

    this.error = '';

    const nombre = String(
      this.formulario[0] ?? ''
    ).trim();

    const correo = String(
      this.formulario[1] ?? ''
    ).trim();

    const password = String(
      this.formulario[2] ?? ''
    );

    const telefono = String(
      this.formulario[3] ?? ''
    ).trim();

    const rol = this.formulario[4];

    // VALIDAR CAMPOS OBLIGATORIOS

    if (!nombre || !correo) {

      alert('Completa el nombre y correo del usuario.');
      return;

    }

    // VALIDAR CORREO

    const correoValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!correoValido.test(correo)) {

      alert('Ingresa un correo electrónico válido.');
      return;

    }

    // VALIDAR CONTRASEÑA

    if (this.editandoId === null && !password.trim()) {

      alert('Ingresa una contraseña para el nuevo usuario.');
      return;

    }

    // VALIDAR ROL

    if (rol !== 'admin' && rol !== 'cliente') {

      alert('Selecciona un rol válido.');
      return;

    }

    const usuario = {
      nombre,
      correo,
      password,
      telefono,
      rol
    };

    this.guardando = true;
    this.cdr.detectChanges();

    const peticion = this.editandoId !== null

      ? this.tiendaService.actualizarUsuario(
          this.editandoId,
          usuario
        )

      : this.tiendaService.crearUsuario(
          usuario
        );

    peticion.subscribe({

      next: () => {

        this.guardando = false;

        this.cancelar();

        this.busqueda = '';

        this.cargarUsuarios();

        this.cdr.detectChanges();

      },

      error: (err) => {

        this.guardando = false;

        console.error('Error al guardar usuario:', err);

        this.error =
          err.error?.error ||
          'No se pudo guardar el usuario.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

  // ELIMINAR USUARIO

  eliminar(id: number): void {

    if (this.guardando) return;

    const registro = this.registros.find(
      r => r.id === id
    );

    // PROTEGER AL ÚLTIMO ADMINISTRADOR

    const administradores = this.registros.filter(
      r => r.valores[3] === 'Administrador'
    );

    if (
      registro?.valores[3] === 'Administrador' &&
      administradores.length <= 1
    ) {

      alert('No puedes eliminar al último administrador.');
      return;

    }

    if (!confirm('¿Eliminar este usuario?')) {
      return;
    }

    this.error = '';

    this.tiendaService.eliminarUsuario(id).subscribe({

      next: () => {

        this.cargarUsuarios();

        this.cdr.detectChanges();

      },

      error: (err) => {

        console.error('Error al eliminar usuario:', err);

        this.error =
          err.error?.error ||
          'No se pudo eliminar el usuario.';

        alert(this.error);

        this.cdr.detectChanges();

      }

    });

  }

}
