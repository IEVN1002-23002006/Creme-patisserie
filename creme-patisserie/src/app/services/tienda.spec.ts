import { TestBed } from '@angular/core/testing';
import { TiendaService } from './tienda';
import { HttpClientTestingModule } from '@angular/common/http/testing';

describe('TiendaService', () => {
  let service: TiendaService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule]
    });

    service = TestBed.inject(TiendaService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});