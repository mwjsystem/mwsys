import { Routes } from '@angular/router';
import { PriceimpComponent } from './priceimp.component';
import { KakehyoComponent } from './kakehyo.component';
import { CostComponent } from './cost.component';
import { NewgoodsComponent } from './newgoods.component';

/** 商品の価格（/mstprice: 価格改定取込、/mstprice/kake: 掛率表、/mstprice/cost: 営業原価の更新、/mstprice/new: 新規品番取込） */
export const MSTPRICE_ROUTES: Routes = [
  { path: '', component: PriceimpComponent },
  { path: 'kake', component: KakehyoComponent },
  { path: 'cost', component: CostComponent },
  { path: 'new', component: NewgoodsComponent },
];
