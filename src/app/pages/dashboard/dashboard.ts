import { API_URL } from '../../config/api.config';
import {
  Component,
  OnInit,
  inject,
  ChangeDetectorRef
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { BaseChartDirective } from 'ng2-charts';
import { Chart, registerables, ChartConfiguration } from 'chart.js';
import { forkJoin, finalize, catchError, of } from 'rxjs';
import { TiendaService, AlertaStock } from '../../services/tienda';

Chart.register(...registerables);

interface Venta {
  id: number;
  producto: string;
  fecha: string;
  total: number | string;
}

interface Pedido {
  id: number;
  estado: string;
}

interface Producto {
  id: number | string;
  nombre: string;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, BaseChartDirective],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css'
})
export class Dashboard implements OnInit {

  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private tienda = inject(TiendaService);

   alertasStock: AlertaStock[] = [];
   errorAlertas = '';

  private api = API_URL;

  ventasMes = 0;
  pedidosTotales = 0;
  pedidosPendientes = 0;
  pastelesRegistrados = 0;

  cargando = false;
  error = '';

  // GRÁFICA DE VENTAS

  ventasData: ChartConfiguration<'line'>['data'] = {
    labels: [],
    datasets: [{
      label: 'Ventas ($)',
      data: [],
      borderColor: '#C57671',
      backgroundColor: 'rgba(227, 189, 180, 0.20)',
      fill: true,
      tension: 0.4,
      pointBackgroundColor: '#C57671',
      pointRadius: 4
    }]
  };

  ventasOptions: ChartConfiguration<'line'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false }
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: '#F7E6D6' }
      },
      x: {
        grid: { display: false }
      }
    }
  };

  // GRÁFICA DE PRODUCTOS

  pastelesData: ChartConfiguration<'bar'>['data'] = {
    labels: [],
    datasets: [{
      label: 'Unidades vendidas',
      data: [],
      backgroundColor: '#E3BDB4',
      borderRadius: 8
    }]
  };

  pastelesOptions: ChartConfiguration<'bar'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false }
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: { precision: 0 },
        grid: { color: '#F7E6D6' }
      },
      x: {
        grid: { display: false }
      }
    }
  };

  // GRÁFICA DE PEDIDOS

  pedidosData: ChartConfiguration<'doughnut'>['data'] = {
    labels: [
      'Entregados',
      'En preparación',
      'Pendientes',
      'Listos',
      'Cancelados'
    ],
    datasets: [{
      data: [0, 0, 0, 0, 0],
      backgroundColor: [
        '#E3BDB4',
        '#F7E6D6',
        '#C57671',
        '#B8C9AD',
        '#B5A6A0'
      ],
      borderWidth: 0,
      hoverOffset: 6
    }]
  };

  pedidosOptions: ChartConfiguration<'doughnut'>['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '70%',
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          color: '#765951',
          padding: 18,
          usePointStyle: true
        }
      }
    }
  };

  ngOnInit(): void {
    this.cargarDashboard();
  }

  private convertirFecha(valor: string): Date {

    if (!valor) {
      return new Date(NaN);
    }

    return new Date(valor.replace(' ', 'T'));

  }

  cargarDashboard(): void {

    if (this.cargando) return;

    this.cargando = true;
    this.error = '';
    this.errorAlertas = '';
    this.alertasStock = [];

    forkJoin({

      ventas: this.http.get<Venta[]>(
        `${this.api}/ventas`
      ),

      pedidos: this.http.get<Pedido[]>(
        `${this.api}/pedidos`
      ),

      productos: this.http.get<Producto[]>(
        `${this.api}/productos`
      ),

      alertas: this.tienda.listarAlertasStock().pipe(
        catchError(() => {
          this.errorAlertas =
            'No se pudieron consultar las alertas de inventario.';

          return of([] as AlertaStock[]);
        })
      )

    }).pipe(

      finalize(() => {
        this.cargando = false;
        this.cdr.detectChanges();
      })

    ).subscribe({

      next: ({ ventas, pedidos, productos, alertas }) => {

      this.alertasStock = alertas;

        console.log('Ventas cargadas:', ventas.length);
        console.log('Pedidos cargados:', pedidos.length);
        console.log('Productos cargados:', productos.length);

        const ahora = new Date();
        const mes = ahora.getMonth();
        const anio = ahora.getFullYear();

        // INDICADORES PRINCIPALES

        this.ventasMes = ventas
          .filter(v => {

            const fecha = this.convertirFecha(v.fecha);

            return fecha.getMonth() === mes &&
                   fecha.getFullYear() === anio;

          })
          .reduce(
            (total, v) => total + Number(v.total || 0),
            0
          );

        this.pedidosTotales = pedidos.length;

        this.pastelesRegistrados = productos.length;

        this.pedidosPendientes = pedidos.filter(
          p => p.estado?.trim().toLowerCase() === 'pendiente'
        ).length;

        // VENTAS DE LOS ÚLTIMOS SIETE DÍAS

        const dias: Date[] = [];

        for (let i = 6; i >= 0; i--) {

          const dia = new Date(ahora);

          dia.setHours(0, 0, 0, 0);
          dia.setDate(dia.getDate() - i);

          dias.push(dia);

        }

        this.ventasData = {

          ...this.ventasData,

          labels: dias.map(d =>
            d.toLocaleDateString('es-MX', {
              weekday: 'short',
              day: 'numeric'
            })
          ),

          datasets: [{

            ...this.ventasData.datasets[0],

            data: dias.map(dia =>
              ventas
                .filter(v => {

                  const fecha = this.convertirFecha(v.fecha);

                  return fecha.toDateString() ===
                         dia.toDateString();

                })
                .reduce(
                  (suma, v) => suma + Number(v.total || 0),
                  0
                )
            )

          }]

        };

        // PRODUCTOS MÁS VENDIDOS

        const conteo = new Map<string, number>();

        ventas.forEach(v => {

          if (!v.producto) return;

          const nombre = v.producto
            .replace(/\s*\(x\d+\)\s*$/, '')
            .trim();

          const cantidad = Number(
            v.producto.match(/\(x(\d+)\)/)?.[1] || 1
          );

          conteo.set(
            nombre,
            (conteo.get(nombre) || 0) + cantidad
          );

        });

        const ranking = [...conteo.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5);

        this.pastelesData = {

          ...this.pastelesData,

          labels: ranking.map(([nombre]) => nombre),

          datasets: [{

            ...this.pastelesData.datasets[0],

            data: ranking.map(([, cantidad]) => cantidad)

          }]

        };

        // ESTADO DE PEDIDOS

        const contarEstado = (estado: string) =>
          pedidos.filter(p =>
            p.estado?.trim().toLowerCase() === estado
          ).length;

        this.pedidosData = {

          ...this.pedidosData,

          datasets: [{

            ...this.pedidosData.datasets[0],

            data: [
              contarEstado('entregado'),
              contarEstado('en preparación'),
              contarEstado('pendiente'),
              contarEstado('listo'),
              contarEstado('cancelado')
            ]

          }]

        };

      },

      error: err => {

        console.error('Error cargando dashboard:', err);

        this.error =
          'No se pudieron cargar los datos. Verifica la conexión con el servidor.';

      }

    });

  }

}
