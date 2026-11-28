import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DetallePastel } from './detalle-pastel';

describe('DetallePastel', () => {
  let component: DetallePastel;
  let fixture: ComponentFixture<DetallePastel>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DetallePastel],
    }).compileComponents();

    fixture = TestBed.createComponent(DetallePastel);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
