import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Sidebar } from '../sidebar/sidebar';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [RouterOutlet, Sidebar],
  template: `
    <div class="min-h-screen bg-[#FBF4EC] lg:flex">
      <app-sidebar></app-sidebar>
      <main class="min-w-0 flex-1 px-5 py-8 md:px-10 lg:px-12 lg:py-10">
        <router-outlet></router-outlet>
      </main>
    </div>
  `
})
export class AdminLayout {}