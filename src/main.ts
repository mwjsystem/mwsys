import { enableProdMode, provideZoneChangeDetection, importProvidersFrom } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';

import { AppComponent } from './app/app.component';
import { AppModule } from './app/app.module';
import { environment } from './environments/environment';

if (environment.production) {
  enableProdMode();
}

// ログアウトして Auth0 からトップに戻ってきたときは、ログイン画面を出す（自動でログインし直さない）。
// 印は sessionStorage にあり、同じタブの中だけで効く（UserService.logout が付ける）
if (sessionStorage.getItem('mwsys_logged_out') === '1') {
  sessionStorage.removeItem('mwsys_logged_out');
  if (location.pathname === '/' && !/[?&]code=/.test(location.search)) {
    history.replaceState(null, '', '/login');
  }
}

bootstrapApplication(AppComponent, {
  providers: [
    provideZoneChangeDetection(),
    importProvidersFrom(AppModule),
  ],
})
  .catch(err => console.error(err));
