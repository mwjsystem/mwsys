import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { AuthService } from '@auth0/auth0-angular';

/** ログアウトしたあとに出す画面（UserService.logout → Auth0 → main.ts がここへ切り替える） */
@Component({
    selector: 'app-login',
    templateUrl: './login.component.html',
    styleUrls: ['./../app.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [MatButtonModule]
})
export class LoginComponent implements OnInit {
  auth = inject(AuthService);


  ngOnInit(): void {
  }

  login(): void {
    // Auth0 のログイン画面を必ず出す（前の人のログインのまま自動で入らないように。別の人でも入れる）
    this.auth.loginWithRedirect({ authorizationParams: { prompt: 'login' } });
  }

}
