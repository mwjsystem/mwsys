import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthGuard } from '@auth0/auth0-angular';
import { LoginComponent } from './login/login.component';

const routes: Routes = [
  { path: '', loadChildren: () => import('./home/home.module').then(m => m.HomeModule), canActivate: [AuthGuard] },
  { path: 'login', component: LoginComponent },
  { path: 'frmsales', loadChildren: () => import('./frmsales/frmsales.module').then(m => m.FrmsalesModule), canActivate: [AuthGuard] },
  { path: 'frmmove', loadChildren: () => import('./frmmove/frmmove.module').then(m => m.FrmmoveModule), canActivate: [AuthGuard] },
  { path: 'frmnyukin', loadChildren: () => import('./frmnyukin/frmnyukin.routes').then(m => m.FRMNYUKIN_ROUTES), canActivate: [AuthGuard] },
  { path: 'frmtana',loadChildren: () => import('./frmtana/frmtana.routes').then(m => m.FRMTANA_ROUTES), canActivate: [AuthGuard] },
  { path: 'repwait', loadChildren: () => import('./repwait/repwait.routes').then(m => m.REPWAIT_ROUTES), canActivate: [AuthGuard] },
  { path: 'frmkako', loadChildren: () => import('./frmkako/frmkako.routes').then(m => m.FRMKAKO_ROUTES), canActivate: [AuthGuard] },
  { path: 'manual', loadChildren: () => import('./manual/manual.routes').then(m => m.MANUAL_ROUTES), canActivate: [AuthGuard] },
  { path: 'mstetc', loadChildren: () => import('./mstetc/mstetc.routes').then(m => m.MSTETC_ROUTES), canActivate: [AuthGuard] },
  { path: 'mstprice', loadChildren: () => import('./mstprice/mstprice.routes').then(m => m.MSTPRICE_ROUTES), canActivate: [AuthGuard] },
  { path: 'frmhgnden', loadChildren: () => import('./frmhgnden/frmhgnden.routes').then(m => m.FRMHGNDEN_ROUTES), canActivate: [AuthGuard] },
  { path: 'frmchosei',loadChildren: () => import('./frmchosei/frmchosei.routes').then(m => m.FRMCHOSEI_ROUTES), canActivate: [AuthGuard] },
  { path: 'frmtenkai',loadChildren: () => import('./frmtenkai/frmtenkai.routes').then(m => m.FRMTENKAI_ROUTES), canActivate: [AuthGuard] },
  { path: 'reproyal', loadChildren: () => import('./reproyal/reproyal.module').then(m => m.ReproyalModule), canActivate: [AuthGuard] },
  { path: 'repfile', loadChildren: () => import('./repfile/repfile.routes').then(m => m.REPFILE_ROUTES), canActivate: [AuthGuard] },
  { path: 'repgrank', loadChildren: () => import('./repgrank/repgrank.routes').then(m => m.REPGRANK_ROUTES), canActivate: [AuthGuard] },
  { path: 'repuriage', loadChildren: () => import('./repuriage/repuriage.module').then(m => m.RepuriageModule), canActivate: [AuthGuard] },
  { path: 'repkessan', loadChildren: () => import('./repkessan/repkessan.module').then(m => m.RepkessanModule), canActivate: [AuthGuard] },
  { path: 'repcheck', loadChildren: () => import('./repcheck/repcheck.module').then(m => m.RepcheckModule), canActivate: [AuthGuard] },
  { path: 'frmocnk', loadChildren: () => import('./frmocnk/frmocnk.module').then(m => m.FrmocnkModule), canActivate: [AuthGuard] },
  { path: 'frmamazon', loadChildren: () => import('./frmamazon/frmamazon.module').then(m => m.FrmamazonModule), canActivate: [AuthGuard] },
  { path: 'frmrakuten', loadChildren: () => import('./frmrakuten/frmrakuten.module').then(m => m.FrmrakutenModule), canActivate: [AuthGuard] },
  { path: 'repopelog', loadChildren: () => import('./repopelog/repopelog.module').then(m => m.RepopelogModule), canActivate: [AuthGuard] },
  { path: 'mstrecode', loadChildren: () => import('./mstrecode/mstrecode.routes').then(m => m.MSTRECODE_ROUTES), canActivate: [AuthGuard] },
  { path: 'mstclose', loadChildren: () => import('./mstclose/mstclose.module').then(m => m.MstcloseModule), canActivate: [AuthGuard] },
  { path: 'mstholiday', loadChildren: () => import('./mstholiday/mstholiday.module').then(m => m.MstholidayModule), canActivate: [AuthGuard] },
  { path: 'frmsiji', loadChildren: () => import('./frmsiji/frmsiji.module').then(m => m.FrmsijiModule), canActivate: [AuthGuard] },
  { path: 'frmtaikai', loadChildren: () => import('./frmtaikai/frmtaikai.module').then(m => m.FrmtaikaiModule), canActivate: [AuthGuard] },
  { path: 'frmobi', loadChildren: () => import('./frmobi/frmobi.module').then(m => m.FrmobiModule), canActivate: [AuthGuard] },
  { path: 'frmit', loadChildren: () => import('./frmit/frmit.module').then(m => m.FrmitModule), canActivate: [AuthGuard] },
  { path: 'frmtkd', loadChildren: () => import('./frmtkd/frmtkd.module').then(m => m.FrmtkdModule), canActivate: [AuthGuard] },
  { path: 'frmship', loadChildren: () => import('./frmship/frmship.module').then(m => m.FrmshipModule), canActivate: [AuthGuard] },
  { path: 'frminvoice', loadChildren: () => import('./frminvoice/frminvoice.module').then(m => m.FrminvoiceModule), canActivate: [AuthGuard] },
  { path: 'frmsupply', loadChildren: () => import('./frmsupply/frmsupply.module').then(m => m.FrmsupplyModule), canActivate: [AuthGuard] },
  { path: 'frmkankoku', loadChildren: () => import('./frmkankoku/frmkankoku.module').then(m => m.FrmkankokuModule), canActivate: [AuthGuard] },
  { path: 'frmsiire', loadChildren: () => import('./frmsiire/frmsiire.module').then(m => m.FrmsiireModule), canActivate: [AuthGuard] },
  { path: 'frmkeep', loadChildren: () => import('./frmkeep/frmkeep.module').then(m => m.FrmkeepModule), canActivate: [AuthGuard] },
  { path: 'frmtreat', loadChildren: () => import('./frmtreat/frmtreat.module').then(m => m.FrmtreatModule), canActivate: [AuthGuard] },
  { path: 'repstock', loadChildren: () => import('./repstock/repstock.module').then(m => m.RepstockModule), canActivate: [AuthGuard] },
  { path: 'mstgoods', loadChildren: () => import('./mstgoods/mstgoods.module').then(m => m.MstgoodsModule), canActivate: [AuthGuard] },
  { path: 'rephistory', loadChildren: () => import('./rephistory/rephistory.module').then(m => m.RephistoryModule), canActivate: [AuthGuard] },
  { path: 'mstmember', loadChildren: () => import('./mstmember/mstmember.module').then(m => m.MstmemberModule), canActivate: [AuthGuard] },
  { path: 'mstvendor', loadChildren: () => import('./mstvendor/mstvendor.module').then(m => m.MstvendorModule), canActivate: [AuthGuard] }
];

@NgModule({
  imports: [CommonModule, RouterModule.forRoot(routes, {
      paramsInheritanceStrategy: 'always' // ← ここで指定します
    })],
  exports: [RouterModule]
})
export class AppRoutingModule { }
