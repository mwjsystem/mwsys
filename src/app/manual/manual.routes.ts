import { Routes } from '@angular/router';
import { ManualComponent } from './manual.component';

/** 業務マニュアルの目次（/manual） */
export const MANUAL_ROUTES: Routes = [
  { path: '', component: ManualComponent },
];
