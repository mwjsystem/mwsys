import { Pipe, PipeTransform, inject } from '@angular/core';
import { VendsService } from './../../mstvendor/vends.service';

// pure: false … 仕入先マスタの読み込みが伝票より後に終わったときも名前を出す（発注伝票を開き直すと仕入先名が空になっていた）
@Pipe({ name: 'vcdtxt', pure: false })
export class VcdtxtPipe implements PipeTransform {
  private vensrv = inject(VendsService);

  transform(value: string): string {
    return this.vensrv.getVcdtxt(value);
  }
}
