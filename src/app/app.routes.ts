import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { adminGuard } from './guards/admin.guard';

import { ClienteLayout } from './layout/cliente-layout/cliente-layout';
import { AdminLayout } from './layout/admin-layout/admin-layout';

import { Inicio } from './store/inicio/inicio';
import { Catalogo } from './store/catalogo/catalogo';
import { DetallePastel } from './store/detalle-pastel/detalle-pastel';
import { Carrito } from './store/carrito/carrito';
import { Checkout } from './store/checkout/checkout';
import { MiCuenta } from './store/mi-cuenta/mi-cuenta';
import { Login } from './store/login/login';

import { Dashboard } from './pages/dashboard/dashboard';
import { Productos } from './pages/productos/productos';
import { Pedidos } from './pages/pedidos/pedidos';
import { Ventas } from './pages/ventas/ventas';
import { Tickets } from './pages/tickets/tickets';
import { Ingredientes } from './pages/ingredientes/ingredientes';
import { Stock } from './pages/stock/stock';
import { Proveedores } from './pages/proveedores/proveedores';
import { Clientes } from './pages/clientes/clientes';
import { Entregas } from './pages/entregas/entregas';
import { Vendedores } from './pages/vendedores/vendedores';
import { Mayoreo } from './pages/mayoreo/mayoreo';
import { Usuarios } from './pages/usuarios/usuarios';
import { Recetas } from './pages/recetas/recetas';

export const routes: Routes = [
  // 1. RUTAS PÚBLICAS DE TU TIENDA
  {
    path: '',
    component: ClienteLayout,
    children: [
      { path: '', component: Inicio },
      { path: 'catalogo', component: Catalogo },
      { path: 'pastel/:id', component: DetallePastel },
      { path: 'carrito', component: Carrito, canActivate: [authGuard] },
      { path: 'checkout', component: Checkout, canActivate: [authGuard] },
      { path: 'mi-cuenta', component: MiCuenta, canActivate: [authGuard] },
    ]
  },

  // 2. LOGIN UNIFICADO
  { path: 'login', component: Login },

  // 3. PANEL ADMINISTRATIVO
  {
    path: 'admin',
    component: AdminLayout,
    canActivate: [adminGuard],
    children: [
      { path: '', component: Dashboard },
      { path: 'productos', component: Productos },
      { path: 'pedidos', component: Pedidos },
      { path: 'ventas', component: Ventas },
      { path: 'tickets', component: Tickets },
      { path: 'ingredientes', component: Ingredientes },
      { path: 'stock', component: Stock },
      { path: 'proveedores', component: Proveedores },
      { path: 'clientes', component: Clientes },
      { path: 'entregas', component: Entregas },
      { path: 'vendedores', component: Vendedores },
      { path: 'mayoreo', component: Mayoreo },
      { path: 'usuarios', component: Usuarios },
      { path: 'recetas', component: Recetas },
    ]
  },

  // 4. PUENTES AUTOMÁTICOS PARA LOS ENLACES DEL SIDEBAR
  { path: 'productos', redirectTo: 'admin/productos', pathMatch: 'full' },
  { path: 'pedidos', redirectTo: 'admin/pedidos', pathMatch: 'full' },
  { path: 'ventas', redirectTo: 'admin/ventas', pathMatch: 'full' },
  { path: 'tickets', redirectTo: 'admin/tickets', pathMatch: 'full' },
  { path: 'ingredientes', redirectTo: 'admin/ingredientes', pathMatch: 'full' },
  { path: 'stock', redirectTo: 'admin/stock', pathMatch: 'full' },
  { path: 'proveedores', redirectTo: 'admin/proveedores', pathMatch: 'full' },
  { path: 'clientes', redirectTo: 'admin/clientes', pathMatch: 'full' },
  { path: 'entregas', redirectTo: 'admin/entregas', pathMatch: 'full' },
  { path: 'vendedores', redirectTo: 'admin/vendedores', pathMatch: 'full' },
  { path: 'mayoreo', redirectTo: 'admin/mayoreo', pathMatch: 'full' },
  { path: 'usuarios', redirectTo: 'admin/usuarios', pathMatch: 'full' },

  { path: '**', redirectTo: '' }
];
